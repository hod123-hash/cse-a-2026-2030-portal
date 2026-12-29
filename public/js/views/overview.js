import { apiRequest } from '../api.js';
import {
  esc,
  isHost,
  icons,
  formatDate,
  getMonthDay,
  openModal,
  showToast,
  attendanceBadgeHtml
} from '../components.js';

export function renderOverviewView(container, ctx) {
  const { state } = ctx;
  const user = state.currentUser;
  const host = isHost(user);
  const activeSem = state.semesters.find((s) => s.slug === state.meta.activeSemesterSlug) || state.semesters[0];
  const studentCount = state.users.filter((u) => u.role !== 'primary_host').length;
  const hostCount = state.users.filter((u) => isHost(u)).length;

  // Attendance quick stat
  let attDisplay = '—';
  let attSub = 'Sign in to view';
  let attBadge = '';
  if (activeSem) {
    if (host) {
      const summaries = Object.values(activeSem.attendanceSummaries || {});
      if (summaries.length) {
        const avg = summaries.reduce((acc, s) => acc + s.overallPercentage, 0) / summaries.length;
        attDisplay = `${avg.toFixed(1)}%`;
        const below75 = summaries.filter((s) => s.overallPercentage < 75).length;
        attSub = below75 > 0 ? `${below75} student${below75 > 1 ? 's' : ''} below 75%` : 'All students ≥ 75%';
        attBadge = attendanceBadgeHtml(avg);
      }
    } else if (user && activeSem.attendanceSummaries?.[user.id]) {
      const mine = activeSem.attendanceSummaries[user.id];
      attDisplay = `${mine.overallPercentage.toFixed(1)}%`;
      attSub = `${mine.totalAttended}/${mine.totalHeld} classes attended`;
      attBadge = attendanceBadgeHtml(mine.overallPercentage);
    }
  }

  const totalEvents = activeSem ? (activeSem.events || []).length : 0;
  const totalAnnouncements = activeSem ? (activeSem.announcements || []).length : 0;

  container.innerHTML = `
    <section class="page-hero">
      <div>
        <div class="hero-eyebrow">${esc(state.meta.className)} · BATCH ${esc(state.meta.batch)}</div>
        <h1>Class Overview &amp; Semester Hub</h1>
        <p class="hero-subtitle">
          ${esc(state.meta.department)} — your permanent academic hub for announcements, timetables, subject resources, marks tracking, and attendance maintenance.
        </p>
      </div>
      <div class="hero-actions">
        ${activeSem ? `<button class="btn btn-primary" id="ov-open-active-sem">${icons.book} Open ${esc(activeSem.title)}</button>` : ''}
        <button class="btn" id="ov-open-attendance">${icons.clock} Attendance</button>
        ${host ? `<button class="btn btn-dark" id="ov-new-page-btn">${icons.plus} New Page (Sem 3–8)</button>` : `<span class="readonly-pill">${icons.lock} Read-only view</span>`}
      </div>
    </section>

    <section class="stats-strip">
      <div class="stat-card">
        <span class="stat-label">Active Semester</span>
        <span class="stat-value">${esc(activeSem ? activeSem.title : 'None')}</span>
        <span class="stat-foot">${state.semesters.length} page${state.semesters.length === 1 ? '' : 's'} created (up to Sem 8)</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${host ? 'Class Avg Attendance' : 'My Attendance'}</span>
        <span class="stat-value mono">${esc(attDisplay)}</span>
        <span class="stat-foot flex items-center gap-2 flex-wrap">${esc(attSub)} ${attBadge}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Class Roster</span>
        <span class="stat-value mono">${studentCount}</span>
        <span class="stat-foot">${hostCount} Host${hostCount === 1 ? '' : 's'} managing portal</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Active Updates</span>
        <span class="stat-value mono">${totalAnnouncements} / ${totalEvents}</span>
        <span class="stat-foot">Notices / Upcoming Events</span>
      </div>
    </section>

    <div class="overview-grid">
      <!-- Left: Semester Pages Directory -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2>Semester Pages</h2>
            <p class="text-sm text-muted">Organize each semester independently from Sem 2 through Sem 8.</p>
          </div>
          ${host ? `<button class="btn btn-sm btn-primary" id="ov-add-sem-inline">${icons.plus} New Page</button>` : ''}
        </div>
        <div class="card-body">
          <div class="sem-grid">
            ${state.semesters.map((sem) => {
              const totalCredits = (sem.subjects || []).reduce((a, b) => a + (Number(b.credits) || 0), 0);
              const isActive = sem.slug === state.meta.activeSemesterSlug;
              return `
                <button type="button" class="sem-card" data-open-sem="${esc(sem.slug)}">
                  <div>
                    <div class="flex items-center justify-between gap-2 mb-3">
                      <span class="mono" style="font-size:12px; font-weight:700; color:var(--accent);">SEM ${esc(sem.number)}</span>
                      ${isActive ? `<span class="sem-badge">Active</span>` : ''}
                    </div>
                    <h3 style="font-size:17px; font-weight:800;">${esc(sem.title)}</h3>
                    <p class="text-sm text-muted mt-2">${esc(sem.subtitle || `${state.meta.className} · ${state.meta.batch}`)}</p>
                  </div>
                  <div class="flex items-center justify-between text-sm text-muted mono" style="border-top:1px solid var(--border-hairline); padding-top:10px;">
                    <span>${(sem.subjects || []).length} subjects</span>
                    <span>${totalCredits} credits</span>
                  </div>
                </button>
              `;
            }).join('')}
            ${host ? `
              <button type="button" class="sem-card sem-card-add" id="ov-add-sem-card">
                <div style="width:38px; height:38px; border-radius:50%; background:var(--accent-soft); color:var(--accent); display:grid; place-items:center; margin-bottom:6px;">
                  ${icons.plus}
                </div>
                <div style="font-weight:700; font-size:14px;">Add New Semester Page</div>
                <div class="text-sm text-muted">Create Sem 3, Sem 4 … up to Sem 8</div>
              </button>
            ` : ''}
          </div>
        </div>
      </section>

      <!-- Right: Quick Links Column (Explicitly requested!) -->
      <section class="card" id="quick-links-column">
        <div class="card-header">
          <div>
            <h2 class="flex items-center gap-2">${icons.link} Quick Links</h2>
            <p class="text-sm text-muted">Important portals, drives, and study links for CSE A.</p>
          </div>
          ${host ? `<button class="btn btn-sm btn-primary" id="ov-add-ql-btn">${icons.plus} Add Link</button>` : ''}
        </div>
        <div class="card-body">
          ${state.quickLinks.length === 0
            ? `<div class="empty-state">No quick links yet.${host ? ' Click “Add Link” to pin resources.' : ''}</div>`
            : `<div class="quick-links-list">
                ${state.quickLinks.map((ql) => `
                  <div class="quick-link-row">
                    <div class="ql-main">
                      <a class="ql-title" href="${esc(ql.url)}" target="_blank" rel="noopener noreferrer">
                        <span>${esc(ql.title)}</span>
                        ${icons.external}
                      </a>
                      <div class="flex items-center gap-2 mt-2" style="gap:6px;">
                        <span class="ql-cat">${esc(ql.category || 'General')}</span>
                        ${ql.description ? `<span class="ql-desc">${esc(ql.description)}</span>` : ''}
                      </div>
                    </div>
                    ${host ? `
                      <div class="flex gap-2">
                        <button class="icon-btn" style="width:28px;height:28px;" data-edit-ql="${esc(ql.id)}" title="Edit link">${icons.edit}</button>
                        <button class="icon-btn" style="width:28px;height:28px;color:#b91c1c;" data-del-ql="${esc(ql.id)}" title="Delete link">${icons.trash}</button>
                      </div>
                    ` : ''}
                  </div>
                `).join('')}
              </div>`
          }
        </div>
      </section>
    </div>

    <div class="overview-grid-bottom">
      <!-- Announcements Preview -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2>Announcements Board</h2>
            <p class="text-sm text-muted">Latest updates from ${esc(activeSem ? activeSem.title : 'current semester')}.</p>
          </div>
          ${activeSem ? `<button class="btn btn-sm" id="ov-view-all-ann">View All</button>` : ''}
        </div>
        <div class="card-body">
          ${!activeSem || activeSem.announcements.length === 0
            ? `<div class="empty-state">No announcements posted yet.</div>`
            : activeSem.announcements.slice(0, 3).map((ann) => `
              <article class="ann-item ${ann.pinned ? 'pinned' : ''}">
                <div class="ann-meta">
                  <span class="priority-tag ${esc(ann.priority)}">${esc(ann.priority)}</span>
                  ${ann.pinned ? `<span class="flex items-center gap-2" style="color:var(--accent); font-weight:600; gap:3px;">${icons.pin} Pinned</span>` : ''}
                  <span>${esc(ann.authorName)}</span>
                  <span>·</span>
                  <span>${formatDate(ann.createdAt)}</span>
                </div>
                <div class="ann-title">${esc(ann.title)}</div>
                <p class="ann-body">${esc(ann.body)}</p>
              </article>
            `).join('')
          }
        </div>
      </section>

      <!-- Upcoming Events Preview -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2>Upcoming Events</h2>
            <p class="text-sm text-muted">Exams, workshops, and class milestones.</p>
          </div>
          ${activeSem ? `<button class="btn btn-sm" id="ov-view-all-evt">Open Schedule</button>` : ''}
        </div>
        <div class="card-body">
          ${!activeSem || activeSem.events.length === 0
            ? `<div class="empty-state">No upcoming events scheduled yet.</div>`
            : activeSem.events.slice(0, 4).map((evt) => {
              const md = getMonthDay(evt.date);
              return `
                <div class="event-row">
                  <div class="event-date-box">
                    <div class="month">${esc(md.month)}</div>
                    <div class="day">${esc(md.day)}</div>
                  </div>
                  <div style="flex:1; min-width:0;">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                      <span style="font-weight:700; font-size:14px;">${esc(evt.title)}</span>
                      <span class="ql-cat">${esc(evt.category)}</span>
                    </div>
                    <div class="text-sm text-muted mt-2">${esc(evt.time || '')}${evt.venue ? ` · ${esc(evt.venue)}` : ''}</div>
                  </div>
                </div>
              `;
            }).join('')
          }
        </div>
      </section>
    </div>
  `;

  // Wire navigation
  container.querySelector('#ov-open-active-sem')?.addEventListener('click', () => ctx.navigate(`/sem/${activeSem.slug}`));
  container.querySelector('#ov-open-attendance')?.addEventListener('click', () => ctx.navigate('/attendance'));
  container.querySelector('#ov-view-all-ann')?.addEventListener('click', () => ctx.navigate(`/sem/${activeSem.slug}?tab=announcements`));
  container.querySelector('#ov-view-all-evt')?.addEventListener('click', () => ctx.navigate(`/sem/${activeSem.slug}?tab=events`));
  container.querySelectorAll('[data-open-sem]').forEach((btn) => {
    btn.addEventListener('click', () => ctx.navigate(`/sem/${btn.dataset.openSem}`));
  });

  // New Semester Page modal
  const openNewSem = () => ctx.openNewSemesterModal();
  container.querySelector('#ov-new-page-btn')?.addEventListener('click', openNewSem);
  container.querySelector('#ov-add-sem-inline')?.addEventListener('click', openNewSem);
  container.querySelector('#ov-add-sem-card')?.addEventListener('click', openNewSem);

  // Quick Link CRUD
  const openQuickLinkModal = (existing = null) => {
    openModal({
      title: existing ? 'Edit Quick Link' : 'Add Quick Link',
      bodyHtml: `
        <form id="ql-form">
          <div class="field">
            <label for="ql-title">Link Title</label>
            <input class="input" id="ql-title" name="title" value="${esc(existing?.title || '')}" placeholder="e.g. Google Drive Notes Folder" required />
          </div>
          <div class="field">
            <label for="ql-url">URL</label>
            <input class="input" id="ql-url" name="url" value="${esc(existing?.url || '')}" placeholder="https://..." required />
          </div>
          <div class="form-row">
            <div class="field">
              <label for="ql-cat">Category</label>
              <input class="input" id="ql-cat" name="category" value="${esc(existing?.category || 'Academics')}" placeholder="Academics, Exams, Code" />
            </div>
            <div class="field">
              <label for="ql-desc">Short Description</label>
              <input class="input" id="ql-desc" name="description" value="${esc(existing?.description || '')}" placeholder="Optional note" />
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        <button class="btn" type="button" id="ql-cancel">Cancel</button>
        <button class="btn btn-primary" type="button" id="ql-save">${existing ? 'Save Changes' : 'Add Link'}</button>
      `,
      onMount: (root, close) => {
        root.querySelector('#ql-cancel').addEventListener('click', close);
        root.querySelector('#ql-save').addEventListener('click', async () => {
          const fd = new FormData(root.querySelector('#ql-form'));
          const payload = Object.fromEntries(fd.entries());
          try {
            if (existing) {
              await apiRequest(`/api/quick-links/${existing.id}`, { method: 'PUT', body: payload });
              showToast('Quick link updated', 'success');
            } else {
              await apiRequest('/api/quick-links', { method: 'POST', body: payload });
              showToast('Quick link added to Overview', 'success');
            }
            close();
            await ctx.refreshState();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  };

  container.querySelector('#ov-add-ql-btn')?.addEventListener('click', () => openQuickLinkModal());
  container.querySelectorAll('[data-edit-ql]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const link = state.quickLinks.find((l) => l.id === btn.dataset.editQl);
      if (link) openQuickLinkModal(link);
    });
  });
  container.querySelectorAll('[data-del-ql]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/quick-links/${btn.dataset.delQl}`, { method: 'DELETE' });
        showToast('Quick link removed', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}
