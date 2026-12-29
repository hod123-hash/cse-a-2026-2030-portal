import {
  apiRequest,
  connectRealtime,
  getPushPermission,
  requestPushPermission,
  triggerBrowserPush
} from './api.js';
import {
  esc,
  isHost,
  initials,
  icons,
  formatRoleLabel,
  formatDateTime,
  openModal,
  showToast
} from './components.js';
import { parseRoute, ensureOverviewBackGuard, navigate } from './router.js';
import { renderAuthView } from './views/auth.js';
import { renderOverviewView } from './views/overview.js';
import { renderSemesterView } from './views/semester.js';
import { renderAttendanceView } from './views/attendance.js';
import { renderMarksStandaloneView } from './views/marks.js';
import { renderMembersView } from './views/members.js';

const appEl = document.getElementById('app');
const drawerRoot = document.getElementById('drawer-root');

const ctx = {
  state: null,
  route: parseRoute(window.location.pathname),
  realtimeConnected: false,
  semDropdownOpen: false,
  ui: {
    semTabs: {},
    openAccordions: {},
    attTab: 'overview',
    selectedAttSemSlug: null,
    attFocusStudentId: null,
    attDraftSubjectId: null,
    attDraftRecords: null,
    attDraftDate: null,
    attDraftTopic: '',
    attHistoryFilter: 'all',
    selectedMarksSemSlug: null,
    selectedMarksStudentId: null
  },
  navigate: (path, opts) => {
    ctx.semDropdownOpen = false;
    navigate(path, (route) => {
      ctx.route = route;
      renderApp();
    }, opts);
  },
  refreshState: async () => {
    const hadUser = Boolean(ctx.state && ctx.state.currentUser);
    const fresh = await apiRequest('/api/state');
    ctx.state = fresh;
    if (hadUser && !fresh.currentUser) {
      ctx.ui.attFocusStudentId = null;
      ctx.ui.selectedMarksStudentId = null;
      showToast('Your account session ended (removed by a Host).', 'warning', 5000);
      startRealtime();
    }
    renderApp();
  },
  renderCurrent: () => renderApp(),
  onAuthSuccess: async (freshState) => {
    ctx.state = freshState;
    ctx.ui.attFocusStudentId = null;
    ctx.ui.selectedMarksStudentId = null;
    ctx.ui.attDraftRecords = null;
    startRealtime();
    ctx.navigate('/overview', { replace: true });
  },
  openNewSemesterModal: () => openNewSemesterModal()
};

function unreadCount() {
  const user = ctx.state?.currentUser;
  const list = ctx.state?.notifications || [];
  if (!user) return list.length > 0 ? list.length : 0;
  return list.filter((n) => !(n.readBy || []).includes(user.id)).length;
}

function openNewSemesterModal() {
  const existingNums = new Set((ctx.state.semesters || []).map((s) => Number(s.number)));
  const candidates = [3, 4, 5, 6, 7, 8, 1, 2].filter((n) => !existingNums.has(n));
  const nextNum = candidates[0] || 3;

  openModal({
    title: 'Add New Semester Page (Sem 3–8)',
    bodyHtml: `
      <form id="new-sem-form">
        <div class="form-row">
          <div class="field">
            <label for="ns-num">Semester Number</label>
            <select class="select" id="ns-num" name="number">
              ${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `
                <option value="${n}" ${n === nextNum ? 'selected' : ''} ${existingNums.has(n) ? 'disabled' : ''}>
                  Semester ${n} ${existingNums.has(n) ? '(Already exists)' : ''}
                </option>
              `).join('')}
            </select>
          </div>
          <div class="field">
            <label for="ns-title">Page Title</label>
            <input class="input" id="ns-title" name="title" value="Semester ${nextNum}" required />
          </div>
        </div>
        <div class="field">
          <label for="ns-sub">Academic Term / Subtitle</label>
          <input class="input" id="ns-sub" name="subtitle" placeholder="e.g. Autumn 2027 · CSE A Batch 2026–2030" value="CSE A · Batch 2026–2030" />
        </div>
        <label class="flex items-center gap-2 text-sm" style="cursor:pointer;">
          <input type="checkbox" name="setActive" />
          <span>Make this the active semester on Overview</span>
        </label>
      </form>
    `,
    footerHtml: `
      <button class="btn" type="button" id="ns-cancel">Cancel</button>
      <button class="btn btn-primary" type="button" id="ns-create">Create Page</button>
    `,
    onMount: (root, close) => {
      const sel = root.querySelector('#ns-num');
      const titleInp = root.querySelector('#ns-title');
      sel.addEventListener('change', () => { titleInp.value = `Semester ${sel.value}`; });
      root.querySelector('#ns-cancel').addEventListener('click', close);
      root.querySelector('#ns-create').addEventListener('click', async () => {
        const form = root.querySelector('#new-sem-form');
        const fd = new FormData(form);
        try {
          const res = await apiRequest('/api/semesters', {
            method: 'POST',
            body: {
              number: Number(fd.get('number')),
              title: fd.get('title'),
              subtitle: fd.get('subtitle'),
              setActive: form.querySelector('[name="setActive"]').checked
            }
          });
          showToast(`Created ${res.semester.title} permanently!`, 'success');
          close();
          await ctx.refreshState();
          ctx.navigate(`/sem/${res.semester.slug}`);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });
}

function openNotificationsDrawer() {
  const user = ctx.state.currentUser;
  const list = ctx.state.notifications || [];
  const pushPerm = getPushPermission();

  drawerRoot.innerHTML = `
    <div class="drawer-overlay" id="notif-overlay">
      <aside class="drawer" role="dialog" aria-label="Notifications">
        <div class="modal-header">
          <div>
            <h3>Notifications</h3>
            <p class="text-sm text-muted">Real-time notices &amp; &lt;75% attendance alerts</p>
          </div>
          <button class="icon-btn" id="notif-close">${icons.close}</button>
        </div>
        <div style="padding:10px 14px; border-bottom:1px solid var(--border-hairline); display:flex; align-items:center; justify-content:space-between; gap:8px; background:var(--bg-subtle);">
          ${pushPerm === 'granted'
            ? `<span class="text-sm" style="color:#166534; font-weight:600;">${icons.check} Browser Push Active</span>`
            : pushPerm === 'unsupported'
              ? `<span class="text-sm text-muted">In-app alerts active</span>`
              : `<button class="btn btn-xs btn-primary" id="drawer-enable-push">${icons.bell} Enable Push Alerts</button>`
          }
          ${user ? `<button class="btn btn-xs" id="drawer-read-all">Mark all read</button>` : ''}
        </div>
        <div class="notif-list">
          ${list.length === 0
            ? `<div class="empty-state">You’re all caught up!</div>`
            : list.map((n) => {
              const isUnread = user && !(n.readBy || []).includes(user.id);
              const isWarn = n.type === 'attendance_warning' || n.type === 'urgent_announcement';
              return `
                <div class="notif-item ${isWarn ? 'warning' : isUnread ? 'unread' : ''}" data-read-notif="${esc(n.id)}">
                  <div class="notif-item-title">${esc(n.title)}</div>
                  <div class="notif-item-msg">${esc(n.message)}</div>
                  <div class="notif-item-time">${formatDateTime(n.createdAt)}</div>
                </div>
              `;
            }).join('')
          }
        </div>
      </aside>
    </div>
  `;

  const close = () => { drawerRoot.innerHTML = ''; };
  drawerRoot.querySelector('#notif-close').addEventListener('click', close);
  drawerRoot.querySelector('#notif-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'notif-overlay') close();
  });
  drawerRoot.querySelector('#drawer-enable-push')?.addEventListener('click', async () => {
    const p = await requestPushPermission();
    showToast(p === 'granted' ? 'Push notifications enabled!' : 'Permission declined.', p === 'granted' ? 'success' : 'warning');
    openNotificationsDrawer();
  });
  drawerRoot.querySelector('#drawer-read-all')?.addEventListener('click', async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    await ctx.refreshState();
    openNotificationsDrawer();
  });
  drawerRoot.querySelectorAll('[data-read-notif]').forEach((item) => {
    item.addEventListener('click', async () => {
      if (!user) return;
      await apiRequest(`/api/notifications/${item.dataset.readNotif}/read`, { method: 'POST' });
      await ctx.refreshState();
      openNotificationsDrawer();
    });
  });
}

function renderApp() {
  if (!ctx.state) return;
  const user = ctx.state.currentUser;
  const host = isHost(user);
  const route = ctx.route;

  // Full-screen login view
  if (route.view === 'login') {
    document.title = 'Sign In · CSE A (Batch 2026–2030)';
    renderAuthView(appEl, ctx);
    return;
  }

  // Update browser tab title dynamically
  const titleMap = {
    overview: 'CSE A · Batch 2026–2030 | Overview',
    attendance: 'Attendance · CSE A (2026–2030)',
    marks: 'Marks & Average · CSE A (2026–2030)',
    members: 'Members & Hosts · CSE A (2026–2030)',
    semester: `${ctx.state.semesters.find((s) => s.slug === route.params.slug)?.title || 'Semester'} · CSE A (2026–2030)`
  };
  document.title = titleMap[route.view] || titleMap.overview;

  const isSubpage = route.view !== 'overview';
  const unread = unreadCount();

  appEl.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="topbar-left">
          ${isSubpage ? `
            <button type="button" class="back-btn" id="hdr-back-btn" title="Back to Overview">
              ${icons.back} <span>Overview</span>
            </button>
          ` : ''}
          <button type="button" class="brand" id="hdr-brand-btn">
            <div class="brand-mark">CS</div>
            <div class="brand-text">
              <span class="brand-title">${esc(ctx.state.meta.className)}</span>
              <span class="brand-sub">Batch ${esc(ctx.state.meta.batch)}</span>
            </div>
          </button>
        </div>

        <nav class="nav-links" aria-label="Main navigation">
          <button type="button" class="nav-item ${route.view === 'overview' ? 'active' : ''}" data-nav="/overview">Overview</button>

          <div class="nav-dropdown-wrap">
            <button type="button" class="nav-item ${route.view === 'semester' ? 'active' : ''}" id="hdr-sem-toggle">
              Pages ${icons.chevronDown}
            </button>
            ${ctx.semDropdownOpen ? `
              <div class="nav-dropdown" id="hdr-sem-menu">
                ${ctx.state.semesters.map((s) => `
                  <button type="button" class="dropdown-item ${route.view === 'semester' && route.params.slug === s.slug ? 'active' : ''}" data-nav="/sem/${esc(s.slug)}">
                    <span>${esc(s.title)}</span>
                    ${s.slug === ctx.state.meta.activeSemesterSlug ? `<span class="sem-badge">Active</span>` : ''}
                  </button>
                `).join('')}
                ${host ? `
                  <div class="dropdown-divider"></div>
                  <button type="button" class="dropdown-item" id="hdr-new-sem-btn" style="color:var(--accent); font-weight:700;">
                    <span>${icons.plus} New Page (Sem 3–8)</span>
                  </button>
                ` : ''}
              </div>
            ` : ''}
          </div>

          <button type="button" class="nav-item ${route.view === 'attendance' ? 'active' : ''}" data-nav="/attendance">Attendance</button>
          <button type="button" class="nav-item ${route.view === 'marks' ? 'active' : ''}" data-nav="/marks">Marks</button>
          <button type="button" class="nav-item ${route.view === 'members' ? 'active' : ''}" data-nav="/members">Members &amp; Hosts</button>
        </nav>

        <div class="topbar-right">
          <div class="live-indicator" title="Real-time SSE updates">
            <span class="live-dot ${ctx.realtimeConnected ? '' : 'offline'}"></span>
            <span>${ctx.realtimeConnected ? 'Live' : 'Sync'}</span>
          </div>

          <button type="button" class="icon-btn" id="hdr-notif-btn" aria-label="Notifications" title="Notifications">
            ${icons.bell}
            ${unread > 0 ? `<span class="badge-count">${unread > 99 ? '99+' : unread}</span>` : ''}
          </button>

          ${user ? `
            <span class="role-chip ${esc(user.role)}">${esc(formatRoleLabel(user.role))}</span>
            <button type="button" class="user-pill" id="hdr-logout-btn" title="Switch account / Log out">
              <span class="avatar ${user.role === 'primary_host' ? 'dark' : user.role === 'host' ? 'blue' : ''}">${esc(initials(user.name))}</span>
              ${icons.logout}
            </button>
          ` : `
            <button type="button" class="btn btn-primary btn-sm" id="hdr-login-btn">Sign In</button>
          `}
        </div>
      </div>
    </header>

    <div class="mobile-nav-strip">
      <button type="button" class="btn btn-xs ${route.view === 'overview' ? 'btn-primary' : ''}" data-nav="/overview">Overview</button>
      ${ctx.state.semesters.map((s) => `
        <button type="button" class="btn btn-xs ${route.view === 'semester' && route.params.slug === s.slug ? 'btn-primary' : ''}" data-nav="/sem/${esc(s.slug)}">Sem ${esc(s.number)}</button>
      `).join('')}
      <button type="button" class="btn btn-xs ${route.view === 'attendance' ? 'btn-primary' : ''}" data-nav="/attendance">Attendance</button>
      <button type="button" class="btn btn-xs ${route.view === 'marks' ? 'btn-primary' : ''}" data-nav="/marks">Marks</button>
      <button type="button" class="btn btn-xs ${route.view === 'members' ? 'btn-primary' : ''}" data-nav="/members">Members</button>
    </div>

    <main class="page-container" id="view-root"></main>
  `;

  // Wire header controls
  appEl.querySelector('#hdr-back-btn')?.addEventListener('click', () => ctx.navigate('/overview'));
  appEl.querySelector('#hdr-brand-btn')?.addEventListener('click', () => ctx.navigate('/overview'));
  appEl.querySelector('#hdr-login-btn')?.addEventListener('click', () => ctx.navigate('/login'));
  appEl.querySelector('#hdr-notif-btn')?.addEventListener('click', openNotificationsDrawer);
  appEl.querySelector('#hdr-sem-toggle')?.addEventListener('click', (e) => {
    e.stopPropagation();
    ctx.semDropdownOpen = !ctx.semDropdownOpen;
    renderApp();
  });
  appEl.querySelector('#hdr-new-sem-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    ctx.semDropdownOpen = false;
    renderApp();
    openNewSemesterModal();
  });
  appEl.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => ctx.navigate(el.dataset.nav));
  });
  appEl.querySelector('#hdr-logout-btn')?.addEventListener('click', async () => {
    try {
      const res = await apiRequest('/api/auth/logout', { method: 'POST' });
      ctx.state = res.state;
      startRealtime();
      showToast('Signed out', 'default');
      ctx.navigate('/login');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Render active page
  const viewRoot = appEl.querySelector('#view-root');
  if (route.view === 'overview') renderOverviewView(viewRoot, ctx);
  else if (route.view === 'semester') renderSemesterView(viewRoot, ctx, route.params.slug);
  else if (route.view === 'attendance') renderAttendanceView(viewRoot, ctx);
  else if (route.view === 'marks') renderMarksStandaloneView(viewRoot, ctx);
  else if (route.view === 'members') renderMembersView(viewRoot, ctx);
}

// Close dropdown on outside click
document.addEventListener('click', () => {
  if (ctx.semDropdownOpen) {
    ctx.semDropdownOpen = false;
    renderApp();
  }
});

let stopRealtime = null;
function startRealtime() {
  if (stopRealtime) stopRealtime();
  stopRealtime = connectRealtime({
    onConnected: () => {
      ctx.realtimeConnected = true;
      const dot = document.querySelector('.live-dot');
      if (dot) dot.classList.remove('offline');
    },
    onDisconnected: () => {
      ctx.realtimeConnected = false;
      const dot = document.querySelector('.live-dot');
      if (dot) dot.classList.add('offline');
    },
    onNotification: (notif) => {
      const isWarn = notif.type === 'attendance_warning' || notif.type === 'urgent_announcement';
      showToast(`${notif.title}: ${notif.message}`, isWarn ? 'error' : 'default', 5000);
      if (notif.type === 'attendance_warning' || notif.type === 'urgent_announcement') {
        triggerBrowserPush(notif.title, notif.message);
      }
      ctx.refreshState();
    },
    onSync: () => {
      ctx.refreshState();
    }
  });
}

async function boot() {
  ensureOverviewBackGuard((route) => {
    ctx.route = route;
    renderApp();
  });
  try {
    ctx.state = await apiRequest('/api/state');
    // If no user signed in AND landing on /, send cleanly to /login?
    // Actually allow viewing Overview read-only OR sign in via header button.
    // Wait: if someone lands explicitly on /attendance and refreshes, keep them on /attendance!
    renderApp();
    startRealtime();
  } catch (err) {
    appEl.innerHTML = `<div class="boot-screen"><p style="color:#b91c1c;">Failed to load portal: ${esc(err.message)}</p></div>`;
  }
}

boot();
