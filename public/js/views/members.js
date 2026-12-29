import { apiRequest } from '../api.js';
import {
  esc,
  isHost,
  icons,
  initials,
  formatRoleLabel,
  formatDateTime,
  attendanceBadgeHtml,
  openModal,
  showToast
} from '../components.js';

export function renderMembersView(container, ctx) {
  const { state } = ctx;
  const user = state.currentUser;
  const host = isHost(user);
  const activeSem = state.semesters.find((s) => s.slug === state.meta.activeSemesterSlug) || state.semesters[0];
  const hosts = state.users.filter((u) => isHost(u));
  const students = state.users.filter((u) => !isHost(u));

  container.innerHTML = `
    <section class="page-hero">
      <div>
        <div class="hero-eyebrow">${esc(state.meta.className)} · BATCH ${esc(state.meta.batch)} · ROLE PERMISSIONS</div>
        <h1>Members &amp; Host Management</h1>
        <p class="hero-subtitle">
          WhatsApp admin-style controls: Hosts can promote trusted classmates to Co-Host (Admin), demote co-hosts, and manage the CSE A roster with instant notifications.
        </p>
      </div>
      <div class="hero-actions">
        ${host
          ? `<button class="btn btn-primary" id="mem-add-btn">${icons.plus} Add Student / Host</button>`
          : `<span class="readonly-pill">${icons.lock} Only Hosts can manage roles</span>`
        }
      </div>
    </section>

    <div class="overview-grid">
      <section class="card">
        <div class="card-header">
          <div>
            <h2>Class Roster (${state.users.length})</h2>
            <p class="text-sm text-muted">${hosts.length} Host${hosts.length === 1 ? '' : 's'} · ${students.length} Student${students.length === 1 ? '' : 's'}</p>
          </div>
        </div>
        <div class="card-body table-scroll" style="padding:0;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Roll No</th>
                <th>Role</th>
                ${host ? `<th>Attendance</th>` : ''}
                ${host ? `<th>Host Admin Action</th>` : ''}
              </tr>
            </thead>
            <tbody>
              ${state.users.map((m) => {
                const st = activeSem?.attendanceSummaries?.[m.id];
                const isPrimary = m.role === 'primary_host';
                const mHost = isHost(m);
                return `
                  <tr>
                    <td>
                      <div class="flex items-center gap-3">
                        <div class="avatar ${isPrimary ? 'dark' : mHost ? 'blue' : ''}">${esc(initials(m.name))}</div>
                        <div>
                          <div style="font-weight:700;">${esc(m.name)} ${user && user.id === m.id ? '<span class="text-sm text-muted">(You)</span>' : ''}</div>
                          ${m.email ? `<div class="mono text-sm text-muted">${esc(m.email)}</div>` : ''}
                        </div>
                      </div>
                    </td>
                    <td class="mono font-semibold">${esc(m.rollNo)}</td>
                    <td><span class="role-chip ${esc(m.role)}">${mHost ? icons.shield : ''} ${esc(formatRoleLabel(m.role))}</span></td>
                    ${host ? `<td>${isPrimary ? '<span class="text-sm text-muted">Primary Host</span>' : st ? `<span class="mono font-semibold">${st.overallPercentage.toFixed(1)}%</span> ${attendanceBadgeHtml(st.overallPercentage)}` : '—'}</td>` : ''}
                    ${host ? `
                      <td>
                        ${isPrimary
                          ? `<span class="readonly-pill">Protected</span>`
                          : `<div class="flex gap-2">
                              ${m.role === 'student'
                                ? `<button class="btn btn-xs btn-primary" data-role-change="${esc(m.id)}:host">${icons.shield} Make Host</button>`
                                : `<button class="btn btn-xs" data-role-change="${esc(m.id)}:student">Remove Host</button>`
                              }
                              <button class="btn btn-xs btn-danger" data-del-user="${esc(m.id)}" title="Remove member">${icons.trash}</button>
                            </div>`
                        }
                      </td>
                    ` : ''}
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2>Recent Host Activity</h2>
            <p class="text-sm text-muted">Audit trail of permanent portal updates.</p>
          </div>
        </div>
        <div class="card-body">
          ${(state.activityLog || []).length === 0
            ? `<div class="empty-state">No activity logged yet.</div>`
            : `<div style="display:flex; flex-direction:column; gap:10px;">
                ${(state.activityLog || []).slice(0, 12).map((act) => `
                  <div style="padding:10px 12px; border:1px solid var(--border-hairline); border-radius:var(--radius-xs); background:var(--bg-subtle);">
                    <div style="font-size:13px;"><strong>${esc(act.actorName)}</strong> ${esc(act.action)}</div>
                    <div class="mono text-sm text-muted" style="font-size:11px; margin-top:3px;">${formatDateTime(act.createdAt)}</div>
                  </div>
                `).join('')}
              </div>`
          }
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-role-change]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [uid, role] = btn.dataset.roleChange.split(':');
      try {
        await apiRequest(`/api/users/${uid}/role`, { method: 'PUT', body: { role } });
        showToast(
          role === 'host' ? 'Promoted to Host (Admin)! Notification sent.' : 'Changed role back to Student.',
          'success'
        );
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('[data-del-user]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/users/${btn.dataset.delUser}`, { method: 'DELETE' });
        showToast('Member removed from class roster', 'success');
        await ctx.refreshState();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelector('#mem-add-btn')?.addEventListener('click', () => {
    openModal({
      title: 'Add Member to CSE A',
      bodyHtml: `
        <form id="mem-form">
          <div class="field">
            <label for="mem-name">Full Name</label>
            <input class="input" id="mem-name" name="name" placeholder="e.g. Divya Krishnan" required />
          </div>
          <div class="form-row">
            <div class="field">
              <label for="mem-roll">Roll Number</label>
              <input class="input mono" id="mem-roll" name="rollNo" placeholder="e.g. 26CSEA09" required />
            </div>
            <div class="field">
              <label for="mem-role">Role</label>
              <select class="select" id="mem-role" name="role">
                <option value="student">Student</option>
                <option value="host">Host (Admin)</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label for="mem-email">Email</label>
            <input class="input" id="mem-email" name="email" type="email" placeholder="divya@csea.edu" required />
          </div>
          <div class="field">
            <label for="mem-pass">Initial Password</label>
            <input class="input" id="mem-pass" name="password" value="student123" required minlength="4" />
          </div>
        </form>
      `,
      footerHtml: `
        <button class="btn" type="button" id="mem-cancel">Cancel</button>
        <button class="btn btn-primary" type="button" id="mem-save">Add Member</button>
      `,
      onMount: (root, close) => {
        root.querySelector('#mem-cancel').addEventListener('click', close);
        root.querySelector('#mem-save').addEventListener('click', async () => {
          const fd = new FormData(root.querySelector('#mem-form'));
          try {
            await apiRequest('/api/users', { method: 'POST', body: Object.fromEntries(fd.entries()) });
            showToast('Member added permanently', 'success');
            close();
            await ctx.refreshState();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  });
}
