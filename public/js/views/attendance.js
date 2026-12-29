import { apiRequest, getPushPermission, requestPushPermission } from '../api.js';
import {
  esc,
  isHost,
  icons,
  formatDate,
  attendanceBadgeHtml,
  attendanceGuidance,
  getAttendanceStatus,
  openModal,
  showToast
} from '../components.js';

export function renderAttendanceView(container, ctx) {
  const { state } = ctx;
  const user = state.currentUser;
  const host = isHost(user);

  const sem = state.semesters.find((s) => s.slug === ctx.ui.selectedAttSemSlug)
    || state.semesters.find((s) => s.slug === state.meta.activeSemesterSlug)
    || state.semesters[0];

  if (!sem) {
    container.innerHTML = `<div class="card"><div class="card-body empty-state">No semesters created yet.</div></div>`;
    return;
  }

  const students = state.users.filter((u) => u.role !== 'primary_host');
  const summaries = sem.attendanceSummaries || {};

  // Who is currently displayed in the detailed hero + subject cards
  if (host) {
    if (!ctx.ui.attFocusStudentId || !summaries[ctx.ui.attFocusStudentId]) {
      ctx.ui.attFocusStudentId = students[0]?.id || '';
    }
  } else {
    ctx.ui.attFocusStudentId = user?.id || '';
  }

  const focusStudentId = ctx.ui.attFocusStudentId;
  const focusStudent = students.find((s) => s.id === focusStudentId) || user;
  const focusStats = focusStudentId ? summaries[focusStudentId] : null;
  const attTab = ctx.ui.attTab || 'overview';
  const pushPerm = getPushPermission();

  // Compute class-wide stats for Host banner
  let classAvgPct = 100;
  let below75Count = 0;
  if (host && students.length) {
    const vals = students.map((s) => summaries[s.id]?.overallPercentage ?? 100);
    classAvgPct = vals.reduce((a, b) => a + b, 0) / vals.length;
    below75Count = vals.filter((v) => v < 75).length;
  }

  container.innerHTML = `
    <section class="page-hero">
      <div>
        <div class="hero-eyebrow">${esc(state.meta.className)} · BATCH ${esc(state.meta.batch)} · ATTENDANCE MAINTENANCE</div>
        <h1>Attendance Tracker</h1>
        <p class="hero-subtitle">
          Overall and subject-wise attendance calculated live from classes held and attended. Automatic push alerts fire whenever attendance drops below 75%.
        </p>
      </div>
      <div class="hero-actions">
        <select class="select" id="att-sem-select" style="width:auto; min-width:165px;">
          ${state.semesters.map((s) => `<option value="${esc(s.slug)}" ${s.slug === sem.slug ? 'selected' : ''}>${esc(s.title)}</option>`).join('')}
        </select>
        ${pushPerm !== 'granted' && pushPerm !== 'unsupported'
          ? `<button class="btn" id="att-enable-push">${icons.bell} Enable Push Alerts</button>`
          : pushPerm === 'granted'
            ? `<span class="readonly-pill" style="background:#dcfce7; color:#166534;">${icons.bell} Push Alerts On</span>`
            : ''
        }
      </div>
    </section>

    ${!user ? `
      <div class="info-banner mb-4">
        <span>Sign in as a <strong>Student</strong> to view your personal attendance alerts, or as a <strong>Host</strong> to mark daily attendance for CSE A.</span>
        <button class="btn btn-primary btn-sm" id="att-signin-btn">Sign In</button>
      </div>
    ` : ''}

    <!-- Threshold Legend -->
    <div class="flex items-center flex-wrap gap-3 mb-4" style="font-size:12px;">
      <span class="att-badge shining-green">&gt; 90% → VERY SAFE!!</span>
      <span class="att-badge neon-green">75% – 90% → QUITE SAFE!</span>
      <span class="att-badge danger-red">&lt; 75% → WARNING!! (+ Push Alert)</span>
    </div>

    ${host ? `
      <div class="subtabs">
        <button class="subtab ${attTab === 'overview' ? 'active' : ''}" data-att-tab="overview">${icons.shieldCheck} Student &amp; Subject View</button>
        <button class="subtab ${attTab === 'mark' ? 'active' : ''}" data-att-tab="mark">${icons.check} Mark Daily Attendance</button>
        <button class="subtab ${attTab === 'roster' ? 'active' : ''}" data-att-tab="roster">${icons.users} Class Roster (${students.length})</button>
        <button class="subtab ${attTab === 'history' ? 'active' : ''}" data-att-tab="history">${icons.clock} Daily History (${(sem.attendanceSessions || []).length})</button>
      </div>
    ` : ''}

    <div id="att-tab-body"></div>
  `;

  container.querySelector('#att-signin-btn')?.addEventListener('click', () => ctx.navigate('/login'));
  container.querySelector('#att-sem-select').addEventListener('change', (e) => {
    ctx.ui.selectedAttSemSlug = e.target.value;
    renderAttendanceView(container, ctx);
  });
  container.querySelector('#att-enable-push')?.addEventListener('click', async () => {
    const p = await requestPushPermission();
    showToast(
      p === 'granted' ? 'Browser push alerts enabled for attendance warnings!' : 'Notification permission was not granted.',
      p === 'granted' ? 'success' : 'warning'
    );
    renderAttendanceView(container, ctx);
  });
  container.querySelectorAll('[data-att-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.ui.attTab = btn.dataset.attTab;
      renderAttendanceView(container, ctx);
    });
  });

  const body = container.querySelector('#att-tab-body');
  if (!host || attTab === 'overview') {
    renderSummaryAndSubjects(body, ctx, sem, { host, students, focusStudent, focusStats, classAvgPct, below75Count });
  } else if (attTab === 'mark') {
    renderDailyMarker(body, ctx, sem, students);
  } else if (attTab === 'roster') {
    renderRosterMatrix(body, ctx, sem, students, summaries);
  } else if (attTab === 'history') {
    renderHistoryLog(body, ctx, sem, students);
  }
}

function renderSummaryAndSubjects(el, ctx, sem, { host, students, focusStudent, focusStats, classAvgPct, below75Count }) {
  const totalHeld = focusStats?.totalHeld ?? sem.subjects.reduce((a, s) => a + (Number(s.classesTaken) || 0), 0);
  const totalAttended = focusStats?.totalAttended ?? 0;
  const overallPct = focusStats?.overallPercentage ?? 0;
  const overallStatus = getAttendanceStatus(overallPct);
  const totalCredits = sem.subjects.reduce((a, s) => a + (Number(s.credits) || 0), 0);

  el.innerHTML = `
    ${focusStats ? `
      <div class="att-hero-summary">
        <div class="card">
          <div class="card-body">
            <div class="flex items-center justify-between gap-2 mb-3">
              <span class="stat-label">${host ? 'Selected Student Overall' : 'Your Overall Attendance'}</span>
              ${attendanceBadgeHtml(overallPct)}
            </div>
            ${host && students.length ? `
              <select class="select mb-3" id="att-focus-student" style="padding:7px 10px;">
                ${students.map((s) => `<option value="${esc(s.id)}" ${s.id === focusStudent?.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.rollNo)}) — ${(sem.attendanceSummaries[s.id]?.overallPercentage ?? 100).toFixed(1)}%</option>`).join('')}
              </select>
            ` : `<div style="font-weight:700; font-size:15px; margin-bottom:8px;">${esc(focusStudent?.name || '')} <span class="mono text-sm text-muted">(${esc(focusStudent?.rollNo || '')})</span></div>`}

            <div class="flex items-center justify-between gap-3 mt-2">
              <div class="att-big-pct" style="color:${overallStatus.key === 'warning' ? '#b91c1c' : overallStatus.key === 'quite_safe' ? '#047857' : '#059669'};">
                ${overallPct.toFixed(1)}%
              </div>
              <div style="text-align:right;">
                <div class="mono" style="font-size:16px; font-weight:700;">${totalAttended} / ${totalHeld}</div>
                <div class="text-sm text-muted">classes attended</div>
              </div>
            </div>

            <div class="att-progress-track" style="margin-top:16px; margin-bottom:20px;">
              <div class="att-progress-fill ${overallStatus.css}" style="width:${Math.min(100, overallPct)}%;"></div>
              <div class="threshold-tick" style="left:75%;"><span>75%</span></div>
              <div class="threshold-tick" style="left:90%;"><span>90%</span></div>
            </div>

            <div class="text-sm" style="color:var(--ink-secondary); padding-top:4px;">
              ${attendanceGuidance(totalAttended, totalHeld)}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3>${host ? 'Class Overview Metrics' : 'Safety Snapshot'}</h3>
            <span class="mono text-sm text-muted">${totalCredits} Total Credits</span>
          </div>
          <div class="card-body">
            <div class="stats-strip" style="grid-template-columns:repeat(3,minmax(0,1fr)); margin-bottom:0;">
              <div class="stat-card" style="background:var(--bg-subtle); box-shadow:none;">
                <span class="stat-label">${host ? 'Class Avg %' : 'Classes Held'}</span>
                <span class="stat-value mono">${host ? `${classAvgPct.toFixed(1)}%` : totalHeld}</span>
              </div>
              <div class="stat-card" style="background:var(--bg-subtle); box-shadow:none;">
                <span class="stat-label">${host ? 'Below 75%' : 'Classes Missed'}</span>
                <span class="stat-value mono" style="color:${(host ? below75Count : totalHeld - totalAttended) > 0 ? '#b91c1c' : '#15803d'};">
                  ${host ? below75Count : Math.max(0, totalHeld - totalAttended)}
                </span>
              </div>
              <div class="stat-card" style="background:var(--bg-subtle); box-shadow:none;">
                <span class="stat-label">Subjects</span>
                <span class="stat-value mono">${sem.subjects.length}</span>
              </div>
            </div>
            ${host ? `
              <div class="flex items-center justify-between flex-wrap gap-2 mt-4" style="padding-top:14px; border-top:1px solid var(--border-hairline);">
                <span class="text-sm text-muted">Mark today’s present/absent status for all CSE A students.</span>
                <button class="btn btn-primary btn-sm" id="att-quick-mark-btn">${icons.check} Mark Daily Attendance</button>
              </div>
            ` : `
              <div class="text-sm text-muted mt-4" style="padding-top:14px; border-top:1px solid var(--border-hairline);">
                Every time a Host marks you absent and your overall or subject percentage drops below 75%, you receive a real-time warning push notification.
              </div>
            `}
          </div>
        </div>
      </div>
    ` : ''}

    <div class="flex items-center justify-between flex-wrap gap-2 mb-3">
      <div>
        <h2 style="font-size:18px; font-weight:800;">Subject-Wise Attendance &amp; Credits</h2>
        <p class="text-sm text-muted">Individual calculation for every subject${host ? ' with inline editable credits and + classes held control.' : '.'}</p>
      </div>
    </div>

    ${sem.subjects.length === 0
      ? `<div class="card"><div class="card-body empty-state">No subjects in ${esc(sem.title)} yet.</div></div>`
      : `<div class="att-subject-grid">
          ${sem.subjects.map((sub) => {
            const subStat = focusStats?.subjects.find((x) => x.subjectId === sub.id);
            const held = subStat ? subStat.held : (sub.classesTaken || 0);
            const attended = subStat ? subStat.attended : 0;
            const pct = subStat ? subStat.percentage : 0;
            const st = getAttendanceStatus(pct);
            return `
              <div class="att-sub-card">
                <div class="flex items-center justify-between gap-2 mb-2">
                  <span class="subject-code">${esc(sub.code)}</span>
                  ${focusStats ? attendanceBadgeHtml(pct) : `<span class="readonly-pill">Sign in</span>`}
                </div>

                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <h3 style="font-size:15.5px; font-weight:700; flex:1; min-width:140px;">${esc(sub.name)}</h3>
                  <div class="flex items-center gap-2" title="Credits for ${esc(sub.name)}">
                    <span class="text-sm text-muted">Credits:</span>
                    ${host
                      ? `<input type="number" step="0.5" min="0" max="20" class="credits-inline-input" value="${esc(sub.credits)}" data-att-credit="${esc(sub.id)}" aria-label="Credits for ${esc(sub.name)}" />`
                      : `<span class="credits-bracket">(${esc(sub.credits)} Cr)</span>`
                    }
                  </div>
                </div>

                ${focusStats ? `
                  <div class="flex items-baseline justify-between mt-3">
                    <span class="mono" style="font-size:28px; font-weight:800; color:${st.key === 'warning' ? '#b91c1c' : st.key === 'quite_safe' ? '#047857' : '#059669'};">${pct.toFixed(1)}%</span>
                    <span class="mono text-sm" style="font-weight:600;">${attended} / ${held} attended</span>
                  </div>
                  <div class="att-progress-track" style="margin-bottom:18px;">
                    <div class="att-progress-fill ${st.css}" style="width:${Math.min(100, pct)}%;"></div>
                    <div class="threshold-tick" style="left:75%;"><span>75%</span></div>
                    <div class="threshold-tick" style="left:90%;"><span>90%</span></div>
                  </div>
                  <div class="text-sm text-muted" style="font-size:12px;">${attendanceGuidance(attended, held)}</div>
                ` : `
                  <div class="mt-3 text-sm text-muted">Classes held so far: <strong class="mono">${held}</strong></div>
                `}

                ${host ? `
                  <div class="flex items-center justify-between gap-2 mt-3" style="padding-top:12px; border-top:1px solid var(--border-hairline);">
                    <button class="btn btn-xs" data-att-plus-held="${esc(sub.id)}">${icons.plus} +1 Class Held (${held})</button>
                    <button class="btn btn-xs btn-primary" data-att-mark-sub="${esc(sub.id)}">Mark P/A</button>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>`
    }
  `;

  el.querySelector('#att-focus-student')?.addEventListener('change', (e) => {
    ctx.ui.attFocusStudentId = e.target.value;
    renderSummaryAndSubjects(el, ctx, sem, { host, students, focusStudent: students.find((s) => s.id === e.target.value), focusStats: sem.attendanceSummaries[e.target.value], classAvgPct, below75Count });
  });

  el.querySelector('#att-quick-mark-btn')?.addEventListener('click', () => {
    ctx.ui.attTab = 'mark';
    ctx.renderCurrent();
  });

  el.querySelectorAll('[data-att-credit]').forEach((inp) => {
    inp.addEventListener('change', async () => {
      try {
        await apiRequest(`/api/semesters/${sem.slug}/subjects/${inp.dataset.attCredit}`, {
          method: 'PUT',
          body: { credits: Number(inp.value) }
        });
        showToast('Subject credits updated permanently', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  el.querySelectorAll('[data-att-plus-held]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/semesters/${sem.slug}/subjects/${btn.dataset.attPlusHeld}/classes`, {
          method: 'POST',
          body: { delta: 1 }
        });
        showToast('Classes held incremented by 1', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  el.querySelectorAll('[data-att-mark-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.ui.attDraftSubjectId = btn.dataset.attMarkSub;
      ctx.ui.attTab = 'mark';
      ctx.renderCurrent();
    });
  });
}

function renderDailyMarker(el, ctx, sem, students) {
  const defaultSubId = ctx.ui.attDraftSubjectId && sem.subjects.some((s) => s.id === ctx.ui.attDraftSubjectId)
    ? ctx.ui.attDraftSubjectId
    : sem.subjects[0]?.id;

  if (!ctx.ui.attDraftRecords) {
    ctx.ui.attDraftRecords = {};
    students.forEach((s) => { ctx.ui.attDraftRecords[s.id] = 'P'; });
  }
  const records = ctx.ui.attDraftRecords;
  const today = new Date().toISOString().slice(0, 10);

  const presentCount = students.filter((s) => records[s.id] !== 'A').length;
  const absentCount = students.length - presentCount;

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>Mark Daily Attendance — ${esc(sem.title)}</h2>
          <p class="text-sm text-muted">Apply Present or Absent for every student. Any student dropping below 75% receives an instant push notification.</p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button class="btn btn-sm" id="mark-all-p">Mark All Present</button>
          <button class="btn btn-sm btn-danger" id="mark-all-a">Mark All Absent</button>
        </div>
      </div>
      <div class="card-body">
        ${sem.subjects.length === 0
          ? `<div class="empty-state">Add subjects in ${esc(sem.title)} first.</div>`
          : `
            <div class="form-row mb-4" style="grid-template-columns: 1.3fr 1fr 1.2fr;">
              <div class="field" style="margin-bottom:0;">
                <label for="mark-sub">Subject</label>
                <select class="select" id="mark-sub">
                  ${sem.subjects.map((s) => `<option value="${esc(s.id)}" ${s.id === defaultSubId ? 'selected' : ''}>${esc(s.code)} — ${esc(s.name)} (${s.credits} Cr)</option>`).join('')}
                </select>
              </div>
              <div class="field" style="margin-bottom:0;">
                <label for="mark-date">Class Date</label>
                <input class="input" id="mark-date" type="date" value="${esc(ctx.ui.attDraftDate || today)}" />
              </div>
              <div class="field" style="margin-bottom:0;">
                <label for="mark-topic">Lecture Topic / Note</label>
                <input class="input" id="mark-topic" value="${esc(ctx.ui.attDraftTopic || '')}" placeholder="e.g. Trees traversal lecture" />
              </div>
            </div>

            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Roll No</th>
                    <th>Student Name</th>
                    <th>Current Overall %</th>
                    <th>Status</th>
                    <th>Mark P / A</th>
                  </tr>
                </thead>
                <tbody>
                  ${students.map((stu) => {
                    const st = sem.attendanceSummaries?.[stu.id];
                    const curPct = st ? st.overallPercentage : 100;
                    const isAbsent = records[stu.id] === 'A';
                    return `
                      <tr>
                        <td class="mono font-semibold">${esc(stu.rollNo)}</td>
                        <td><strong>${esc(stu.name)}</strong> ${isHost(stu) ? `<span class="role-chip host" style="margin-left:4px;">Host</span>` : ''}</td>
                        <td class="mono">${curPct.toFixed(1)}% <span class="text-muted text-sm">(${st ? `${st.totalAttended}/${st.totalHeld}` : '0/0'})</span></td>
                        <td>${attendanceBadgeHtml(curPct)}</td>
                        <td>
                          <div class="pa-toggle">
                            <button type="button" class="pa-btn present ${!isAbsent ? 'active' : ''}" data-pa="${esc(stu.id)}:P">P</button>
                            <button type="button" class="pa-btn absent ${isAbsent ? 'active' : ''}" data-pa="${esc(stu.id)}:A">A</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>

            <div class="flex items-center justify-between flex-wrap gap-3 mt-4" style="padding-top:14px; border-top:1px solid var(--border-hairline);">
              <div class="mono text-sm">
                <strong style="color:#15803d;">${presentCount} Present</strong> ·
                <strong style="color:#b91c1c;">${absentCount} Absent</strong>
              </div>
              <button class="btn btn-primary" id="save-att-session">${icons.check} Save Attendance &amp; Trigger Alerts</button>
            </div>
          `
        }
      </div>
    </div>
  `;

  el.querySelector('#mark-sub')?.addEventListener('change', (e) => { ctx.ui.attDraftSubjectId = e.target.value; });
  el.querySelector('#mark-date')?.addEventListener('change', (e) => { ctx.ui.attDraftDate = e.target.value; });
  el.querySelector('#mark-topic')?.addEventListener('input', (e) => { ctx.ui.attDraftTopic = e.target.value; });

  el.querySelector('#mark-all-p')?.addEventListener('click', () => {
    students.forEach((s) => { ctx.ui.attDraftRecords[s.id] = 'P'; });
    renderDailyMarker(el, ctx, sem, students);
  });
  el.querySelector('#mark-all-a')?.addEventListener('click', () => {
    students.forEach((s) => { ctx.ui.attDraftRecords[s.id] = 'A'; });
    renderDailyMarker(el, ctx, sem, students);
  });

  el.querySelectorAll('[data-pa]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [sid, status] = btn.dataset.pa.split(':');
      ctx.ui.attDraftRecords[sid] = status;
      renderDailyMarker(el, ctx, sem, students);
    });
  });

  el.querySelector('#save-att-session')?.addEventListener('click', async () => {
    const subjectId = el.querySelector('#mark-sub').value;
    const date = el.querySelector('#mark-date').value;
    const topic = el.querySelector('#mark-topic').value;
    try {
      const res = await apiRequest(`/api/semesters/${sem.slug}/attendance/sessions`, {
        method: 'POST',
        body: { subjectId, date, topic, records: ctx.ui.attDraftRecords }
      });
      const alertCount = (res.alertedStudents || []).length;
      showToast(
        alertCount > 0
          ? `Attendance saved! Push warning sent to ${alertCount} student${alertCount > 1 ? 's' : ''} below 75%.`
          : 'Daily attendance saved permanently!',
        alertCount > 0 ? 'warning' : 'success',
        4800
      );
      ctx.ui.attDraftTopic = '';
      ctx.ui.attTab = 'overview';
      await ctx.refreshState();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function renderRosterMatrix(el, ctx, sem, students, summaries) {
  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>Class Attendance Roster — ${esc(sem.title)}</h2>
          <p class="text-sm text-muted">Complete attendance status across all subjects for every student in CSE A.</p>
        </div>
      </div>
      <div class="card-body table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>Roll No</th>
              <th>Student</th>
              ${sem.subjects.map((s) => `<th class="mono">${esc(s.code)}<br><span style="font-weight:500;font-size:10px;">(${s.credits} Cr)</span></th>`).join('')}
              <th>Overall %</th>
              <th>Safety Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${students.map((stu) => {
              const st = summaries[stu.id];
              return `
                <tr>
                  <td class="mono font-semibold">${esc(stu.rollNo)}</td>
                  <td><strong>${esc(stu.name)}</strong></td>
                  ${sem.subjects.map((sub) => {
                    const ss = st?.subjects.find((x) => x.subjectId === sub.id);
                    const pct = ss ? ss.percentage : 100;
                    return `<td class="mono" style="color:${pct < 75 ? '#b91c1c' : pct <= 90 ? '#047857' : '#059669'}; font-weight:600;">${pct.toFixed(0)}%</td>`;
                  }).join('')}
                  <td class="mono" style="font-weight:800;">${st ? st.overallPercentage.toFixed(1) : '—'}%</td>
                  <td>${st ? attendanceBadgeHtml(st.overallPercentage) : '—'}</td>
                  <td><button class="btn btn-xs" data-inspect-stu="${esc(stu.id)}">Inspect</button></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-inspect-stu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.ui.attFocusStudentId = btn.dataset.inspectStu;
      ctx.ui.attTab = 'overview';
      ctx.renderCurrent();
    });
  });
}

function renderHistoryLog(el, ctx, sem, students) {
  const filterSub = ctx.ui.attHistoryFilter || 'all';
  const sessions = (sem.attendanceSessions || [])
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((s) => filterSub === 'all' || s.subjectId === filterSub);

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2>Daily Attendance History</h2>
          <p class="text-sm text-muted">Review, edit, or delete previously recorded classes.</p>
        </div>
        <select class="select" id="hist-sub-filter" style="width:auto; min-width:190px;">
          <option value="all" ${filterSub === 'all' ? 'selected' : ''}>All Subjects</option>
          ${sem.subjects.map((s) => `<option value="${esc(s.id)}" ${filterSub === s.id ? 'selected' : ''}>${esc(s.code)} — ${esc(s.name)}</option>`).join('')}
        </select>
      </div>
      <div class="card-body table-scroll">
        ${sessions.length === 0
          ? `<div class="empty-state">No attendance sessions recorded yet.</div>`
          : `<table class="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Subject</th>
                  <th>Topic</th>
                  <th>Present / Absent</th>
                  <th>Absent Students</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${sessions.slice(0, 60).map((ses) => {
                  const sub = sem.subjects.find((x) => x.id === ses.subjectId);
                  const absentIds = Object.entries(ses.records || {}).filter(([, v]) => v === 'A').map(([id]) => id);
                  const presentCount = Object.values(ses.records || {}).filter((v) => v === 'P').length;
                  const absentNames = absentIds.map((id) => students.find((s) => s.id === id)?.rollNo || id).join(', ');
                  return `
                    <tr>
                      <td class="mono">${formatDate(ses.date)}</td>
                      <td><strong>${esc(sub?.code || '—')}</strong> <span class="text-sm text-muted">${esc(sub?.name || '')}</span></td>
                      <td>${esc(ses.topic || '—')}</td>
                      <td class="mono"><span style="color:#15803d; font-weight:700;">${presentCount}P</span> / <span style="color:#b91c1c; font-weight:700;">${absentIds.length}A</span></td>
                      <td class="mono text-sm" style="max-width:220px;">${absentNames || '<span class="text-muted">None</span>'}</td>
                      <td>
                        <div class="flex gap-2">
                          <button class="btn btn-xs" data-edit-ses="${esc(ses.id)}">Edit</button>
                          <button class="btn btn-xs btn-danger" data-del-ses="${esc(ses.id)}">${icons.trash}</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>`
        }
      </div>
    </div>
  `;

  el.querySelector('#hist-sub-filter')?.addEventListener('change', (e) => {
    ctx.ui.attHistoryFilter = e.target.value;
    renderHistoryLog(el, ctx, sem, students);
  });

  el.querySelectorAll('[data-del-ses]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/semesters/${sem.slug}/attendance/sessions/${btn.dataset.delSes}`, { method: 'DELETE' });
        showToast('Attendance session deleted', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  el.querySelectorAll('[data-edit-ses]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ses = (sem.attendanceSessions || []).find((x) => x.id === btn.dataset.editSes);
      if (!ses) return;
      const draft = { ...ses.records };
      openModal({
        title: `Edit Session — ${formatDate(ses.date)}`,
        bodyHtml: `
          <div class="field">
            <label for="ed-topic">Topic</label>
            <input class="input" id="ed-topic" value="${esc(ses.topic || '')}" />
          </div>
          <div style="display:flex; flex-direction:column; gap:8px; max-height:300px; overflow-y:auto;">
            ${students.map((stu) => `
              <div class="flex items-center justify-between gap-2" style="padding:6px 8px; border:1px solid var(--border-hairline); border-radius:6px;">
                <div><strong>${esc(stu.name)}</strong> <span class="mono text-sm text-muted">${esc(stu.rollNo)}</span></div>
                <div class="pa-toggle">
                  <button type="button" class="pa-btn present ${draft[stu.id] !== 'A' ? 'active' : ''}" data-ed-pa="${esc(stu.id)}:P">P</button>
                  <button type="button" class="pa-btn absent ${draft[stu.id] === 'A' ? 'active' : ''}" data-ed-pa="${esc(stu.id)}:A">A</button>
                </div>
              </div>
            `).join('')}
          </div>
        `,
        footerHtml: `
          <button class="btn" type="button" id="ed-cancel">Cancel</button>
          <button class="btn btn-primary" type="button" id="ed-save">Save Updates</button>
        `,
        onMount: (root, close) => {
          root.querySelectorAll('[data-ed-pa]').forEach((b) => {
            b.addEventListener('click', () => {
              const [sid, val] = b.dataset.edPa.split(':');
              draft[sid] = val;
              root.querySelectorAll(`[data-ed-pa^="${sid}:"]`).forEach((x) => x.classList.remove('active'));
              b.classList.add('active');
            });
          });
          root.querySelector('#ed-cancel').addEventListener('click', close);
          root.querySelector('#ed-save').addEventListener('click', async () => {
            try {
              await apiRequest(`/api/semesters/${sem.slug}/attendance/sessions/${ses.id}`, {
                method: 'PUT',
                body: { topic: root.querySelector('#ed-topic').value, records: draft }
              });
              showToast('Session updated permanently', 'success');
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
