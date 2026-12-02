// Root-relative to the dashboard document, including GitHub project subpaths.
async function fetchJSON(path) {
  const options = {cache:'no-store'};
  if(typeof AbortSignal!=='undefined' && typeof AbortSignal.timeout==='function') options.signal=AbortSignal.timeout(15000);
  const response=await fetch('./'+path+'?t='+Date.now(),options);
  if(!response.ok)throw Error(path+': HTTP '+response.status);
  return response.json();
}

export { fetchJSON };
