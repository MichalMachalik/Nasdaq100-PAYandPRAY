import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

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
