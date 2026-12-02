import { RULES } from './config.js';
import { $, set, rows, safe, renderSigned, link } from './common.js';
import { pragueTimestamp } from './news.js';
import { fetchJSON } from './api.js';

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
  if(Array.isArray(items)){historyItems=[...new Map([...historyItems,...items].map(row=>[JSON.stringify(row),row])).values()];historyLoaded=true;renderHistory(historyItems);}
}
function renderHistory(items){
rows('archive',newestArchive(items),x=>{
  const el=document.createElement('div');el.className='news history-entry';
  const time=document.createElement('time');time.textContent=safe(x.time);
  const summary=document.createElement('span');summary.className='history-summary';
  renderSigned(summary,safe(x.summary));
  el.append(time,summary);
  const attached=Array.isArray(x.sourceLinks)?x.sourceLinks
    :Array.isArray(x.sources)?x.sources:[];
  const unique=new Set();
  const links=attached.filter(ref=>ref?.url&&/^https:\/\//.test(ref.url)&&!unique.has(ref.url)&&unique.add(ref.url));
  // Fallback for source of the cash index only, not for other analytical claims.
  if(!links.length&&/\bNDX\b/u.test(String(x.summary||'')))
    links.push({label:'Nasdaq NDX',url:'https://indexes.nasdaq.com/index/Overview/NDX'});
  links.slice(0,3).forEach(ref=>{
    el.append(document.createTextNode(' · '),link(ref.url,safe(ref.label||ref.name,'Zdroj')));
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
      catch{set('archive','Historie nedostupná');}
    }
  }finally{historyLoading=false;}
}

export { archiveTimestamp, newestArchive, setHistory, renderHistory, loadHistory };
