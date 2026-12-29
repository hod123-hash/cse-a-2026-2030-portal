// Shared UI helpers, icons, safe escaping, modals, toasts, and status evaluators

export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isHost(user) {
  return Boolean(user && (user.role === 'primary_host' || user.role === 'host'));
}

export function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function formatRoleLabel(role) {
  if (role === 'primary_host') return 'Primary Host';
  if (role === 'host') return 'Host (Admin)';
  if (role === 'student') return 'Student';
  return 'Guest';
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function getMonthDay(dateStr) {
  const d = new Date(dateStr && dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return { month: '—', day: '—' };
  return {
    month: d.toLocaleDateString('en-IN', { month: 'short' }),
    day: String(d.getDate()).padStart(2, '0')
  };
}

// Exact Attendance threshold helper
export function getAttendanceStatus(pct) {
  const p = Number(pct) || 0;
  if (p > 90) return { key: 'very_safe', label: 'VERY SAFE!!', css: 'shining-green' };
  if (p >= 75) return { key: 'quite_safe', label: 'QUITE SAFE!', css: 'neon-green' };
  return { key: 'warning', label: 'WARNING!!', css: 'danger-red' };
}

export function attendanceBadgeHtml(pct) {
  const st = getAttendanceStatus(pct);
  return `<span class="att-badge ${st.css}">${st.key === 'warning' ? icons.alert : icons.shieldCheck} ${esc(st.label)}</span>`;
}

// Helper: classes needed to reach 75% OR safe bunks available
export function attendanceGuidance(attended, held) {
  if (!held) return 'No classes recorded yet.';
  const pct = (attended / held) * 100;
  if (pct < 75) {
    // (attended + x) / (held + x) >= 0.75 => x >= 3*held - 4*attended
    const need = Math.max(1, Math.ceil(3 * held - 4 * attended));
    return `Attend next ${need} consecutive ${need === 1 ? 'class' : 'classes'} to reach 75%.`;
  }
  // (attended) / (held + x) >= 0.75 => x <= (4*attended - 3*held)/3
  const canMiss = Math.floor((4 * attended - 3 * held) / 3);
  if (canMiss <= 0) return 'Right at the 75% safety edge — do not miss the next class.';
  return `Safe buffer: you can miss up to ${canMiss} ${canMiss === 1 ? 'class' : 'classes'} and stay ≥ 75%.`;
}

// Exact Marks comparison logic
export function evaluateMarks(marks, avg) {
  if (marks === null || marks === undefined || marks === '' || Number.isNaN(Number(marks))) {
    return { key: 'pending', label: 'Not uploaded', css: 'neutral', diffText: '' };
  }
  if (avg === null || avg === undefined || avg === '' || Number.isNaN(Number(avg))) {
    return { key: 'no_avg', label: 'Avg pending', css: 'neutral', diffText: '' };
  }
  const m = Number(marks);
  const a = Number(avg);
  const diff = +(m - a).toFixed(2);
  const diffText = diff > 0 ? `+${diff}` : `${diff}`;
  if (m > a + 2) {
    return { key: 'good', label: 'GOOD TO GO!!', css: 'green', diffText };
  }
  if (m > a && m <= a + 2) {
    return { key: 'intermittent', label: 'You are in an intermittent zone', css: 'amber', diffText };
  }
  if (m === a) {
    return { key: 'average', label: 'You are in the average zone', css: 'slight-red', diffText: '0' };
  }
  return { key: 'improve', label: 'IMPROVE !!', css: 'dark-red', diffText };
}

export function marksBadgeHtml(marks, avg) {
  const ev = evaluateMarks(marks, avg);
  return `<span class="marks-badge ${ev.css}">${esc(ev.label)}${ev.diffText && ev.key !== 'pending' && ev.key !== 'no_avg' ? ` <span class="mono">(${ev.diffText})</span>` : ''}</span>`;
}

// Clean, minimal inline SVG icon set
const s = (d, size = 16) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const icons = {
  back: s('<path d="m15 18-6-6 6-6"/><path d="M20 12H9"/>', 15),
  bell: s('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', 17),
  plus: s('<path d="M12 5v14M5 12h14"/>', 15),
  chevronDown: s('<path d="m6 9 6 6 6-6"/>', 15),
  chevronUp: s('<path d="m18 15-6-6-6 6"/>', 15),
  external: s('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>', 13),
  trash: s('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>', 14),
  edit: s('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>', 14),
  pin: s('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6a1 1 0 0 1 1-1V3H8v2a1 1 0 0 1 1 1z"/>', 13),
  calendar: s('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', 15),
  shield: s('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>', 14),
  shieldCheck: s('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>', 13),
  alert: s('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>', 13),
  book: s('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>', 15),
  users: s('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>', 15),
  close: s('<path d="M18 6 6 18M6 6l12 12"/>', 17),
  logout: s('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>', 15),
  lock: s('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', 13),
  link: s('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>', 14),
  check: s('<path d="M20 6 9 17l-5-5"/>', 15),
  clock: s('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', 14)
};

// Toast notifications
export function showToast(message, type = 'default', duration = 3800) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, duration);
}

// Modal controller
export function openModal({ title, bodyHtml, footerHtml, onMount }) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="overlay" id="active-modal-overlay">
      <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-header">
          <h3>${esc(title)}</h3>
          <button type="button" class="icon-btn" id="modal-close-btn" aria-label="Close modal">${icons.close}</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
      </div>
    </div>
  `;
  const close = () => { root.innerHTML = ''; };
  root.querySelector('#modal-close-btn').addEventListener('click', close);
  root.querySelector('#active-modal-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'active-modal-overlay') close();
  });
  const onKey = (e) => {
    if (e.key === 'Escape') {
      close();
      document.removeEventListener('keydown', onKey);
    }
  };
  document.addEventListener('keydown', onKey);
  if (onMount) onMount(root, close);
  return close;
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}
