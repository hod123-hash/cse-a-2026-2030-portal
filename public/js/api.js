// REST API helper + SSE real-time stream + Browser Push Notification API

export async function apiRequest(url, options = {}) {
  const opts = {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  };
  if (opts.body && typeof opts.body !== 'string') {
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function getPushPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestPushPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function triggerBrowserPush(title, body) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      tag: `csea-${Date.now()}`,
      renotify: true
    });
  } catch {
    // Some embedded webviews restrict Notification constructor silently
  }
}

let activeEventSource = null;

export function connectRealtime({ onConnected, onDisconnected, onNotification, onSync }) {
  if (activeEventSource) {
    activeEventSource.close();
    activeEventSource = null;
  }
  const es = new EventSource('/api/events', { withCredentials: true });
  activeEventSource = es;

  es.addEventListener('connected', () => onConnected && onConnected());
  es.addEventListener('notification', (ev) => {
    try {
      const data = JSON.parse(ev.data);
      onNotification && onNotification(data);
    } catch {}
  });
  es.addEventListener('sync', (ev) => {
    try {
      const data = JSON.parse(ev.data);
      onSync && onSync(data);
    } catch {}
  });
  es.onerror = () => onDisconnected && onDisconnected();

  return () => {
    es.close();
    if (activeEventSource === es) activeEventSource = null;
  };
}
