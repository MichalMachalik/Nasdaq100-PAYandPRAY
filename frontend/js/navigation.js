// Presentation-only routing. Never replace or unmount the data-bearing nodes.
const links = [...document.querySelectorAll('[data-dashboard-tab]')];
const views = [...document.querySelectorAll('[data-dashboard-view]')];
const routes = new Set(views.map(view => view.dataset.dashboardView));

function currentView() {
  let target;
  try { target = decodeURIComponent(window.location.hash.slice(1)); }
  catch { return 'overview'; }
  if (routes.has(target)) return target;
  // Preserve old fragment links, e.g. #eu-news-section or #top10-section.
  const owner = target ? document.getElementById(target)?.closest('[data-dashboard-view]') : null;
  return owner?.dataset?.dashboardView || 'overview';
}

function renderView() {
  const active = currentView();
  for (const view of views) view.hidden = view.dataset.dashboardView !== active;
  for (const link of links) {
    if (link.dataset.dashboardTab === active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

for (const link of links) {
  link.addEventListener('click', event => {
    // Keep normal browser behavior for modified clicks and opening new tabs.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    if (window.location.hash !== link.hash) window.history.pushState(null, '', link.hash);
    renderView();
    window.scrollTo({top: 0, behavior: 'instant'});
  });
}
window.addEventListener('hashchange', renderView);
window.addEventListener('popstate', renderView);
renderView();
