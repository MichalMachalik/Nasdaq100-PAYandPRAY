import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Retain existing Czech regression expectations independently of the English default.
async function useCzech(page){
  await page.addInitScript(()=>{try{window.localStorage.setItem('pay-pray-language-v1','cs');}catch{/* storage unavailable */}});
}

test('EU news separates publication, full check and partial check times',async({page})=>{
  await useCzech(page);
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
  await page.goto('/#eu');
  await expect(page.locator('#eu-news-time')).toHaveText(
    'Nejnovější zobrazená zpráva 03. 12. 01:02 · Úplná kontrola 30. 11. 03:20 · Dílčí kontrola 03. 12. 02:18 · neúplné ověření');
  await expect(page.locator('#eu-news .news')).toHaveCount(2);
  snapshot.checkStatus='unavailable';
  snapshot.news=[rejected];
  await page.reload();
  await expect(page.locator('#eu-news-time')).toHaveText(
    'Úplná kontrola 30. 11. 03:20 · Poslední pokus o kontrolu 03. 12. 02:18 · neúplné ověření');
});

test('full summaries and no clipping on real browsers',async({page})=>{
  await useCzech(page);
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
  // Both rankings load even though the EU view is initially hidden.
  await expect(page.locator('#eu-news .sentence-lines').first()).toContainText('KONEC CELÉ ZPRÁVY.');
  await expect(page.locator('#eu-news')).toBeHidden();
  for(const id of ['news','eu-news']){
    if(id==='eu-news')await page.getByRole('link',{name:'Evropa',exact:true}).click();
    const text=page.locator('#'+id+' .sentence-lines').first();
    await expect(text).toBeVisible();
    await expect(text).toContainText('KONEC CELÉ ZPRÁVY.');
    const unclipped=await text.evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1);
    expect(unclipped).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('five views preserve the report DOM and support deep links and browser history',async({page})=>{
  await useCzech(page);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto('/');
  const nav=page.getByRole('navigation',{name:'Sekce dashboardu'});
  const views=page.locator('[data-dashboard-view]');
  await expect(nav.getByRole('link')).toHaveCount(5);
  await expect(views).toHaveCount(5);
  await expect(page.locator('#overview')).toBeVisible();
  await expect(page.locator('#analysis')).toBeHidden();
  // Track the original DOM node to detect destructive rendering or full reload.
  await page.locator('#news').evaluate(el=>{el.dataset.navigationProbe='unchanged';});
  const groups=[
    ['Analýza','analysis',['forecast-ath','oversold-rsi','forecast-down','oversold-raw-rsi','breadth-above','vxn-value']],
    ['Trhy','markets',['top10-body','commodity-rows','fx-rows']],
    ['Makro','macro',['macro','policy-rates','quarterly-gdp']],
    ['Evropa','eu',['eu-news','eu-news-time']],
    ['Přehled','overview',['futures-price','sentiment','news','catalyst']]
  ];
  for(const [label,id,targets] of groups){
    const link=nav.getByRole('link',{name:label,exact:true});
    await link.click();
    await expect(link).toHaveAttribute('aria-current','page');
    await expect(page).toHaveURL(new RegExp('#'+id+'$'));
    await expect(page.locator('[data-dashboard-view]:visible')).toHaveCount(1);
    const view=page.locator('[data-dashboard-view="'+id+'"]');
    await expect(view).toBeVisible();
    for(const target of targets)await expect(view.locator('#'+target)).toHaveCount(1);
    await expect(page.locator('#news')).toHaveAttribute('data-navigation-probe','unchanged');
  }
  const dimensions=await nav.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth}));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width+1);
  await page.goBack();
  await expect(page.locator('#eu')).toBeVisible();
  await page.goForward();
  await expect(page.locator('#overview')).toBeVisible();
  await page.goto('/#eu-news-section');
  await expect(page.locator('#eu')).toBeVisible();
  await page.reload();
  await expect(page.locator('#eu')).toBeVisible();
  await page.goto('/#unknown-view');
  await expect(page.locator('#overview')).toBeVisible();
  await page.goto('/#%ZZ');
  await expect(page.locator('#overview')).toBeVisible();
  await page.goto('/#analysis');
  await expect(page.locator('#analysis')).toBeVisible();
  await expect(page.locator('#updated')).toBeVisible();
  await expect(page.locator('#refresh')).toHaveCount(0);
  await expect(page.locator('.history-menu')).toHaveCount(0);
  await expect(page.locator('#language')).toBeVisible();
  await expect(page.locator('#theme')).toBeVisible();
  await expect(page.locator('.header-actions button')).toHaveCount(2);
  expect(await page.locator('[id]').evaluateAll(nodes=>new Set(nodes.map(el=>el.id)).size===nodes.length)).toBe(true);
  expect(errors).toEqual([]);
});


test('English is the default, preferences persist and translations do not change source data',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-04T10:00:00Z'));
  const latest=JSON.parse(readFileSync('data/latest.json','utf8'));
  const stamp='04. 12. 2026, 11:00';
  const title='Ověřená zpráva o trhu.';
  const item={title,eventKey:'locale-test',source:'Reuters',url:'https://www.reuters.com/locale-test',publishedAtPrague:stamp,publishedAtUtc:'2026-12-04T10:00:00Z',publicationTimeVerified:true,ndxRelevant:true,euRelevant:true,importanceScore:90,translations:{title:{cs:title,en:'Verified market story.'}}};
  const stale={...item,eventKey:'locale-stale',url:'https://www.reuters.com/locale-stale',title:'Aktualizovaná česká zpráva.',importanceScore:80};
  const archive=[{time:'04. 12. 2026 11:00 CET',summary:'Archivní report',translations:{summary:{cs:'Archivní report',en:'Archived report'}}}];
  const driver='Významný hybatel.',macro='Makroekonomická zpráva.';
  const fixture={...latest,updatedAtPrague:stamp,driver,macro,news:[item,stale],archive,translations:{driver:{cs:driver,en:'Key financial driver.'},macro:{cs:macro,en:'Macroeconomic release.'}}};
  let requests=0;
  await page.route('**/data/current.json*',r=>{requests++;return r.fulfill({json:fixture});});
  await page.route('**/data/latest.json*',r=>{requests++;return r.fulfill({json:fixture});});
  await page.route('**/data/eu-news.json*',r=>r.fulfill({json:{schemaVersion:1,id:'eu-market-news',checkedAtUtc:'2026-12-04T10:00:00Z',lastAttemptAtUtc:'2026-12-04T10:00:00Z',checkStatus:'complete',news:[item]}}));
  await page.route('**/archive/reports.json*',r=>r.fulfill({json:{archive}}));
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await expect(page.getByRole('link',{name:'Overview',exact:true})).toHaveAttribute('aria-current','page');
  await expect(page.locator('#driver')).toHaveText('Key financial driver.');
  await expect(page.locator('#news')).toContainText('Verified market story.');
  await expect(page.locator('#news')).toContainText('Czech original — translation unavailable');
  await expect(page.locator('#news a').first()).toHaveAttribute('href',item.url);
  await expect(page.locator('#eu-news')).toContainText('Verified market story.');
  await page.locator('#language').click();
  await expect(page.locator('html')).toHaveAttribute('lang','cs');
  await expect(page.locator('#driver')).toHaveText(driver);
  await expect(page.locator('#news')).toContainText(title);
  await page.locator('#language').click();
  await expect(page.locator('#driver')).toHaveText('Key financial driver.');
  expect(requests).toBe(1);
  await page.getByRole('link',{name:'Europe',exact:true}).click();
  await expect(page.locator('#eu-news')).toContainText('Verified market story.');
  await expect(page.locator('#eu-news-time')).toContainText('Complete check');
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(page.locator('#theme')).toHaveAttribute('aria-pressed','true');
  const bg=await page.locator('body').evaluate(el=>window.getComputedStyle(el).backgroundColor);
  expect(bg).toBe('rgb(21, 23, 28)');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(page.locator('#eu')).toBeVisible();
  await page.locator('#language').click();
  await expect(page.locator('#eu-news')).toContainText(title);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang','cs');
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await expect(page.locator('.footer')).toHaveText('© 2026 Michal Machalik');
  expect(errors).toEqual([]);
});


test('market quotes render all nine instruments with source links in both languages', async({page})=>{
  const snapshot=JSON.parse(readFileSync('data/markets.json','utf8'));
  const now=new Date('2026-12-04T11:30:00Z');
  await page.clock.setFixedTime(now);
  // Keep the fixture independent of when CI runs; use explicit synthetic quotes.
  const ids=['WTI','Brent','Natural Gas','Gasoline','EU Gas','Gold','EUR/USD','EUR/CZK','USD/CZK'];
  const precision=[2,2,4,4,2,2,5,4,4];
  const prices=[82.707,91.038,3.6655,2.4675,78.46,3653.45,1.08005,24.3911,22.5828];
  const quotes=ids.map((id,i)=>({
    ...snapshot.quotes.find(q=>q.id===id),id,price:prices[i],
    changePercent:i%2===0?-1.25:0.75,quoteDateISO:'2026-12-04',fetchedAtUtc:now.toISOString()
  }));
  await page.route('**/data/markets.json*',r=>r.fulfill({json:{...snapshot,quotes}}));
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto('/#markets');
  for(const locale of ['en-GB','cs-CZ']){
    const lang=locale==='en-GB'?'en':'cs';
    await expect(page.locator('html')).toHaveAttribute('lang',lang);
    const rows=page.locator('#commodity-rows tr, #fx-rows tr');
    await expect(rows).toHaveCount(9);
    for(let i=0;i<ids.length;i++){
      const row=rows.nth(i),price=row.locator('td').nth(1),change=row.locator('td').nth(2);
      await expect(row.locator('td').first()).toContainText(ids[i]);
      const value=prices[i].toLocaleString(locale,{minimumFractionDigits:precision[i],maximumFractionDigits:precision[i]});
      await expect(price).toContainText(value);
      await expect(change).toHaveText(Math.abs(quotes[i].changePercent).toLocaleString(locale,{minimumFractionDigits:2,maximumFractionDigits:2})+' %');
      await expect(change).toHaveClass(i%2===0?'market-down':'market-up');
      await expect(row.locator('a')).toHaveAttribute('href',quotes[i].sourceUrl);
      await expect(row).toHaveAttribute('title',(lang==='en'?'Trading Economics · quote date ':'Trading Economics · datum kotace ')+'2026-12-04');
    }
    await expect(page.locator('#commodities-updated')).toContainText(lang==='en'?'Retrieved':'Načteno');
    await expect(page.locator('#fx-updated')).toContainText(lang==='en'?'Retrieved':'Načteno');
    if(lang==='en')await page.locator('#language').click();
  }
  expect(errors).toEqual([]);
});

test('macroeconomic narrative wraps fully on desktop and mobile in either language', async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-04T10:00:00Z'));
  const base=JSON.parse(readFileSync('data/latest.json','utf8'));
  const cs='US10Y | 2. 12.: 5,07 % | 1. 12.: 5,06 % | +1 bb. '+('Dlouhý ověřený makroekonomický komentář. '.repeat(24))+'KONEC TEXTU.';
  const en="US10Y | 2 Dec: 5.07% | 1 Dec: 5.06% | +1 bp. "+("A complete macroeconomic narrative with source dates and caveats. ".repeat(24))+"END OF TEXT.";
  const fixture={...base,updatedAtPrague:'04. 12. 2026, 11:00',macro:cs,translations:{...base.translations,macro:{cs,en}}};
  await page.route('**/data/current.json*',r=>r.fulfill({json:fixture}));
  await page.route('**/data/latest.json*',r=>r.fulfill({json:fixture}));
  await page.goto('/#macro');
  const macro=page.locator('#macro');
  for(const [lang,end] of [['en','END OF TEXT.'],['cs','KONEC TEXTU.']]){
    await expect(macro).toContainText('US10Y');
    await expect(macro).toContainText(end);
    const size=await macro.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,height:el.clientHeight,line:parseFloat(window.getComputedStyle(el).lineHeight),whiteSpace:window.getComputedStyle(el).whiteSpace}));
    expect(size.width).toBeGreaterThan(0);
    expect(size.scrollWidth).toBeLessThanOrEqual(size.width+1);
    expect(size.height).toBeGreaterThan(size.line*2);
    expect(size.whiteSpace).toBe('pre-line');
    if(lang==='en')await page.locator('#language').click();
  }
});

test('failed economy and top-ten fetches show explicit localized fallback instead of a renderer exception', async({page})=>{
  await page.route('**/data/economy.json*',r=>r.fulfill({status:503,body:'Unavailable'}));
  await page.route('**/data/top10.json*',r=>r.fulfill({status:503,body:'Unavailable'}));
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto('/#macro');
  await expect(page.locator('#policy-rates')).toHaveText('Data unavailable');
  await expect(page.locator('#quarterly-gdp')).toHaveText('Data unavailable');
  await page.getByRole('link',{name:'Markets',exact:true}).click();
  await expect(page.locator('#top10-body')).toHaveText('Data unavailable');
  expect(errors).toEqual([]);
});
