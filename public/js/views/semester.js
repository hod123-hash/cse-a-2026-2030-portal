import { apiRequest } from '../api.js';
import {
  esc,
  isHost,
  icons,
  formatDate,
  getMonthDay,
  openModal,
  showToast
} from '../components.js';
import { renderMarksSection } from './marks.js';

export function renderSemesterView(container, ctx, slug) {
  const { state } = ctx;
  const sem = state.semesters.find((s) => s.slug === slug || s.id === slug || String(s.number) === slug);
  if (!sem) {
    container.innerHTML = `
      <div class="card">
        <div class="card-body empty-state">
          <h3>Semester page not found</h3>
          <p class="mt-2">Return to Overview or create a new semester page.</p>
          <button class="btn btn-primary mt-3" id="sem-missing-back">Go to Overview</button>
        </div>
      </div>
    `;
    container.querySelector('#sem-missing-back').addEventListener('click', () => ctx.navigate('/overview'));
    return;
  }

  const host = isHost(state.currentUser);
  const urlTab = new URLSearchParams(window.location.search).get('tab');
  const activeTab = urlTab || ctx.ui.semTabs[sem.slug] || 'subjects';
  ctx.ui.semTabs[sem.slug] = activeTab;

  // Keep accordion open state across re-renders
  ctx.ui.openAccordions = ctx.ui.openAccordions || {};

  const totalCredits = (sem.subjects || []).reduce((acc, s) => acc + (Number(s.credits) || 0), 0);
  const isActiveSem = sem.slug === state.meta.activeSemesterSlug;

  container.innerHTML = `
    <section class="page-hero">
      <div>
        <div class="hero-eyebrow">${esc(state.meta.className)} · BATCH ${esc(state.meta.batch)} · ${isActiveSem ? 'ACTIVE SEMESTER' : 'PAGE'}</div>
        <h1>${esc(sem.title)}</h1>
        <p class="hero-subtitle">
          ${esc(sem.subtitle || `${state.meta.className} · Batch ${state.meta.batch}`)} ·
          <span class="mono">${(sem.subjects || []).length} subjects (${totalCredits} total credits)</span>
        </p>
      </div>
      <div class="hero-actions">
        <button class="btn" id="sem-go-attendance">${icons.clock} Attendance</button>
        ${host ? `
          <button class="btn" id="sem-edit-meta">${icons.edit} Edit Page</button>
          <button class="btn btn-primary" id="sem-new-page-btn">${icons.plus} New Page (Sem 3–8)</button>
        ` : `<span class="readonly-pill">${icons.lock} Read-only</span>`}
      </div>
    </section>

    <div class="subtabs" role="tablist">
      <button class="subtab ${activeTab === 'subjects' ? 'active' : ''}" data-sem-tab="subjects">${icons.book} Subjects &amp; Resources</button>
      <button class="subtab ${activeTab === 'announcements' ? 'active' : ''}" data-sem-tab="announcements">${icons.bell} Announcements (${(sem.announcements || []).length})</button>
      <button class="subtab ${activeTab === 'timetable' ? 'active' : ''}" data-sem-tab="timetable">${icons.clock} Timetable Schedule</button>
      <button class="subtab ${activeTab === 'events' ? 'active' : ''}" data-sem-tab="events">${icons.calendar} Upcoming Events (${(sem.events || []).length})</button>
      <button class="subtab ${activeTab === 'marks' ? 'active' : ''}" data-sem-tab="marks">${icons.shieldCheck} Marks &amp; Average</button>
    </div>

    <div id="sem-tab-content"></div>
  `;

  container.querySelector('#sem-go-attendance').addEventListener('click', () => ctx.navigate('/attendance'));
  container.querySelector('#sem-new-page-btn')?.addEventListener('click', () => ctx.openNewSemesterModal());

  container.querySelector('#sem-edit-meta')?.addEventListener('click', () => {
    openModal({
      title: `Edit ${sem.title}`,
      bodyHtml: `
        <form id="sem-edit-form">
          <div class="field">
            <label for="sem-title-inp">Page Title</label>
            <input class="input" id="sem-title-inp" name="title" value="${esc(sem.title)}" required />
          </div>
          <div class="field">
            <label for="sem-sub-inp">Subtitle / Academic Term</label>
            <input class="input" id="sem-sub-inp" name="subtitle" value="${esc(sem.subtitle || '')}" />
          </div>
          <label class="flex items-center gap-2 text-sm" style="cursor:pointer;">
            <input type="checkbox" name="setActive" ${isActiveSem ? 'checked' : ''} />
            <span>Set as active semester on Overview</span>
          </label>
        </form>
      `,
      footerHtml: `
        ${state.semesters.length > 1 ? `<button class="btn btn-danger" type="button" id="sem-del-btn" style="margin-right:auto;">Delete Page</button>` : ''}
        <button class="btn" type="button" id="sem-cancel-btn">Cancel</button>
        <button class="btn btn-primary" type="button" id="sem-save-btn">Save</button>
      `,
      onMount: (root, close) => {
        root.querySelector('#sem-cancel-btn').addEventListener('click', close);
        root.querySelector('#sem-save-btn').addEventListener('click', async () => {
          const form = root.querySelector('#sem-edit-form');
          const fd = new FormData(form);
          try {
            await apiRequest(`/api/semesters/${sem.slug}`, {
              method: 'PUT',
              body: {
                title: fd.get('title'),
                subtitle: fd.get('subtitle'),
                setActive: form.querySelector('[name="setActive"]').checked
              }
            });
            showToast('Page updated permanently', 'success');
            close();
            await ctx.refreshState();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
        root.querySelector('#sem-del-btn')?.addEventListener('click', async () => {
          try {
            await apiRequest(`/api/semesters/${sem.slug}`, { method: 'DELETE' });
            showToast(`${sem.title} deleted`, 'success');
            close();
            await ctx.refreshState();
            ctx.navigate('/overview');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  });

  container.querySelectorAll('[data-sem-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.semTab;
      ctx.ui.semTabs[sem.slug] = tab;
      const newUrl = `/sem/${sem.slug}?tab=${tab}`;
      window.history.replaceState({ cseaPath: newUrl, cseaSeeded: true }, '', newUrl);
      renderSemesterView(container, ctx, slug);
    });
  });

  const content = container.querySelector('#sem-tab-content');
  if (activeTab === 'subjects') renderSubjectsTab(content, ctx, sem, host);
  else if (activeTab === 'announcements') renderAnnouncementsTab(content, ctx, sem, host);
  else if (activeTab === 'timetable') renderTimetableTab(content, ctx, sem, host);
  else if (activeTab === 'events') renderEventsTab(content, ctx, sem, host);
  else if (activeTab === 'marks') renderMarksSection(content, ctx, sem, { standalone: false });
}

// ---- Subjects Tab (Separate columns, credits in brackets, + classes taken, dropdowns, custom columns) ----
function renderSubjectsTab(el, ctx, sem, host) {
  el.innerHTML = `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="font-size:18px; font-weight:800;">Subjects &amp; Study Materials</h2>
        <p class="text-sm text-muted">Each subject has its own column with credits, classes taken (+), dropdowns for PYQs, CT1, CT2, Assignments, and custom columns.</p>
      </div>
      ${host ? `
        <div class="flex items-center gap-2 flex-wrap">
          <button class="btn" id="sub-add-col-all">${icons.plus} Add Custom Column to All</button>
          <button class="btn btn-primary" id="sub-add-btn">${icons.plus} Add Subject</button>
        </div>
      ` : ''}
    </div>

    ${sem.subjects.length === 0
      ? `<div class="card"><div class="card-body empty-state">
          <p>No subjects added to ${esc(sem.title)} yet.</p>
          ${host ? `<button class="btn btn-primary mt-3" id="sub-empty-add">${icons.plus} Add First Subject</button>` : ''}
        </div></div>`
      : `<div class="subjects-grid">
          ${sem.subjects.map((sub) => `
            <article class="subject-col-card">
              <div class="subject-col-head">
                <div class="subject-code-row">
                  <span class="subject-code">${esc(sub.code)}</span>
                  ${host ? `
                    <div class="flex gap-2">
                      <button class="icon-btn" style="width:26px;height:26px;" data-edit-sub="${esc(sub.id)}" title="Edit subject">${icons.edit}</button>
                      <button class="icon-btn" style="width:26px;height:26px;color:#b91c1c;" data-del-sub="${esc(sub.id)}" title="Delete subject">${icons.trash}</button>
                    </div>
                  ` : ''}
                </div>
                <div class="subject-title">
                  <span>${esc(sub.name)}</span>
                  ${host
                    ? `<span class="credits-bracket">(<input type="number" step="0.5" min="0" max="20" class="credits-inline-input" value="${esc(sub.credits)}" data-sub-credit="${esc(sub.id)}" title="Edit credits" aria-label="Credits for ${esc(sub.name)}" /> Cr)</span>`
                    : `<span class="credits-bracket">(${esc(sub.credits)} Credits)</span>`
                  }
                </div>
                ${sub.faculty ? `<div class="text-sm text-muted" style="margin-top:4px;">${esc(sub.faculty)}</div>` : ''}

                <div class="subject-classes-bar">
                  <div>
                    <div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:var(--ink-muted);">Classes Taken</div>
                    <div class="text-sm text-muted" style="font-size:11px;">Synced with Attendance page</div>
                  </div>
                  <div class="classes-counter">
                    ${host ? `<button type="button" class="plus-btn minus" data-cls-delta="${esc(sub.id)}:-1" title="Decrease classes">−</button>` : ''}
                    <span class="counter-val">${esc(sub.classesTaken || 0)}</span>
                    ${host ? `<button type="button" class="plus-btn" data-cls-delta="${esc(sub.id)}:1" title="Add class taken (+)">+</button>` : ''}
                  </div>
                </div>
              </div>

              <div class="accordion-list">
                ${(sub.sections || []).map((sec) => {
                  const isOpen = Boolean(ctx.ui.openAccordions[sec.id]);
                  return `
                    <div class="accordion-item">
                      <button type="button" class="accordion-trigger" data-toggle-sec="${esc(sec.id)}" aria-expanded="${isOpen}">
                        <span>${esc(sec.title)}</span>
                        <span class="accordion-meta">
                          <span>${(sec.items || []).length}</span>
                          ${isOpen ? icons.chevronUp : icons.chevronDown}
                        </span>
                      </button>
                      ${isOpen ? `
                        <div class="accordion-panel">
                          ${(sec.items || []).length === 0
                            ? `<div class="text-sm text-muted" style="padding:4px 2px;">Nothing uploaded yet.</div>`
                            : (sec.items || []).map((item) => `
                              <div class="resource-row">
                                <div style="min-width:0; flex:1;">
                                  <div class="resource-title">
                                    ${item.url
                                      ? `<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-2" style="gap:4px;">${esc(item.title)} ${icons.external}</a>`
                                      : esc(item.title)
                                    }
                                  </div>
                                  ${item.detail ? `<div class="resource-detail">${esc(item.detail)}</div>` : ''}
                                  ${item.date ? `<div class="resource-detail mono">${formatDate(item.date)}</div>` : ''}
                                </div>
                                ${host ? `<button class="icon-btn" style="width:24px;height:24px;color:#b91c1c;" data-del-item="${esc(sub.id)}:${esc(sec.id)}:${esc(item.id)}" title="Delete">${icons.trash}</button>` : ''}
                              </div>
                            `).join('')
                          }
                          ${host ? `
                            <div class="flex items-center justify-between gap-2 mt-2">
                              <button class="btn btn-xs btn-primary" data-add-item="${esc(sub.id)}:${esc(sec.id)}">${icons.plus} Add to ${esc(sec.title)}</button>
                              ${sec.type === 'custom'
                                ? `<button class="btn btn-xs btn-danger" data-del-sec="${esc(sub.id)}:${esc(sec.id)}">Remove Column</button>`
                                : ''
                              }
                            </div>
                          ` : ''}
                        </div>
                      ` : ''}
                    </div>
                  `;
                }).join('')}

                ${host ? `
                  <button type="button" class="btn btn-sm" style="border-style:dashed; color:var(--ink-secondary); margin-top:2px;" data-add-sec="${esc(sub.id)}">
                    ${icons.plus} Add Custom Column
                  </button>
                ` : ''}
              </div>
            </article>
          `).join('')}
        </div>`
    }
  `;

  // Accordion toggle
  el.querySelectorAll('[data-toggle-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleSec;
      ctx.ui.openAccordions[id] = !ctx.ui.openAccordions[id];
      renderSubjectsTab(el, ctx, sem, host);
    });
  });

  // Inline credit edit
  el.querySelectorAll('[data-sub-credit]').forEach((inp) => {
    inp.addEventListener('change', async () => {
      try {
        await apiRequest(`/api/semesters/${sem.slug}/subjects/${inp.dataset.subCredit}`, {
          method: 'PUT',
          body: { credits: Number(inp.value) }
        });
        showToast('Credits updated & synced with Attendance', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // + / - Classes taken
  el.querySelectorAll('[data-cls-delta]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [subId, deltaStr] = btn.dataset.clsDelta.split(':');
      try {
        await apiRequest(`/api/semesters/${sem.slug}/subjects/${subId}/classes`, {
          method: 'POST',
          body: { delta: Number(deltaStr) }
        });
        showToast(Number(deltaStr) > 0 ? 'Added 1 class taken' : 'Decremented classes taken', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Add / Edit Subject
  const openSubjectModal = (existing = null) => {
    openModal({
      title: existing ? 'Edit Subject' : 'Add Subject Column',
      bodyHtml: `
        <form id="sub-form">
          <div class="form-row">
            <div class="field">
              <label for="sub-code">Subject Code</label>
              <input class="input mono" id="sub-code" name="code" value="${esc(existing?.code || '')}" placeholder="e.g. CS301" required />
            </div>
            <div class="field">
              <label for="sub-credits">Credits (in brackets)</label>
              <input class="input mono" id="sub-credits" name="credits" type="number" step="0.5" min="0" max="20" value="${esc(existing?.credits ?? 3)}" required />
            </div>
          </div>
          <div class="field">
            <label for="sub-name">Subject Name</label>
            <input class="input" id="sub-name" name="name" value="${esc(existing?.name || '')}" placeholder="e.g. Operating Systems" required />
          </div>
          <div class="field">
            <label for="sub-faculty">Faculty Name</label>
            <input class="input" id="sub-faculty" name="faculty" value="${esc(existing?.faculty || '')}" placeholder="e.g. Dr. Anitha K" />
          </div>
        </form>
      `,
      footerHtml: `
        <button class="btn" type="button" id="sub-cancel">Cancel</button>
        <button class="btn btn-primary" type="button" id="sub-save">${existing ? 'Save Changes' : 'Add Subject'}</button>
      `,
      onMount: (root, close) => {
        root.querySelector('#sub-cancel').addEventListener('click', close);
        root.querySelector('#sub-save').addEventListener('click', async () => {
          const fd = new FormData(root.querySelector('#sub-form'));
          const payload = Object.fromEntries(fd.entries());
          try {
            if (existing) {
              await apiRequest(`/api/semesters/${sem.slug}/subjects/${existing.id}`, { method: 'PUT', body: payload });
              showToast('Subject updated', 'success');
            } else {
              await apiRequest(`/api/semesters/${sem.slug}/subjects`, { method: 'POST', body: payload });
              showToast('Subject column added with PYQs, CT1, CT2 & Assignments', 'success');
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

  el.querySelector('#sub-add-btn')?.addEventListener('click', () => openSubjectModal());
  el.querySelector('#sub-empty-add')?.addEventListener('click', () => openSubjectModal());
  el.querySelectorAll('[data-edit-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = sem.subjects.find((x) => x.id === btn.dataset.editSub);
      if (s) openSubjectModal(s);
    });
  });
  el.querySelectorAll('[data-del-sub]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/semesters/${sem.slug}/subjects/${btn.dataset.delSub}`, { method: 'DELETE' });
        showToast('Subject removed', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Add Custom Column
  const openColumnModal = (subjectId, applyToAllDefault = false) => {
    openModal({
      title: applyToAllDefault ? 'Add Custom Column to All Subjects' : 'Add Custom Dropdown Column',
      bodyHtml: `
        <form id="col-form">
          <div class="field">
            <label for="col-title">Column Name</label>
            <input class="input" id="col-title" name="title" placeholder="e.g. Lab Manuals, Lecture Slides, Viva Prep" required />
          </div>
          <label class="flex items-center gap-2 text-sm" style="cursor:pointer;">
            <input type="checkbox" name="applyToAll" ${applyToAllDefault ? 'checked' : ''} />
            <span>Add this column to all subjects in ${esc(sem.title)}</span>
          </label>
        </form>
      `,
      footerHtml: `
        <button class="btn" type="button" id="col-cancel">Cancel</button>
        <button class="btn btn-primary" type="button" id="col-save">Add Column</button>
      `,
      onMount: (root, close) => {
        root.querySelector('#col-cancel').addEventListener('click', close);
        root.querySelector('#col-save').addEventListener('click', async () => {
          const form = root.querySelector('#col-form');
          const title = form.querySelector('[name="title"]').value.trim();
          const applyToAll = form.querySelector('[name="applyToAll"]').checked;
          if (!title) return;
          try {
            const targetSub = subjectId || sem.subjects[0]?.id || 'all';
            await apiRequest(`/api/semesters/${sem.slug}/subjects/${targetSub}/sections`, {
              method: 'POST',
              body: { title, applyToAll }
            });
            showToast(`Column "${title}" added`, 'success');
            close();
            await ctx.refreshState();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  };

  el.querySelector('#sub-add-col-all')?.addEventListener('click', () => openColumnModal(null, true));
  el.querySelectorAll('[data-add-sec]').forEach((btn) => {
    btn.addEventListener('click', () => openColumnModal(btn.dataset.addSec, false));
  });

  // Delete Custom Column
  el.querySelectorAll('[data-del-sec]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [subId, secId] = btn.dataset.delSec.split(':');
      try {
        await apiRequest(`/api/semesters/${sem.slug}/subjects/${subId}/sections/${secId}`, { method: 'DELETE' });
        showToast('Custom column removed', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Add Item inside dropdown section
  el.querySelectorAll('[data-add-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [subId, secId] = btn.dataset.addItem.split(':');
      const sub = sem.subjects.find((x) => x.id === subId);
      const sec = sub?.sections.find((x) => x.id === secId);
      openModal({
        title: `Add to ${sec?.title || 'Section'} (${sub?.code || ''})`,
        bodyHtml: `
          <form id="itm-form">
            <div class="field">
              <label for="itm-title">Title</label>
              <input class="input" id="itm-title" name="title" placeholder="e.g. 2025 Solved Paper or Assignment 3" required />
            </div>
            <div class="field">
              <label for="itm-detail">Details / Instructions</label>
              <textarea class="textarea" id="itm-detail" name="detail" placeholder="Syllabus topics, instructions, or notes…"></textarea>
            </div>
            <div class="form-row">
              <div class="field">
                <label for="itm-url">Resource Link (optional)</label>
                <input class="input" id="itm-url" name="url" placeholder="https://drive.google.com/..." />
              </div>
              <div class="field">
                <label for="itm-date">Date / Due Date</label>
                <input class="input" id="itm-date" name="date" type="date" value="${new Date().toISOString().slice(0, 10)}" />
              </div>
            </div>
          </form>
        `,
        footerHtml: `
          <button class="btn" type="button" id="itm-cancel">Cancel</button>
          <button class="btn btn-primary" type="button" id="itm-save">Upload Item</button>
        `,
        onMount: (root, close) => {
          root.querySelector('#itm-cancel').addEventListener('click', close);
          root.querySelector('#itm-save').addEventListener('click', async () => {
            const fd = new FormData(root.querySelector('#itm-form'));
            const payload = Object.fromEntries(fd.entries());
            try {
              await apiRequest(`/api/semesters/${sem.slug}/subjects/${subId}/sections/${secId}/items`, {
                method: 'POST',
                body: payload
              });
              ctx.ui.openAccordions[secId] = true;
              showToast('Uploaded permanently', 'success');
              close();
              await ctx.refreshState();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        }
      });
    });
  });

  // Delete Item
  el.querySelectorAll('[data-del-item]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [subId, secId, itemId] = btn.dataset.delItem.split(':');
      try {
        await apiRequest(`/api/semesters/${sem.slug}/subjects/${subId}/sections/${secId}/items/${itemId}`, { method: 'DELETE' });
        showToast('Item removed', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

// ---- Announcements Tab ----
function renderAnnouncementsTab(el, ctx, sem, host) {
  const sorted = (sem.announcements || []).slice().sort((a, b) => Number(b.pinned) - Number(a.pinned));
  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>Announcements Board — ${esc(sem.title)}</h2>
          <p class="text-sm text-muted">New notices broadcast immediately via real-time notifications to CSE A students.</p>
        </div>
        ${host ? `<button class="btn btn-primary btn-sm" id="ann-add-btn">${icons.plus} Post Announcement</button>` : ''}
      </div>
      <div class="card-body">
        ${sorted.length === 0
          ? `<div class="empty-state">No announcements posted for ${esc(sem.title)} yet.</div>`
          : sorted.map((ann) => `
            <article class="ann-item ${ann.pinned ? 'pinned' : ''}">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="ann-meta">
                  <span class="priority-tag ${esc(ann.priority)}">${esc(ann.priority)}</span>
                  ${ann.pinned ? `<span class="flex items-center" style="color:var(--accent); font-weight:700; gap:3px;">${icons.pin} Pinned</span>` : ''}
                  <span>By <strong>${esc(ann.authorName)}</strong></span>
                  <span>·</span>
                  <span>${formatDate(ann.createdAt)}</span>
                </div>
                ${host ? `
                  <div class="flex gap-2">
                    <button class="btn btn-xs" data-pin-ann="${esc(ann.id)}">${ann.pinned ? 'Unpin' : 'Pin'}</button>
                    <button class="btn btn-xs btn-danger" data-del-ann="${esc(ann.id)}">${icons.trash}</button>
                  </div>
                ` : ''}
              </div>
              <div class="ann-title">${esc(ann.title)}</div>
              <p class="ann-body">${esc(ann.body)}</p>
            </article>
          `).join('')
        }
      </div>
    </div>
  `;

  el.querySelector('#ann-add-btn')?.addEventListener('click', () => {
    openModal({
      title: `Post Announcement — ${sem.title}`,
      bodyHtml: `
        <form id="ann-form">
          <div class="field">
            <label for="ann-title">Title</label>
            <input class="input" id="ann-title" name="title" placeholder="e.g. Lab Exam Postponed to Friday" required />
          </div>
          <div class="field">
            <label for="ann-body">Message</label>
            <textarea class="textarea" id="ann-body" name="body" placeholder="Write the full announcement details…" required></textarea>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="ann-priority">Priority</label>
              <select class="select" id="ann-priority" name="priority">
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
                <option value="info">Info</option>
              </select>
            </div>
            <div class="field" style="justify-content:center; padding-top:18px;">
              <label class="flex items-center gap-2" style="cursor:pointer;">
                <input type="checkbox" name="pinned" />
                <span>Pin to top</span>
              </label>
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        <button class="btn" type="button" id="ann-cancel">Cancel</button>
        <button class="btn btn-primary" type="button" id="ann-save">Broadcast Notice</button>
      `,
      onMount: (root, close) => {
        root.querySelector('#ann-cancel').addEventListener('click', close);
        root.querySelector('#ann-save').addEventListener('click', async () => {
          const form = root.querySelector('#ann-form');
          const fd = new FormData(form);
          try {
            await apiRequest(`/api/semesters/${sem.slug}/announcements`, {
              method: 'POST',
              body: {
                title: fd.get('title'),
                body: fd.get('body'),
                priority: fd.get('priority'),
                pinned: form.querySelector('[name="pinned"]').checked
              }
            });
            showToast('Announcement broadcasted live!', 'success');
            close();
            await ctx.refreshState();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  });

  el.querySelectorAll('[data-pin-ann]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ann = sem.announcements.find((a) => a.id === btn.dataset.pinAnn);
      if (!ann) return;
      try {
        await apiRequest(`/api/semesters/${sem.slug}/announcements/${ann.id}`, {
          method: 'PUT',
          body: { pinned: !ann.pinned }
        });
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  el.querySelectorAll('[data-del-ann]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/semesters/${sem.slug}/announcements/${btn.dataset.delAnn}`, { method: 'DELETE' });
        showToast('Announcement deleted', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

// ---- Timetable Tab ----
function renderTimetableTab(el, ctx, sem, host) {
  const tt = sem.timetable || { days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], slots: [], grid: {} };
  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>Weekly Timetable — ${esc(sem.title)}</h2>
          <p class="text-sm text-muted">${host ? 'Click any slot to edit subject, room, or faculty permanently.' : 'Weekly schedule for CSE A · Batch 2026–2030.'}</p>
        </div>
      </div>
      <div class="card-body table-scroll">
        <table class="timetable-table">
          <thead>
            <tr>
              <th class="day-col">Day</th>
              ${(tt.slots || []).map((slot) => `<th>${esc(slot)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${(tt.days || []).map((day) => `
              <tr>
                <th class="day-col">${esc(day)}</th>
                ${(tt.slots || []).map((_, idx) => {
                  const cell = (tt.grid && tt.grid[day] && tt.grid[day][idx]) || { subject: '', room: '', faculty: '' };
                  return `
                    <td>
                      <div class="tt-cell ${host ? 'editable' : ''}" ${host ? `data-tt-day="${esc(day)}" data-tt-idx="${idx}"` : ''}>
                        ${cell.subject
                          ? `<div class="tt-subject">${esc(cell.subject)}</div>
                             <div class="tt-meta">${esc(cell.room || '')}${cell.faculty ? ` · ${esc(cell.faculty)}` : ''}</div>`
                          : `<div class="tt-meta">${host ? '+ Click to add' : '—'}</div>`
                        }
                      </div>
                    </td>
                  `;
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  if (host) {
    el.querySelectorAll('[data-tt-day]').forEach((cellEl) => {
      cellEl.addEventListener('click', () => {
        const day = cellEl.dataset.ttDay;
        const slotIndex = Number(cellEl.dataset.ttIdx);
        const existing = tt.grid?.[day]?.[slotIndex] || {};
        openModal({
          title: `Edit Slot — ${day} (${tt.slots[slotIndex] || ''})`,
          bodyHtml: `
            <form id="tt-form">
              <div class="field">
                <label for="tt-sub">Subject / Activity</label>
                <input class="input" id="tt-sub" name="subject" value="${esc(existing.subject || '')}" placeholder="e.g. Data Structures" />
              </div>
              <div class="form-row">
                <div class="field">
                  <label for="tt-room">Room / Lab</label>
                  <input class="input" id="tt-room" name="room" value="${esc(existing.room || '')}" placeholder="e.g. B-204" />
                </div>
                <div class="field">
                  <label for="tt-fac">Faculty</label>
                  <input class="input" id="tt-fac" name="faculty" value="${esc(existing.faculty || '')}" placeholder="e.g. Dr. Ramesh" />
                </div>
              </div>
            </form>
          `,
          footerHtml: `
            <button class="btn" type="button" id="tt-cancel">Cancel</button>
            <button class="btn btn-primary" type="button" id="tt-save">Save Slot</button>
          `,
          onMount: (root, close) => {
            root.querySelector('#tt-cancel').addEventListener('click', close);
            root.querySelector('#tt-save').addEventListener('click', async () => {
              const fd = new FormData(root.querySelector('#tt-form'));
              try {
                await apiRequest(`/api/semesters/${sem.slug}/timetable`, {
                  method: 'PUT',
                  body: {
                    day,
                    slotIndex,
                    subject: fd.get('subject'),
                    room: fd.get('room'),
                    faculty: fd.get('faculty')
                  }
                });
                showToast('Timetable updated', 'success');
                close();
                await ctx.refreshState();
              } catch (err) {
                showToast(err.message, 'error');
              }
            });
          }
        });
      });
    });
  }
}

// ---- Events Tab ----
function renderEventsTab(el, ctx, sem, host) {
  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>Upcoming Events — ${esc(sem.title)}</h2>
          <p class="text-sm text-muted">Workshops, exams, hackathons, and deadlines.</p>
        </div>
        ${host ? `<button class="btn btn-primary btn-sm" id="evt-add-btn">${icons.plus} Add Event</button>` : ''}
      </div>
      <div class="card-body">
        ${(sem.events || []).length === 0
          ? `<div class="empty-state">No upcoming events scheduled yet.</div>`
          : (sem.events || []).map((evt) => {
            const md = getMonthDay(evt.date);
            return `
              <div class="event-row">
                <div class="event-date-box">
                  <div class="month">${esc(md.month)}</div>
                  <div class="day">${esc(md.day)}</div>
                </div>
                <div style="flex:1; min-width:0;">
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div class="flex items-center gap-2 flex-wrap">
                      <strong style="font-size:15px;">${esc(evt.title)}</strong>
                      <span class="ql-cat">${esc(evt.category)}</span>
                    </div>
                    ${host ? `<button class="btn btn-xs btn-danger" data-del-evt="${esc(evt.id)}">${icons.trash}</button>` : ''}
                  </div>
                  <div class="text-sm text-muted mt-2">${esc(evt.time || '')}${evt.venue ? ` · ${esc(evt.venue)}` : ''}</div>
                  ${evt.description ? `<p class="text-sm mt-2" style="color:var(--ink-secondary);">${esc(evt.description)}</p>` : ''}
                </div>
              </div>
            `;
          }).join('')
        }
      </div>
    </div>
  `;

  el.querySelector('#evt-add-btn')?.addEventListener('click', () => {
    openModal({
      title: `Add Event — ${sem.title}`,
      bodyHtml: `
        <form id="evt-form">
          <div class="field">
            <label for="evt-title">Event Name</label>
            <input class="input" id="evt-title" name="title" placeholder="e.g. Guest Lecture on Cloud Systems" required />
          </div>
          <div class="form-row">
            <div class="field">
              <label for="evt-date">Date</label>
              <input class="input" id="evt-date" name="date" type="date" required />
            </div>
            <div class="field">
              <label for="evt-cat">Category</label>
              <input class="input" id="evt-cat" name="category" value="Workshop" placeholder="Exam, Hackathon, Club" />
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="evt-time">Time</label>
              <input class="input" id="evt-time" name="time" placeholder="e.g. 02:00 PM – 04:00 PM" />
            </div>
            <div class="field">
              <label for="evt-venue">Venue</label>
              <input class="input" id="evt-venue" name="venue" placeholder="e.g. Auditorium" />
            </div>
          </div>
          <div class="field">
            <label for="evt-desc">Description</label>
            <textarea class="textarea" id="evt-desc" name="description" placeholder="Optional details…"></textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button class="btn" type="button" id="evt-cancel">Cancel</button>
        <button class="btn btn-primary" type="button" id="evt-save">Add Event</button>
      `,
      onMount: (root, close) => {
        root.querySelector('#evt-cancel').addEventListener('click', close);
        root.querySelector('#evt-save').addEventListener('click', async () => {
          const fd = new FormData(root.querySelector('#evt-form'));
          try {
            await apiRequest(`/api/semesters/${sem.slug}/events`, {
              method: 'POST',
              body: Object.fromEntries(fd.entries())
            });
            showToast('Event added & notified', 'success');
            close();
            await ctx.refreshState();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  });

  el.querySelectorAll('[data-del-evt]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/semesters/${sem.slug}/events/${btn.dataset.delEvt}`, { method: 'DELETE' });
        showToast('Event deleted', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}
