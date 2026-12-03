import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('EU news separates publication, full check and partial check times',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-03T02:00:00Z'));
  const item={title:'Novější ověřená zpráva',eventKey:'latest-eu',source:'Reuters',url:'https://www.reuters.com/latest-eu',
    publishedAtUtc:'2026-12-03T00:02:00Z',publishedAtPrague:'03. 12. 2026, 01:02',
    publicationTimeVerified:true,euRelevant:true,importanceScore:90};
  const older={...item,eventKey:'important-eu',url:'https://www.reuters.com/important-eu',importanceScore:100,
    publishedAtUtc:'2026-12-02T22:40:00Z',publishedAtPrague:'02. 12. 2026, 23:40'};
  const rejected={...item,eventKey:'invalid-eu',url:'https://github.com/example/example',
    publishedAtUtc:'2026-12-03T01:20:00Z',publishedAtPrague:'03. 12. 2026, 02:20'};
  const snapshot={schemaVersion:1,id:'eu-market-news',checkedAtUtc:'2026-11-30T02:20:45Z',
    lastAttemptAtUtc:'2026-12-03T01:18:15Z',checkStatus:'partial',news:[older,rejected,item]};
  await page.route('**/data/eu-news.json*',r=>r.fulfill({json:snapshot}));
  await page.goto('/');
  await expect(page.locator('#eu-news-time')).toHaveText(
    'Nejnovější zobrazená zpráva 03. 12. 01:02 · Úplná kontrola 30. 11. 03:20 · Dílčí kontrola 03. 12. 02:18 · neúplné ověření');
  await expect(page.locator('#eu-news .news')).toHaveCount(2);
  snapshot.checkStatus='unavailable';
  snapshot.news=[rejected];
  await page.reload();
  await expect(page.locator('#eu-news-time')).toHaveText(
    'Úplná kontrola 30. 11. 03:20 · Poslední pokus o kontrolu 03. 12. 02:18 · neúplné ověření');
});

test('full summaries, archive ordering and no clipping on real browsers',async({page})=>{
  const latest=JSON.parse(readFileSync('data/latest.json','utf8'));
  const now=new Date(),time=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Prague',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const parts=Object.fromEntries(time.formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
  const stamp=parts.day+'. '+parts.month+'. '+parts.year+', '+parts.hour+':'+parts.minute;
  const title='GLE | Zpětný odkup vlastních akcií s jejich následným zrušením. '+('Další důležitý finanční údaj. '.repeat(30))+'KONEC CELÉ ZPRÁVY.';
  const item={title,eventKey:'test-full-news',source:'Reuters',url:'https://www.reuters.com/test',
    publishedAtPrague:stamp,publishedAtUtc:now.toISOString(),publicationTimeVerified:true,ndxRelevant:true,euRelevant:true,importanceScore:100};
  const archive=[{time:'23. 11. 2026 20:08 CET',summary:'Starý report'},{time:'02. 12. 2026 22:00 CET',summary:'Nejnovější report'}];
  const fixture={...latest,updatedAtPrague:stamp,news:[item],archive};
  await page.route('**/data/current.json*',r=>r.fulfill({json:fixture}));
  await page.route('**/data/latest.json*',r=>r.fulfill({json:fixture}));
  await page.route('**/data/eu-news.json*',r=>r.fulfill({json:{schemaVersion:1,id:'eu-market-news',checkedAtUtc:now.toISOString(),lastAttemptAtUtc:now.toISOString(),checkStatus:'complete',news:[item]}}));
  await page.route('**/archive/reports.json*',r=>r.fulfill({json:{archive}}));
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto('/');
  for(const id of ['news','eu-news']){
    const text=page.locator('#'+id+' .sentence-lines').first();
    await expect(text).toContainText('KONEC CELÉ ZPRÁVY.');
    const unclipped=await text.evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1);
    expect(unclipped).toBe(true);
  }
  await page.locator('.history-menu summary').click();
  await expect(page.locator('#archive .history-entry').first()).toContainText('Nejnovější report');
  expect(errors).toEqual([]);
});
