import { tr, editorial, validTranslation } from './preferences.js?v=ca3f5881bf735e53';
import { RULES } from './config.js?v=3d9b559124f4926b';
import { $, set, rows, safe, renderSigned, link } from './common.js?v=deee652cffe9a766';
import { pragueTimestamp } from './news.js?v=bc2d4677a6bd7fd3';
import { fetchJSON } from './api.js?v=1e7a39c00a88f5c0';

let historyItems=[],historyLoaded=false,historyLoading=false;
function archiveTimestamp(row){
  const utc=typeof row?.reportAtUtc==='string'?Date.parse(row.reportAtUtc):NaN;
  return Number.isFinite(utc)?utc:pragueTimestamp(row?.time);
}
function newestArchive(items,limit=RULES.history.display){
  const seen=new Set();
  return (Array.isArray(items)?items:[]).map(item=>({item,at:archiveTimestamp(item)}))
    .filter(x=>Number.isFinite(x.at)).sort((a,b)=>b.at-a.at)
    .filter(x=>{if(seen.has(x.at))return false;seen.add(x.at);return true;})
    .slice(0,limit).map(x=>x.item);
}
function setHistory(items){
  if(Array.isArray(items)){
    const unique=new Map();
    for(const row of [...historyItems,...items]){
      const {translations,...original}=row;
      const key=JSON.stringify(original);
      if(!unique.has(key)||validTranslation(row,'summary'))unique.set(key,row);
    }
    historyItems=[...unique.values()];historyLoaded=true;renderHistory(historyItems);
  }
}
function renderHistory(items){
rows('archive',newestArchive(items),x=>{
  const el=document.createElement('div');el.className='news history-entry';
  const time=document.createElement('time');time.textContent=safe(x.time);
  const summary=document.createElement('span');summary.className='history-summary';
  renderSigned(summary,editorial(x,'summary'));
  el.append(time,summary);
  const attached=Array.isArray(x.sourceLinks)?x.sourceLinks
    :Array.isArray(x.sources)?x.sources:[];
  const unique=new Set();
  const links=attached.filter(ref=>ref?.url&&/^https:\/\//.test(ref.url)&&!unique.has(ref.url)&&unique.add(ref.url));
  // Fallback for source of the cash index only, not for other analytical claims.
  if(!links.length&&/\bNDX\b/u.test(String(x.summary||'')))
    links.push({label:'Nasdaq NDX',url:'https://indexes.nasdaq.com/index/Overview/NDX'});
  links.slice(0,3).forEach(ref=>{
    el.append(document.createTextNode(' · '),link(ref.url,safe(ref.label||ref.name,tr('Zdroj'))));
  });
  return el;
});
}
async function loadHistory(){
  if(historyLoading)return;
  historyLoading=true;
  try{
    const data=await fetchJSON('archive/reports.json');
    if(!Array.isArray(data.archive))throw Error('Invalid archive');
    setHistory(data.archive);
  }catch(error){
    if(!historyLoaded){
      try{const fallback=await fetchJSON('data/latest.json');setHistory(fallback.archive);}
      catch{set('archive',tr('Historie nedostupná'));}
    }
  }finally{historyLoading=false;}
}

function refreshHistoryLanguage(){if(historyLoaded)renderHistory(historyItems);}

export { archiveTimestamp, newestArchive, setHistory, renderHistory, loadHistory, refreshHistoryLanguage };
