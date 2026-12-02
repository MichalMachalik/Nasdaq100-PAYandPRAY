import { RULES } from './config.js';
import { $, set, fmtShortPrague } from './common.js';
import { fetchJSON } from './api.js';
import { render, renderMarketSentiment } from './report.js';
import { loadRiskModel, loadOversold, loadBreadth } from './indicators.js';
import { loadEconomy, loadMarkets, loadTop10, loadFutures } from './markets.js';
import { pragueTimestamp, displayTopNews, displayEuNews, loadEuNews } from './news.js';
import { loadHistory } from './history.js';

let reportLoadInProgress=false;
async function load(){
  if(reportLoadInProgress)return;
  reportLoadInProgress=true;
  try {
    let report;
    try{
      report=await fetchJSON('data/current.json');
      const at=pragueTimestamp(report.updatedAtPrague);
      if(!Number.isFinite(at)||Date.now()-at>RULES.freshness.reportMinutes*60000)throw Error('Public projection stale');
    }catch{report=await fetchJSON('data/latest.json');}
    render(report);
    const [vxn,rsi,breadth]=await Promise.all([loadRiskModel(report.ndx||{}),loadOversold(report.ndx||{}),loadBreadth(report.ndx||{})]);
    renderMarketSentiment(vxn,rsi,breadth,report.ndx||{});
  }catch(err){set('updated','Data nedostupná');set('sentiment-reason','Ověřené ukazatele nedostupné');}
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
let refreshInProgress=false;
async function loadStatus(){
  try{
    const data=await fetchJSON('data/status.json');
    const bad=Object.entries(data.blocks||{}).filter(([,b])=>['partial','failed','stale'].includes(b.status)).map(([k])=>k);
    const old=!Number.isFinite(Date.parse(data.generatedAtUtc))||Date.now()-Date.parse(data.generatedAtUtc)>RULES.freshness.sourceCheckMinutes*60000;
    set('data-health',bad.length?'Neúplné aktualizace: '+bad.join(', '):old?'Kontrola dat opožděná':'Kontrola dat '+fmtShortPrague(data.generatedAtUtc));
  }catch{set('data-health','Stav automatizace zatím nedostupný');}
}
async function refreshAll(){
  if(refreshInProgress)return;
  refreshInProgress=true;
  try{await Promise.allSettled([load(),loadFutures(),loadTop10(),loadMarkets(),loadEconomy(),loadEuNews(),loadStatus()]);}
  finally{refreshInProgress=false;}
}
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
