// HTML5 History API Router
// - Keeps current URL on page reload (e.g. refreshing /attendance stays on /attendance)
// - Guarantees browser Back arrow returns to /overview from subpages instead of exiting the site

export function parseRoute(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/overview') {
    return { view: 'overview', params: {} };
  }
  if (clean === '/attendance') {
    return { view: 'attendance', params: {} };
  }
  if (clean === '/marks') {
    return { view: 'marks', params: {} };
  }
  if (clean === '/members') {
    return { view: 'members', params: {} };
  }
  if (clean === '/login') {
    return { view: 'login', params: {} };
  }
  const semMatch = clean.match(/^\/sem\/([^/]+)$/);
  if (semMatch) {
    return { view: 'semester', params: { slug: decodeURIComponent(semMatch[1]) } };
  }
  return { view: 'overview', params: {} };
}

export function ensureOverviewBackGuard(onRouteChange) {
  const initialPath = window.location.pathname || '/';
  const route = parseRoute(initialPath);

  // If user landed directly on /attendance (or any subpage) and presses browser Back,
  // place an /overview anchor entry behind the current route so Back returns to /overview!
  if (route.view !== 'overview' && route.view !== 'login') {
    if (!window.history.state || !window.history.state.cseaSeeded) {
      window.history.replaceState({ cseaPath: '/overview', cseaSeeded: true }, '', '/overview');
      window.history.pushState({ cseaPath: initialPath, cseaSeeded: true }, '', initialPath);
    }
  } else if (initialPath === '/') {
    window.history.replaceState({ cseaPath: '/overview', cseaSeeded: true }, '', '/overview');
  }

  window.addEventListener('popstate', () => {
    const nextPath = window.location.pathname || '/overview';
    onRouteChange(parseRoute(nextPath), nextPath);
  });
}

export function navigate(path, onRouteChange, { replace = false } = {}) {
  const target = path.startsWith('/') ? path : `/${path}`;
  if (replace) {
    window.history.replaceState({ cseaPath: target, cseaSeeded: true }, '', target);
  } else if (window.location.pathname !== target) {
    window.history.pushState({ cseaPath: target, cseaSeeded: true }, '', target);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  onRouteChange(parseRoute(target), target);
}
