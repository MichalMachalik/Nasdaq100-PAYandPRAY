import { tr, setupPreferences } from './preferences.js?v=ca3f5881bf735e53';
import { RULES } from './config.js?v=3d9b559124f4926b';
import { $, set, fmtShortPrague } from './common.js?v=deee652cffe9a766';
import { fetchJSON } from './api.js?v=1e7a39c00a88f5c0';
import { render, renderMarketSentiment } from './report.js?v=8b453b392ba89496';
import { loadRiskModel, loadOversold, loadBreadth } from './indicators.js?v=6c287270cdc8a24e';
import { loadEconomy, loadMarkets, loadTop10, loadFutures } from './markets.js?v=1a33b2530fb56ea0';
import { pragueTimestamp, displayTopNews, displayEuNews, loadEuNews } from './news.js?v=bc2d4677a6bd7fd3';
import { loadHistory, refreshHistoryLanguage } from './history.js?v=3bbb4275b1b4b687';

let reportLoadInProgress=false;
async function load(replay=false){
  if(reportLoadInProgress)return;
  reportLoadInProgress=true;
  try {
    let report;
    try{
      report=await fetchJSON('data/current.json',replay);
      const at=pragueTimestamp(report.updatedAtPrague);
      if(!Number.isFinite(at)||Date.now()-at>RULES.freshness.reportMinutes*60000)throw Error('Public projection stale');
    }catch{report=await fetchJSON('data/latest.json',replay);}
    render(report);
    const [vxn,rsi,breadth]=await Promise.all([loadRiskModel(report.ndx||{},replay),loadOversold(report.ndx||{},replay),loadBreadth(report.ndx||{},replay)]);
    renderMarketSentiment(vxn,rsi,breadth,report.ndx||{});
  }catch(err){set('updated',tr('Data nedostupná'));set('sentiment-reason',tr('Ověřené ukazatele nedostupné'));}
  finally{reportLoadInProgress=false;}
}
$('refresh')?.addEventListener('click',()=>{
  const button=$('refresh');button.disabled=true;button.classList.add('is-loading');
  const url=new URL(window.location.href);url.searchParams.set('refresh',String(Date.now()));
  window.location.replace(url.toString());
});
const historyMenu=document.querySelector('.history-menu');
historyMenu?.addEventListener('toggle',()=>{if(historyMenu.open)loadHistory();});
document.addEventListener('pointerdown',event=>{
  if(historyMenu?.open&&!historyMenu.contains(event.target))historyMenu.open=false;
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&historyMenu?.open) {
    historyMenu.open=false;historyMenu.querySelector('summary')?.focus();
  }
});
let refreshInProgress=false, localeReplayPending=false;
async function loadStatus(replay=false){
  try{
    const data=await fetchJSON('data/status.json',replay);
    const bad=Object.entries(data.blocks||{}).filter(([,b])=>['partial','failed','stale'].includes(b.status)).map(([k])=>k);
    const old=!Number.isFinite(Date.parse(data.generatedAtUtc))||Date.now()-Date.parse(data.generatedAtUtc)>RULES.freshness.sourceCheckMinutes*60000;
    set('data-health',bad.length?tr('Neúplné aktualizace: ')+bad.join(', '):old?tr('Kontrola dat opožděná'):tr('Kontrola dat ')+fmtShortPrague(data.generatedAtUtc));
  }catch{set('data-health',tr('Stav automatizace zatím nedostupný'));}
}
async function refreshAll(replay=false){
  if(refreshInProgress){if(replay)localeReplayPending=true;return;}
  refreshInProgress=true;
  try{await Promise.allSettled([load(replay),loadFutures(replay),loadTop10(replay),loadMarkets(replay),loadEconomy(replay),loadEuNews(replay),loadStatus(replay)]);}
  finally{
    refreshInProgress=false;
    if(localeReplayPending){localeReplayPending=false;refreshAll(true);}
  }
}
setupPreferences(()=>{refreshHistoryLanguage();refreshAll(true);});
refreshAll();
let lastDataCheck=Date.now();
setInterval(()=>{
  displayTopNews();
  displayEuNews();
  if(!document.hidden&&Date.now()-lastDataCheck>=180000){
    lastDataCheck=Date.now();refreshAll();
  }
},60000);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){lastDataCheck=Date.now();refreshAll();}
});

export { load, refreshAll };
