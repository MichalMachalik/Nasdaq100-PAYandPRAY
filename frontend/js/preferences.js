import { EN } from './translations.js';

// Localization never changes the financial calculation or publication rules.
function language() {
  // Offline renderer harnesses and Node tests have no document root.
  return typeof document !== 'undefined' && document.documentElement?.lang === 'en' ? 'en' : 'cs';
}
function tr(cs) { return language() === 'en' ? (EN[cs] ?? cs) : cs; }
function numberLocale() { return language() === 'en' ? 'en-GB' : 'cs-CZ'; }
function validTranslation(row, key) {
  const pair = row?.translations?.[key];
  return typeof row?.[key] === 'string' && pair?.cs === row[key] &&
    typeof pair?.en === 'string' && pair.en.trim() ? pair.en : null;
}
function editorial(row, key, fallback = '—') {
  const text = typeof row?.[key] === 'string' && row[key].trim() ? row[key] : '';
  if (!text) return fallback;
  if (language() === 'cs') return text;
  return validTranslation(row,key) ?? text + ' [Czech original — translation unavailable]';
}
function applyStaticLanguage() {
  // Never replace an already rendered data value with a placeholder.
  for (const el of document.querySelectorAll('[data-i18n]')) {
    const cs = el.dataset.i18n, en = EN[cs] ?? cs;
    if (el.textContent === cs || el.textContent === en) el.textContent = tr(cs);
  }
  for (const attr of ['title','aria-label']) {
    for (const el of document.querySelectorAll('[data-i18n-' + attr + ']')) {
      const cs = el.getAttribute('data-i18n-' + attr), en = EN[cs] ?? cs;
      if ([cs,en].includes(el.getAttribute(attr))) el.setAttribute(attr,tr(cs));
    }
  }
}
function setupPreferences(onLanguage) {
  const root = document.documentElement;
  const langButton = document.getElementById('language'), themeButton = document.getElementById('theme');
  if (!root || !langButton || !themeButton) return;
  const persist = (key,value) => { try { window.localStorage.setItem(key,value); } catch { /* Optional local preference. */ } };
  const labels = () => {
    const dark = root.dataset.theme === 'dark';
    const langLabel = language() === 'en' ? 'Switch to Czech' : 'Přepnout na angličtinu';
    const themeLabel = language() === 'en' ? (dark ? 'Switch to light mode' : 'Switch to dark mode') :
      (dark ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim');
    for (const [button,label] of [[langButton,langLabel],[themeButton,themeLabel]]) {
      button.setAttribute('aria-label',label);
      button.title=label;
    }
    themeButton.setAttribute('aria-pressed',String(dark));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#15171c':'#ffffff');
    document.querySelector('meta[name="description"]')?.setAttribute('content',language()==='en'?'Pay & Pray — Nasdaq-100 and European financial intelligence.':'Pay & Pray — Nasdaq-100 a evropské finanční zpravodajství.');
  };
  root.lang=language();
  root.dataset.theme=root.dataset.theme==='dark'?'dark':'light';
  applyStaticLanguage();
  labels();
  langButton.addEventListener('click',()=>{
    root.lang=language()==='cs'?'en':'cs';
    persist('pay-pray-language-v1',root.lang);
    applyStaticLanguage();
    labels();
    onLanguage();
  });
  themeButton.addEventListener('click',()=>{
    root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';
    persist('pay-pray-theme-v1',root.dataset.theme);
    labels();
  });
}
export { language, tr, numberLocale, validTranslation, editorial, setupPreferences };
