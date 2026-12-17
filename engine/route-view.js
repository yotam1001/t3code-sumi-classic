/* Sumi view tag. Marks <html data-sumi-view> as "chat" on a conversation and "page" on list and
   settings screens (issues, pull requests, usage, workflows, settings, projects), so the theme can
   fade the painting behind dense lists and keep it at full strength behind a conversation. */
;(() => {
  try {
    if (window.__sumiView) return;
    window.__sumiView = true;
    const PAGES = /^\/(issues|pull-requests|usage|workflows|settings|projects)(\/|$)/;
    const root = document.documentElement;
    let last = '';
    const path = () => (location.hash.startsWith('#/') ? location.hash.slice(1) : location.pathname);   // the hash route wins: the path can be left over from an earlier visit
    const tag = () => {
      const view = PAGES.test(path()) ? 'page' : 'chat';
      if (view !== last) { last = view; root.setAttribute('data-sumi-view', view); }
    };
    tag();
    setInterval(tag, 300);
    addEventListener('popstate', tag);
  } catch (e) {
    console.warn('Sumi view tag failed', e);
  }
})();
