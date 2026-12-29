import { apiRequest } from '../api.js';
import { esc, icons, showToast } from '../components.js';

export function renderAuthView(container, ctx) {
  let mode = 'login';

  const draw = () => {
    container.innerHTML = `
      <div class="auth-screen">
        <div class="auth-hero-panel">
          <div>
            <div class="flex items-center gap-3">
              <div class="brand-mark" style="background:#1d4ed8; width:44px; height:44px; font-size:15px;">CS</div>
              <div>
                <div style="font-family:var(--font-display); font-weight:800; font-size:17px;">CSE A</div>
                <div style="font-family:var(--font-mono); font-size:12px; color:#94a3b8;">Batch 2026–2030</div>
              </div>
            </div>
            <h1>Academic &amp; Attendance Command Center</h1>
            <p style="margin-top:14px; color:#cbd5e1; font-size:15px; max-width:460px; line-height:1.6;">
              One permanent workspace for every semester from Sem 2 through Sem 8 — with announcements, timetables, PYQs, CT1/CT2, marks evaluation, and live attendance alerts.
            </p>
            <div class="auth-feature-list">
              <div class="auth-feature">
                <span style="color:#60a5fa; margin-top:2px;">${icons.shieldCheck}</span>
                <div><strong>WhatsApp Admin-Style Host Control</strong>Only Hosts can edit pages, upload averages, mark attendance, and promote other students to Host.</div>
              </div>
              <div class="auth-feature">
                <span style="color:#34d399; margin-top:2px;">${icons.bell}</span>
                <div><strong>Real-Time Push Notifications</strong>Instant alerts for urgent notices, marks updates, role changes, and attendance dropping below 75%.</div>
              </div>
              <div class="auth-feature">
                <span style="color:#fbbf24; margin-top:2px;">${icons.book}</span>
                <div><strong>Permanent Disk Persistence</strong>Every update made by a Host is stored permanently and stays synced across reloads and sessions.</div>
              </div>
            </div>
          </div>
          <div style="font-size:12px; color:#64748b; font-family:var(--font-mono);">
            Department of Computer Science &amp; Engineering · Section A · 2026–2030
          </div>
        </div>

        <div class="auth-form-panel">
          <div class="auth-card">
            <div class="flex items-center justify-between mb-4">
              <div>
                <h2 style="font-size:21px; font-weight:800;">${mode === 'login' ? 'Sign in to CSE A' : 'Create Student Account'}</h2>
                <p class="text-sm text-muted" style="margin-top:3px;">${mode === 'login' ? 'Use your class email or roll number.' : 'Register as a student (Hosts can promote you later).'}</p>
              </div>
            </div>

            <div class="flex gap-2 mb-4" style="background:var(--bg-subtle); padding:4px; border-radius:var(--radius-sm); border:1px solid var(--border-hairline);">
              <button type="button" class="btn btn-sm ${mode === 'login' ? 'btn-primary' : ''}" style="flex:1; border:none;" id="auth-tab-login">Sign In</button>
              <button type="button" class="btn btn-sm ${mode === 'register' ? 'btn-primary' : ''}" style="flex:1; border:none;" id="auth-tab-register">Sign Up</button>
            </div>

            <form id="auth-form">
              ${mode === 'register' ? `
                <div class="field">
                  <label for="auth-name">Full Name</label>
                  <input class="input" id="auth-name" name="name" placeholder="e.g. Aditya Rao" required />
                </div>
                <div class="field">
                  <label for="auth-roll">Roll Number</label>
                  <input class="input mono" id="auth-roll" name="rollNo" placeholder="e.g. 26CSEA09" required />
                </div>
                <div class="field">
                  <label for="auth-email">Class Email</label>
                  <input class="input" id="auth-email" name="email" type="email" placeholder="aditya@csea.edu" required />
                </div>
              ` : `
                <div class="field">
                  <label for="auth-identifier">Email or Roll Number</label>
                  <input class="input" id="auth-identifier" name="identifier" placeholder="host@csea.edu or 26CSEA00" required />
                </div>
              `}
              <div class="field">
                <label for="auth-password">Password</label>
                <input class="input" id="auth-password" name="password" type="password" placeholder="Enter password" required minlength="4" />
              </div>
              <div id="auth-error" class="text-sm" style="color:#b91c1c; margin-bottom:10px; display:none;"></div>
              <button type="submit" class="btn btn-dark" style="width:100%; padding:10px 14px;" id="auth-submit-btn">
                ${mode === 'login' ? 'Sign In' : 'Register & Enter Portal'}
              </button>
            </form>

            ${mode === 'login' ? `
              <div class="demo-box">
                <div style="font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--ink-muted);">Quick Access Accounts</div>
                <button type="button" class="demo-btn" data-demo-email="host@csea.edu" data-demo-pass="host123">
                  <div>
                    <div style="font-weight:700; font-size:13px;">Primary Host (You)</div>
                    <div class="mono text-sm text-muted">host@csea.edu · host123</div>
                  </div>
                  <span class="role-chip primary_host">Host</span>
                </button>
                <button type="button" class="demo-btn" data-demo-email="arjun@csea.edu" data-demo-pass="student123">
                  <div>
                    <div style="font-weight:700; font-size:13px;">Arjun Nair (94.9% · VERY SAFE!!)</div>
                    <div class="mono text-sm text-muted">arjun@csea.edu · student123</div>
                  </div>
                  <span class="role-chip student">Student</span>
                </button>
                <button type="button" class="demo-btn" data-demo-email="rohan@csea.edu" data-demo-pass="student123">
                  <div>
                    <div style="font-weight:700; font-size:13px;">Rohan Kulkarni (67.1% · WARNING!!)</div>
                    <div class="mono text-sm text-muted">rohan@csea.edu · student123</div>
                  </div>
                  <span class="role-chip student">Student</span>
                </button>
              </div>
            ` : ''}

            <div class="mt-3" style="text-align:center;">
              <button type="button" class="btn btn-sm" id="auth-browse-guest" style="border:none; background:transparent; color:var(--ink-muted);">
                Continue as read-only guest →
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#auth-tab-login').addEventListener('click', () => { mode = 'login'; draw(); });
    container.querySelector('#auth-tab-register').addEventListener('click', () => { mode = 'register'; draw(); });
    container.querySelector('#auth-browse-guest').addEventListener('click', () => ctx.navigate('/overview'));

    container.querySelectorAll('.demo-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const email = btn.dataset.demoEmail;
          const password = btn.dataset.demoPass;
          const res = await apiRequest('/api/auth/login', { method: 'POST', body: { identifier: email, password } });
          showToast(`Signed in as ${res.user.name}`, 'success');
          await ctx.onAuthSuccess(res.state);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    const form = container.querySelector('#auth-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = container.querySelector('#auth-error');
      const submitBtn = container.querySelector('#auth-submit-btn');
      errBox.style.display = 'none';
      submitBtn.disabled = true;
      try {
        const fd = new FormData(form);
        const payload = Object.fromEntries(fd.entries());
        const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
        const res = await apiRequest(endpoint, { method: 'POST', body: payload });
        showToast(mode === 'login' ? `Welcome back, ${res.user.name}!` : `Account created for ${res.user.name}!`, 'success');
        await ctx.onAuthSuccess(res.state);
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
      }
    });
  };

  draw();
}
