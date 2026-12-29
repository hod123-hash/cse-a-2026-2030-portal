import { apiRequest } from '../api.js';
import {
  esc,
  isHost,
  icons,
  marksBadgeHtml,
  evaluateMarks,
  showToast
} from '../components.js';

// Reusable Marks & Average Evaluation Module
export function renderMarksSection(container, ctx, sem, { standalone = false } = {}) {
  const { state } = ctx;
  const user = state.currentUser;
  const host = isHost(user);
  const students = state.users.filter((u) => u.role !== 'primary_host');

  // Host can inspect/edit any student's marks; Student edits only their own
  if (!ctx.ui.selectedMarksStudentId || (!host && user && ctx.ui.selectedMarksStudentId !== user.id)) {
    ctx.ui.selectedMarksStudentId = host ? (students[0]?.id || '') : (user?.id || '');
  }
  const activeStudentId = ctx.ui.selectedMarksStudentId;
  const activeStudent = students.find((s) => s.id === activeStudentId) || user;
  const components = [
    { key: 'ct1', label: 'CT1' },
    { key: 'ct2', label: 'CT2' },
    { key: 'assignments', label: 'Assignments' }
  ];

  const avgMap = sem.marksAverages || {};
  const stuMarksMap = (sem.studentMarks && sem.studentMarks[activeStudentId]) || {};

  // Legend showing exact requested rules
  const legendHtml = `
    <div class="flex flex-wrap gap-2 mb-4" style="font-size:12px;">
      <span class="marks-badge green">&gt; avg + 2 → GOOD TO GO!!</span>
      <span class="marks-badge amber">avg &lt; marks ≤ avg + 2 → intermittent zone</span>
      <span class="marks-badge slight-red">marks = avg → average zone</span>
      <span class="marks-badge dark-red">marks &lt; avg → IMPROVE !!</span>
    </div>
  `;

  container.innerHTML = `
    ${standalone ? `
      <section class="page-hero">
        <div>
          <div class="hero-eyebrow">${esc(state.meta.className)} · BATCH ${esc(state.meta.batch)}</div>
          <h1>Marks &amp; Average Performance</h1>
          <p class="hero-subtitle">Hosts upload class average marks. Students upload their own scores to get instant color-coded zone feedback.</p>
        </div>
        <div class="hero-actions">
          <select class="select" id="marks-sem-select" style="width:auto; min-width:170px;">
            ${state.semesters.map((s) => `<option value="${esc(s.slug)}" ${s.slug === sem.slug ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}
          </select>
        </div>
      </section>
    ` : ''}

    <div class="card">
      <div class="card-header">
        <div>
          <h2>${esc(sem.title)} — Marks vs Class Average</h2>
          <p class="text-sm text-muted">
            ${host
              ? 'Update class average marks per subject and review or edit any student’s uploaded score.'
              : user
                ? `Uploading marks as ${esc(user.name)} (${esc(user.rollNo)}). Your feedback updates live.`
                : 'Sign in as a student to upload your marks and see your zone status.'
            }
          </p>
        </div>
        ${host && students.length ? `
          <div class="flex items-center gap-2">
            <label class="text-sm text-muted font-semibold" for="marks-student-select">Student:</label>
            <select class="select" id="marks-student-select" style="width:auto; min-width:210px;">
              ${students.map((s) => `<option value="${esc(s.id)}" ${s.id === activeStudentId ? 'selected' : ''}>${esc(s.name)} (${esc(s.rollNo)})</option>`).join('')}
            </select>
          </div>
        ` : ''}
      </div>
      <div class="card-body">
        ${legendHtml}
        ${sem.subjects.length === 0
          ? `<div class="empty-state">No subjects in ${esc(sem.title)} yet. Add subjects on the semester page first.</div>`
          : `<div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Subject (Credits)</th>
                    <th>Assessment</th>
                    <th>Class Average ${host ? '<span style="color:var(--accent);">(Host Edit)</span>' : ''}</th>
                    <th>${host ? esc(activeStudent?.name || 'Student') : 'Your'} Marks</th>
                    <th>Performance Zone</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${sem.subjects.map((sub) => {
                    return components.map((comp, cIdx) => {
                      const avg = avgMap[sub.id]?.[comp.key] ?? '';
                      const myMark = stuMarksMap[sub.id]?.[comp.key] ?? '';
                      const canEditAvg = host;
                      const canEditMark = Boolean(user && (host || user.id === activeStudentId));
                      const ev = evaluateMarks(myMark, avg);
                      return `
                        <tr data-marks-row="${esc(sub.id)}_${esc(comp.key)}">
                          ${cIdx === 0 ? `
                            <td rowspan="3" style="vertical-align:top; min-width:190px; border-right:1px solid var(--border-hairline);">
                              <div class="mono" style="font-size:11px; color:var(--accent); font-weight:700;">${esc(sub.code)}</div>
                              <div style="font-weight:700; font-size:13.5px; margin-top:2px;">${esc(sub.name)}</div>
                              <span class="credits-bracket" style="display:inline-block; margin-top:6px;">(${esc(sub.credits)} Credits)</span>
                            </td>
                          ` : ''}
                          <td><strong>${esc(comp.label)}</strong></td>
                          <td>
                            ${canEditAvg
                              ? `<div class="flex items-center gap-2">
                                  <input type="number" step="0.5" min="0" max="200" class="input mono" style="width:84px; padding:5px 8px;" value="${esc(avg)}" data-avg-input="${esc(sub.id)}:${esc(comp.key)}" placeholder="Avg" />
                                  <button type="button" class="btn btn-sm" data-save-avg="${esc(sub.id)}:${esc(comp.key)}">Save</button>
                                </div>`
                              : `<span class="mono font-semibold">${avg === '' || avg === null ? '—' : esc(avg)}</span>`
                            }
                          </td>
                          <td>
                            ${canEditMark
                              ? `<input type="number" step="0.5" min="0" max="200" class="input mono" style="width:88px; padding:5px 8px;" value="${esc(myMark)}" data-stu-input="${esc(sub.id)}:${esc(comp.key)}" placeholder="Marks" />`
                              : `<span class="mono">${myMark === '' ? '—' : esc(myMark)}</span>`
                            }
                          </td>
                          <td data-zone-cell="${esc(sub.id)}:${esc(comp.key)}">
                            ${marksBadgeHtml(myMark, avg)}
                            ${ev.key === 'good' || ev.key === 'intermittent' || ev.key === 'average' || ev.key === 'improve'
                              ? `<div class="text-sm text-muted mono" style="margin-top:3px; font-size:11px;">Score ${esc(myMark)} vs Avg ${esc(avg)}</div>`
                              : ''
                            }
                          </td>
                          <td>
                            ${canEditMark
                              ? `<button type="button" class="btn btn-sm btn-primary" data-save-stu="${esc(sub.id)}:${esc(comp.key)}">Upload</button>`
                              : `<span class="readonly-pill">${icons.lock} Sign in</span>`
                            }
                          </td>
                        </tr>
                      `;
                    }).join('');
                  }).join('')}
                </tbody>
              </table>
            </div>`
        }
      </div>
    </div>
  `;

  container.querySelector('#marks-sem-select')?.addEventListener('change', (e) => {
    ctx.ui.selectedMarksSemSlug = e.target.value;
    ctx.renderCurrent();
  });

  container.querySelector('#marks-student-select')?.addEventListener('change', (e) => {
    ctx.ui.selectedMarksStudentId = e.target.value;
    renderMarksSection(container, ctx, sem, { standalone });
  });

  // Live preview feedback while typing student marks!
  container.querySelectorAll('[data-stu-input]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const key = inp.dataset.stuInput;
      const [subId, comp] = key.split(':');
      const avgInp = container.querySelector(`[data-avg-input="${key}"]`);
      const avgVal = avgInp ? avgInp.value : (avgMap[subId]?.[comp] ?? '');
      const cell = container.querySelector(`[data-zone-cell="${key}"]`);
      if (cell) {
        cell.innerHTML = marksBadgeHtml(inp.value, avgVal);
      }
    });
  });

  // Host save class average
  container.querySelectorAll('[data-save-avg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.saveAvg;
      const [subjectId, component] = key.split(':');
      const val = container.querySelector(`[data-avg-input="${key}"]`).value;
      try {
        await apiRequest(`/api/semesters/${sem.slug}/marks/averages`, {
          method: 'PUT',
          body: { subjectId, component, average: val }
        });
        showToast(`Class average saved (${component.toUpperCase()})`, 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Upload student marks
  container.querySelectorAll('[data-save-stu]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.saveStu;
      const [subjectId, component] = key.split(':');
      const val = container.querySelector(`[data-stu-input="${key}"]`).value;
      try {
        const res = await apiRequest(`/api/semesters/${sem.slug}/marks/student`, {
          method: 'PUT',
          body: {
            studentId: host ? activeStudentId : undefined,
            subjectId,
            component,
            marks: val
          }
        });
        const label = res.evaluation?.label || 'Saved';
        const toastType =
          res.evaluation?.key === 'good' ? 'success'
            : res.evaluation?.key === 'intermittent' ? 'warning'
              : res.evaluation?.key === 'improve' || res.evaluation?.key === 'average' ? 'error'
                : 'default';
        showToast(`Marks uploaded — ${label}`, toastType);
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

export function renderMarksStandaloneView(container, ctx) {
  const { state } = ctx;
  const sem = state.semesters.find((s) => s.slug === ctx.ui.selectedMarksSemSlug)
    || state.semesters.find((s) => s.slug === state.meta.activeSemesterSlug)
    || state.semesters[0];

  if (!sem) {
    container.innerHTML = `<div class="card"><div class="card-body empty-state">No semester pages created yet.</div></div>`;
    return;
  }
  renderMarksSection(container, ctx, sem, { standalone: true });
}
