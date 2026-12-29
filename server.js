'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const {
  loadDB,
  saveDB,
  addActivity,
  createEmptySemester,
  computeAttendanceStats,
  getAttendanceStatus,
  evaluateMarks
} = require('./lib/store');

const {
  COOKIE_NAME,
  TOKEN_TTL_MS,
  hashPassword,
  verifyPassword,
  generateId,
  signToken,
  verifyToken,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  sanitizeUser,
  isHostRole
} = require('./lib/auth');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Initialize persistent DB on boot
const dbInit = loadDB();

// Connected SSE clients: Set<{ res, userId, role }>
const sseClients = new Set();

function broadcastEvent(eventName, payload, recipientId = 'all') {
  const dataStr = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    if (
      recipientId === 'all' ||
      recipientId === client.userId ||
      (recipientId === 'hosts' && isHostRole(client.role))
    ) {
      try {
        client.res.write(dataStr);
      } catch {
        sseClients.delete(client);
      }
    }
  }
}

function pushNotification(db, { recipientId = 'all', type = 'info', title, message }) {
  const notif = {
    id: generateId('ntf'),
    recipientId,
    type,
    title,
    message,
    readBy: [],
    createdAt: new Date().toISOString()
  };
  db.notifications.unshift(notif);
  if (db.notifications.length > 250) {
    db.notifications = db.notifications.slice(0, 250);
  }
  broadcastEvent('notification', notif, recipientId);
  return notif;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

function sendError(res, status, message) {
  return sendJson(res, status, { error: message });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function getSessionUser(req) {
  const db = loadDB();
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  const payload = verifyToken(token, db.meta.sessionSecret);
  if (!payload || !payload.userId) return null;
  const user = db.users.find((u) => u.id === payload.userId);
  return user || null;
}

function buildPublicState(db, currentUser) {
  const userIsHost = currentUser && isHostRole(currentUser.role);
  const students = db.users.filter((u) => u.role !== 'primary_host');

  const safeUsers = db.users.map((u) => ({
    id: u.id,
    name: u.name,
    rollNo: u.rollNo,
    email: userIsHost || (currentUser && currentUser.id === u.id) ? u.email : undefined,
    role: u.role,
    createdAt: u.createdAt
  }));

  const semesters = db.semesters
    .slice()
    .sort((a, b) => a.number - b.number)
    .map((sem) => {
      // Compute attendance summary strictly respecting privacy for non-hosts
      const attendanceSummaries = {};
      if (userIsHost) {
        students.forEach((stu) => {
          attendanceSummaries[stu.id] = computeAttendanceStats(sem, stu.id);
        });
      } else if (currentUser) {
        attendanceSummaries[currentUser.id] = computeAttendanceStats(sem, currentUser.id);
      }

      // Compute visible marks
      const visibleStudentMarks = {};
      if (userIsHost) {
        Object.assign(visibleStudentMarks, sem.studentMarks || {});
      } else if (currentUser) {
        if (sem.studentMarks && sem.studentMarks[currentUser.id]) {
          visibleStudentMarks[currentUser.id] = sem.studentMarks[currentUser.id];
        }
      }

      return {
        ...sem,
        attendanceSessions: userIsHost ? sem.attendanceSessions || [] : [],
        attendanceSummaries,
        studentMarks: visibleStudentMarks
      };
    });

  const userNotifications = currentUser
    ? db.notifications.filter(
        (n) => n.recipientId === 'all' || n.recipientId === currentUser.id
      )
    : db.notifications.filter((n) => n.recipientId === 'all').slice(0, 15);

  return {
    meta: {
      className: db.meta.className,
      batch: db.meta.batch,
      department: db.meta.department,
      institution: db.meta.institution,
      activeSemesterSlug: db.meta.activeSemesterSlug,
      updatedAt: db.meta.updatedAt
    },
    currentUser: sanitizeUser(currentUser),
    users: safeUsers,
    semesters,
    quickLinks: db.quickLinks || [],
    notifications: userNotifications,
    activityLog: userIsHost ? (db.activityLog || []).slice(0, 30) : (db.activityLog || []).slice(0, 8)
  };
}

function getSemesterByParam(db, idOrSlug) {
  return db.semesters.find(
    (s) => s.id === idOrSlug || s.slug === idOrSlug || String(s.number) === String(idOrSlug)
  );
}

function notifyUpdate(scope = 'state') {
  broadcastEvent('sync', { scope, at: new Date().toISOString() }, 'all');
}

function requireAuth(req, res) {
  const user = getSessionUser(req);
  if (!user) {
    sendError(res, 401, 'Please sign in to continue.');
    return null;
  }
  return user;
}

function requireHost(req, res) {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (!isHostRole(user.role)) {
    sendError(res, 403, 'Host permission required to make changes.');
    return null;
  }
  return user;
}

function serveStatic(req, res, pathname) {
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(path.resolve(PUBLIC_DIR))) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(resolved, (err, stat) => {
    if (!err && stat.isFile()) {
      const ext = path.extname(resolved).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600'
      });
      fs.createReadStream(resolved).pipe(res);
      return;
    }

    // SPA History fallback: every client route (/overview, /attendance, /sem/sem-2, /marks, /members, /login) serves index.html
    const indexPath = path.join(PUBLIC_DIR, 'index.html');
    fs.readFile(indexPath, (readErr, content) => {
      if (readErr) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(content);
    });
  });
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method;
  const db = loadDB();

  // ---- SSE Real-Time Events ----
  if (method === 'GET' && pathname === '/api/events') {
    const user = getSessionUser(req);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, userId: user ? user.id : null })}\n\n`);

    const client = {
      res,
      userId: user ? user.id : null,
      role: user ? user.role : 'guest'
    };
    sseClients.add(client);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(client);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(client);
    });
    return;
  }

  // ---- Bootstrap / Full State ----
  if (method === 'GET' && pathname === '/api/state') {
    const user = getSessionUser(req);
    return sendJson(res, 200, buildPublicState(db, user));
  }

  // ---- Auth ----
  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readBody(req);
    const identifier = String(body.identifier || body.email || body.rollNo || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!identifier || !password) {
      return sendError(res, 400, 'Enter your email or roll number and password.');
    }
    const user = db.users.find(
      (u) => u.email.toLowerCase() === identifier || u.rollNo.toLowerCase() === identifier
    );
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return sendError(res, 401, 'Invalid credentials. Please check and try again.');
    }
    const token = signToken({ userId: user.id, exp: Date.now() + TOKEN_TTL_MS }, db.meta.sessionSecret);
    setSessionCookie(res, token);
    return sendJson(res, 200, { user: sanitizeUser(user), state: buildPublicState(db, user) });
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const rollNo = String(body.rollNo || '').trim().toUpperCase();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!name || !rollNo || !email || password.length < 4) {
      return sendError(res, 400, 'Please fill name, roll number, email, and a password (min 4 chars).');
    }
    const exists = db.users.some(
      (u) => u.email.toLowerCase() === email || u.rollNo.toUpperCase() === rollNo
    );
    if (exists) {
      return sendError(res, 409, 'A student with that email or roll number already exists.');
    }
    const newUser = {
      id: generateId('usr'),
      name,
      rollNo,
      email,
      passwordHash: hashPassword(password),
      role: 'student',
      createdAt: new Date().toISOString()
    };
    db.users.push(newUser);
    addActivity(db, name, `Joined CSE A portal (${rollNo})`);
    saveDB(db);
    pushNotification(db, {
      recipientId: 'hosts',
      type: 'info',
      title: 'New Student Registered',
      message: `${name} (${rollNo}) joined CSE A · Batch 2026–2030.`
    });
    saveDB(db);
    notifyUpdate('users');

    const token = signToken({ userId: newUser.id, exp: Date.now() + TOKEN_TTL_MS }, db.meta.sessionSecret);
    setSessionCookie(res, token);
    return sendJson(res, 201, { user: sanitizeUser(newUser), state: buildPublicState(db, newUser) });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    clearSessionCookie(res);
    return sendJson(res, 200, { ok: true, state: buildPublicState(db, null) });
  }

  // ---- Notifications ----
  if (method === 'POST' && pathname === '/api/notifications/read-all') {
    const user = requireAuth(req, res);
    if (!user) return;
    db.notifications.forEach((n) => {
      if (n.recipientId === 'all' || n.recipientId === user.id) {
        if (!n.readBy.includes(user.id)) n.readBy.push(user.id);
      }
    });
    saveDB(db);
    return sendJson(res, 200, { ok: true });
  }

  const readNotifMatch = pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (method === 'POST' && readNotifMatch) {
    const user = requireAuth(req, res);
    if (!user) return;
    const notif = db.notifications.find((n) => n.id === readNotifMatch[1]);
    if (notif && !notif.readBy.includes(user.id)) {
      notif.readBy.push(user.id);
      saveDB(db);
    }
    return sendJson(res, 200, { ok: true });
  }

  // ---- Quick Links (Overview Page) ----
  if (method === 'POST' && pathname === '/api/quick-links') {
    const actor = requireHost(req, res);
    if (!actor) return;
    const body = await readBody(req);
    const title = String(body.title || '').trim();
    const url = String(body.url || '').trim();
    if (!title || !url) return sendError(res, 400, 'Title and URL are required.');
    const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    const link = {
      id: generateId('ql'),
      title,
      url: normalizedUrl,
      category: String(body.category || 'General').trim() || 'General',
      description: String(body.description || '').trim()
    };
    db.quickLinks.push(link);
    addActivity(db, actor.name, `Added quick link "${title}"`);
    saveDB(db);
    notifyUpdate('quickLinks');
    return sendJson(res, 201, { link });
  }

  const qlMatch = pathname.match(/^\/api\/quick-links\/([^/]+)$/);
  if (qlMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const id = qlMatch[1];
    if (method === 'PUT') {
      const body = await readBody(req);
      const link = db.quickLinks.find((l) => l.id === id);
      if (!link) return sendError(res, 404, 'Quick link not found.');
      if (body.title !== undefined) link.title = String(body.title).trim();
      if (body.url !== undefined) {
        const u = String(body.url).trim();
        link.url = /^https?:\/\//i.test(u) ? u : `https://${u}`;
      }
      if (body.category !== undefined) link.category = String(body.category).trim();
      if (body.description !== undefined) link.description = String(body.description).trim();
      addActivity(db, actor.name, `Updated quick link "${link.title}"`);
      saveDB(db);
      notifyUpdate('quickLinks');
      return sendJson(res, 200, { link });
    }
    if (method === 'DELETE') {
      const idx = db.quickLinks.findIndex((l) => l.id === id);
      if (idx === -1) return sendError(res, 404, 'Quick link not found.');
      const [removed] = db.quickLinks.splice(idx, 1);
      addActivity(db, actor.name, `Removed quick link "${removed.title}"`);
      saveDB(db);
      notifyUpdate('quickLinks');
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---- Members & Host Management (WhatsApp Admin style) ----
  if (method === 'POST' && pathname === '/api/users') {
    const actor = requireHost(req, res);
    if (!actor) return;
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const rollNo = String(body.rollNo || '').trim().toUpperCase();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || 'student123');
    const role = body.role === 'host' ? 'host' : 'student';
    if (!name || !rollNo || !email) return sendError(res, 400, 'Name, roll number, and email are required.');
    if (db.users.some((u) => u.email.toLowerCase() === email || u.rollNo.toUpperCase() === rollNo)) {
      return sendError(res, 409, 'Email or roll number already exists.');
    }
    const newUser = {
      id: generateId('usr'),
      name,
      rollNo,
      email,
      passwordHash: hashPassword(password),
      role,
      createdAt: new Date().toISOString()
    };
    db.users.push(newUser);
    addActivity(db, actor.name, `Added member ${name} (${rollNo}) as ${role === 'host' ? 'Host' : 'Student'}`);
    saveDB(db);
    notifyUpdate('users');
    return sendJson(res, 201, { user: sanitizeUser(newUser) });
  }

  const userRoleMatch = pathname.match(/^\/api\/users\/([^/]+)\/role$/);
  if (method === 'PUT' && userRoleMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const target = db.users.find((u) => u.id === userRoleMatch[1]);
    if (!target) return sendError(res, 404, 'Member not found.');
    if (target.role === 'primary_host') {
      return sendError(res, 403, 'The Primary Host cannot be demoted.');
    }
    const body = await readBody(req);
    const nextRole = body.role === 'host' ? 'host' : 'student';
    if (target.role !== nextRole) {
      target.role = nextRole;
      const label = nextRole === 'host' ? 'Host (Admin)' : 'Student';
      addActivity(db, actor.name, `${nextRole === 'host' ? 'Promoted' : 'Changed'} ${target.name} (${target.rollNo}) to ${label}`);
      pushNotification(db, {
        recipientId: target.id,
        type: 'role_change',
        title: nextRole === 'host' ? 'Promoted to Host (Admin)' : 'Host Role Removed',
        message: nextRole === 'host'
          ? `${actor.name} made you a Host for CSE A · Batch 2026–2030. You now have edit permissions.`
          : `${actor.name} changed your role back to Student (read-only).`
      });
      saveDB(db);
      notifyUpdate('users');
    }
    return sendJson(res, 200, { user: sanitizeUser(target) });
  }

  const userDelMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (method === 'DELETE' && userDelMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const target = db.users.find((u) => u.id === userDelMatch[1]);
    if (!target) return sendError(res, 404, 'Member not found.');
    if (target.role === 'primary_host') {
      return sendError(res, 403, 'The Primary Host cannot be removed.');
    }
    db.users = db.users.filter((u) => u.id !== target.id);
    db.semesters.forEach((sem) => {
      if (sem.studentMarks && sem.studentMarks[target.id]) {
        delete sem.studentMarks[target.id];
      }
      (sem.attendanceSessions || []).forEach((session) => {
        if (session.records && Object.prototype.hasOwnProperty.call(session.records, target.id)) {
          delete session.records[target.id];
        }
      });
    });
    db.notifications = db.notifications.filter((n) => n.recipientId !== target.id);
    addActivity(db, actor.name, `Removed ${target.name} (${target.rollNo}) from class roster`);
    saveDB(db);
    notifyUpdate('users');
    // Disconnect any open SSE stream belonging to the removed user
    for (const client of sseClients) {
      if (client.userId === target.id) {
        try { client.res.end(); } catch {}
        sseClients.delete(client);
      }
    }
    return sendJson(res, 200, { ok: true });
  }

  // ---- Semesters (Pages: Sem 2 .. Sem 8 & custom) ----
  if (method === 'POST' && pathname === '/api/semesters') {
    const actor = requireHost(req, res);
    if (!actor) return;
    const body = await readBody(req);
    const num = Number(body.number);
    if (!num || num < 1 || num > 12) return sendError(res, 400, 'Semester number must be between 1 and 12.');
    if (db.semesters.some((s) => s.number === num)) {
      return sendError(res, 409, `Semester ${num} already exists.`);
    }
    const sem = createEmptySemester(num, body.title, body.subtitle, actor.id);
    db.semesters.push(sem);
    db.semesters.sort((a, b) => a.number - b.number);
    if (body.setActive) {
      db.meta.activeSemesterSlug = sem.slug;
    }
    addActivity(db, actor.name, `Created new page: ${sem.title}`);
    pushNotification(db, {
      recipientId: 'all',
      type: 'info',
      title: `New Page Added: ${sem.title}`,
      message: `${actor.name} opened ${sem.title} for CSE A · Batch 2026–2030.`
    });
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 201, { semester: sem });
  }

  const semBaseMatch = pathname.match(/^\/api\/semesters\/([^/]+)$/);
  if (semBaseMatch) {
    const sem = getSemesterByParam(db, semBaseMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester page not found.');
    if (method === 'PUT') {
      const actor = requireHost(req, res);
      if (!actor) return;
      const body = await readBody(req);
      if (body.title !== undefined && String(body.title).trim()) sem.title = String(body.title).trim();
      if (body.subtitle !== undefined) sem.subtitle = String(body.subtitle).trim();
      if (body.setActive) db.meta.activeSemesterSlug = sem.slug;
      addActivity(db, actor.name, `Updated page details for ${sem.title}`);
      saveDB(db);
      notifyUpdate('semesters');
      return sendJson(res, 200, { semester: sem });
    }
    if (method === 'DELETE') {
      const actor = requireHost(req, res);
      if (!actor) return;
      if (db.semesters.length <= 1) {
        return sendError(res, 400, 'At least one semester page must remain.');
      }
      db.semesters = db.semesters.filter((s) => s.id !== sem.id);
      if (db.meta.activeSemesterSlug === sem.slug) {
        db.meta.activeSemesterSlug = db.semesters[0].slug;
      }
      addActivity(db, actor.name, `Deleted page ${sem.title}`);
      saveDB(db);
      notifyUpdate('semesters');
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---- Announcements ----
  const annCreateMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/announcements$/);
  if (method === 'POST' && annCreateMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, annCreateMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const body = await readBody(req);
    const title = String(body.title || '').trim();
    const content = String(body.body || '').trim();
    if (!title || !content) return sendError(res, 400, 'Title and message are required.');
    const ann = {
      id: generateId('ann'),
      title,
      body: content,
      priority: ['urgent', 'normal', 'info'].includes(body.priority) ? body.priority : 'normal',
      pinned: Boolean(body.pinned),
      authorName: actor.name,
      authorId: actor.id,
      createdAt: new Date().toISOString()
    };
    sem.announcements.unshift(ann);
    addActivity(db, actor.name, `Posted announcement "${title}" in ${sem.title}`);
    pushNotification(db, {
      recipientId: 'all',
      type: ann.priority === 'urgent' ? 'urgent_announcement' : 'announcement',
      title: `${ann.priority === 'urgent' ? 'URGENT: ' : ''}${title}`,
      message: `${sem.title} — ${content.slice(0, 110)}${content.length > 110 ? '…' : ''}`
    });
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 201, { announcement: ann });
  }

  const annItemMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/announcements\/([^/]+)$/);
  if (annItemMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, annItemMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const id = annItemMatch[2];
    if (method === 'PUT') {
      const ann = sem.announcements.find((a) => a.id === id);
      if (!ann) return sendError(res, 404, 'Announcement not found.');
      const body = await readBody(req);
      if (body.title !== undefined) ann.title = String(body.title).trim();
      if (body.body !== undefined) ann.body = String(body.body).trim();
      if (body.pinned !== undefined) ann.pinned = Boolean(body.pinned);
      if (body.priority !== undefined) ann.priority = body.priority;
      saveDB(db);
      notifyUpdate('semesters');
      return sendJson(res, 200, { announcement: ann });
    }
    if (method === 'DELETE') {
      sem.announcements = sem.announcements.filter((a) => a.id !== id);
      addActivity(db, actor.name, `Deleted an announcement in ${sem.title}`);
      saveDB(db);
      notifyUpdate('semesters');
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---- Events ----
  const evtCreateMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/events$/);
  if (method === 'POST' && evtCreateMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, evtCreateMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const body = await readBody(req);
    const title = String(body.title || '').trim();
    const date = String(body.date || '').trim();
    if (!title || !date) return sendError(res, 400, 'Title and date are required.');
    const evt = {
      id: generateId('evt'),
      title,
      date,
      time: String(body.time || '').trim(),
      venue: String(body.venue || '').trim(),
      category: String(body.category || 'Event').trim(),
      description: String(body.description || '').trim()
    };
    sem.events.push(evt);
    sem.events.sort((a, b) => a.date.localeCompare(b.date));
    addActivity(db, actor.name, `Added event "${title}" (${date}) in ${sem.title}`);
    pushNotification(db, {
      recipientId: 'all',
      type: 'event',
      title: `Upcoming Event: ${title}`,
      message: `${date}${evt.venue ? ` · ${evt.venue}` : ''} (${sem.title})`
    });
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 201, { event: evt });
  }

  const evtDelMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/events\/([^/]+)$/);
  if (method === 'DELETE' && evtDelMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, evtDelMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    sem.events = sem.events.filter((e) => e.id !== evtDelMatch[2]);
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 200, { ok: true });
  }

  // ---- Timetable ----
  const ttMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/timetable$/);
  if (method === 'PUT' && ttMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, ttMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const body = await readBody(req);
    if (body.day && Number.isInteger(body.slotIndex)) {
      if (!sem.timetable.grid[body.day]) return sendError(res, 400, 'Invalid day.');
      sem.timetable.grid[body.day][body.slotIndex] = {
        subject: String(body.subject || '').trim(),
        room: String(body.room || '').trim(),
        faculty: String(body.faculty || '').trim()
      };
      addActivity(db, actor.name, `Updated timetable (${body.day}, slot ${body.slotIndex + 1}) in ${sem.title}`);
    } else if (body.slots && Array.isArray(body.slots)) {
      sem.timetable.slots = body.slots.map((s) => String(s).trim());
    }
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 200, { timetable: sem.timetable });
  }

  // ---- Subjects ----
  const subCreateMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/subjects$/);
  if (method === 'POST' && subCreateMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, subCreateMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    if (!name) return sendError(res, 400, 'Subject name is required.');
    const credits = Math.max(0, Number(body.credits) || 0);
    const extraCols = (sem.customColumns || []).map((col) => ({
      id: generateId('sec'),
      title: col.title,
      type: 'custom',
      items: []
    }));
    const subject = {
      id: generateId('sub'),
      code: String(body.code || 'SUB').trim().toUpperCase(),
      name,
      credits,
      faculty: String(body.faculty || '').trim(),
      classesTaken: Math.max(0, Number(body.classesTaken) || 0),
      sections: [
        { id: generateId('sec'), title: 'Previous Year Questions', type: 'pyq', items: [] },
        { id: generateId('sec'), title: 'CT1', type: 'ct1', items: [] },
        { id: generateId('sec'), title: 'CT2', type: 'ct2', items: [] },
        { id: generateId('sec'), title: 'Assignments', type: 'assignments', items: [] },
        ...extraCols
      ]
    };
    sem.subjects.push(subject);
    sem.marksAverages[subject.id] = { ct1: null, ct2: null, assignments: null };
    addActivity(db, actor.name, `Added subject "${name} (${credits} Credits)" in ${sem.title}`);
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 201, { subject });
  }

  const subUpdateMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/subjects\/([^/]+)$/);
  if (subUpdateMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, subUpdateMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const sub = sem.subjects.find((s) => s.id === subUpdateMatch[2]);
    if (!sub) return sendError(res, 404, 'Subject not found.');
    if (method === 'PUT') {
      const body = await readBody(req);
      if (body.name !== undefined && String(body.name).trim()) sub.name = String(body.name).trim();
      if (body.code !== undefined) sub.code = String(body.code).trim().toUpperCase();
      if (body.faculty !== undefined) sub.faculty = String(body.faculty).trim();
      if (body.credits !== undefined) {
        const c = Number(body.credits);
        if (!Number.isNaN(c) && c >= 0 && c <= 20) sub.credits = c;
      }
      if (body.classesTaken !== undefined) {
        const val = Math.max(0, Math.floor(Number(body.classesTaken) || 0));
        const sessionCount = (sem.attendanceSessions || []).filter((s) => s.subjectId === sub.id).length;
        sub.classesTaken = Math.max(val, sessionCount);
      }
      addActivity(db, actor.name, `Updated ${sub.name} (${sub.credits} Cr) in ${sem.title}`);
      saveDB(db);
      notifyUpdate('semesters');
      return sendJson(res, 200, { subject: sub });
    }
    if (method === 'DELETE') {
      sem.subjects = sem.subjects.filter((s) => s.id !== sub.id);
      if (sem.marksAverages) delete sem.marksAverages[sub.id];
      if (sem.studentMarks) {
        Object.values(sem.studentMarks).forEach((map) => {
          if (map && Object.prototype.hasOwnProperty.call(map, sub.id)) {
            delete map[sub.id];
          }
        });
      }
      sem.attendanceSessions = (sem.attendanceSessions || []).filter((s) => s.subjectId !== sub.id);
      addActivity(db, actor.name, `Removed subject "${sub.name}" from ${sem.title}`);
      saveDB(db);
      notifyUpdate('semesters');
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---- Increment / Decrement Classes Taken (+) ----
  const subClassesMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/subjects\/([^/]+)\/classes$/);
  if (method === 'POST' && subClassesMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, subClassesMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const sub = sem.subjects.find((s) => s.id === subClassesMatch[2]);
    if (!sub) return sendError(res, 404, 'Subject not found.');
    const body = await readBody(req);
    const delta = Number(body.delta) === -1 ? -1 : 1;
    const sessionCount = (sem.attendanceSessions || []).filter((s) => s.subjectId === sub.id).length;
    if (delta === -1 && sub.classesTaken <= sessionCount) {
      return sendError(res, 400, `Cannot reduce below recorded attendance sessions (${sessionCount}). Delete a session on Attendance page instead.`);
    }
    sub.classesTaken = Math.max(0, (Number(sub.classesTaken) || 0) + delta);
    addActivity(db, actor.name, `${delta > 0 ? 'Incremented' : 'Decremented'} classes taken for ${sub.name} → ${sub.classesTaken}`);
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 200, { classesTaken: sub.classesTaken });
  }

  // ---- Subject Dropdown Sections (Custom Columns + Items) ----
  const subSecMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/subjects\/([^/]+)\/sections$/);
  if (method === 'POST' && subSecMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, subSecMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const body = await readBody(req);
    const title = String(body.title || '').trim();
    if (!title) return sendError(res, 400, 'Column / section title is required.');

    if (body.applyToAll) {
      sem.customColumns = sem.customColumns || [];
      if (!sem.customColumns.some((c) => c.title.toLowerCase() === title.toLowerCase())) {
        sem.customColumns.push({ id: generateId('col'), title });
      }
      sem.subjects.forEach((s) => {
        if (!s.sections.some((sec) => sec.title.toLowerCase() === title.toLowerCase())) {
          s.sections.push({ id: generateId('sec'), title, type: 'custom', items: [] });
        }
      });
      addActivity(db, actor.name, `Added custom column "${title}" to all subjects in ${sem.title}`);
    } else {
      const sub = sem.subjects.find((s) => s.id === subSecMatch[2]);
      if (!sub) return sendError(res, 404, 'Subject not found.');
      sub.sections.push({ id: generateId('sec'), title, type: 'custom', items: [] });
      addActivity(db, actor.name, `Added column "${title}" to ${sub.name}`);
    }
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 201, { ok: true });
  }

  const subSecDelMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/subjects\/([^/]+)\/sections\/([^/]+)$/);
  if (method === 'DELETE' && subSecDelMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, subSecDelMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const sub = sem.subjects.find((s) => s.id === subSecDelMatch[2]);
    if (!sub) return sendError(res, 404, 'Subject not found.');
    sub.sections = sub.sections.filter((sec) => sec.id !== subSecDelMatch[3]);
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 200, { ok: true });
  }

  const secItemAddMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/subjects\/([^/]+)\/sections\/([^/]+)\/items$/);
  if (method === 'POST' && secItemAddMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, secItemAddMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const sub = sem.subjects.find((s) => s.id === secItemAddMatch[2]);
    if (!sub) return sendError(res, 404, 'Subject not found.');
    const sec = sub.sections.find((x) => x.id === secItemAddMatch[3]);
    if (!sec) return sendError(res, 404, 'Section not found.');
    const body = await readBody(req);
    const title = String(body.title || '').trim();
    if (!title) return sendError(res, 400, 'Item title is required.');
    const rawUrl = String(body.url || '').trim();
    const item = {
      id: generateId('itm'),
      title,
      detail: String(body.detail || '').trim(),
      url: rawUrl ? (/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`) : '',
      date: String(body.date || new Date().toISOString().slice(0, 10)).trim()
    };
    sec.items.unshift(item);
    addActivity(db, actor.name, `Added "${title}" under ${sub.name} → ${sec.title}`);
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 201, { item });
  }

  const secItemDelMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/subjects\/([^/]+)\/sections\/([^/]+)\/items\/([^/]+)$/);
  if (method === 'DELETE' && secItemDelMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, secItemDelMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const sub = sem.subjects.find((s) => s.id === secItemDelMatch[2]);
    if (!sub) return sendError(res, 404, 'Subject not found.');
    const sec = sub.sections.find((x) => x.id === secItemDelMatch[3]);
    if (!sec) return sendError(res, 404, 'Section not found.');
    sec.items = sec.items.filter((i) => i.id !== secItemDelMatch[4]);
    saveDB(db);
    notifyUpdate('semesters');
    return sendJson(res, 200, { ok: true });
  }

  // ---- Marks: Host uploads Class Averages ----
  const avgMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/marks\/averages$/);
  if (method === 'PUT' && avgMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, avgMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const body = await readBody(req);
    const { subjectId, component, average } = body;
    const sub = sem.subjects.find((s) => s.id === subjectId);
    if (!sub) return sendError(res, 404, 'Subject not found.');
    const validComp = ['ct1', 'ct2', 'assignments'].includes(component) ? component : null;
    if (!validComp) return sendError(res, 400, 'Invalid component.');
    const val = average === '' || average === null ? null : Number(average);
    if (val !== null && (Number.isNaN(val) || val < 0 || val > 200)) {
      return sendError(res, 400, 'Enter a valid numeric average mark.');
    }
    sem.marksAverages = sem.marksAverages || {};
    sem.marksAverages[subjectId] = sem.marksAverages[subjectId] || { ct1: null, ct2: null, assignments: null };
    sem.marksAverages[subjectId][validComp] = val;
    addActivity(db, actor.name, `Updated class average for ${sub.name} (${validComp.toUpperCase()}) → ${val ?? '—'}`);
    pushNotification(db, {
      recipientId: 'all',
      type: 'marks',
      title: `Class Average Updated: ${sub.code}`,
      message: `${sub.name} ${validComp.toUpperCase()} average is now ${val ?? 'cleared'}. Upload your marks to check your zone.`
    });
    saveDB(db);
    notifyUpdate('marks');
    return sendJson(res, 200, { averages: sem.marksAverages[subjectId] });
  }

  // ---- Marks: Student uploads OWN marks (or Host updates a student's marks) ----
  const stuMarksMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/marks\/student$/);
  if (method === 'PUT' && stuMarksMatch) {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, stuMarksMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const body = await readBody(req);
    const targetUserId = isHostRole(actor.role) && body.studentId ? body.studentId : actor.id;
    const { subjectId, component, marks } = body;
    const sub = sem.subjects.find((s) => s.id === subjectId);
    if (!sub) return sendError(res, 404, 'Subject not found.');
    const validComp = ['ct1', 'ct2', 'assignments'].includes(component) ? component : null;
    if (!validComp) return sendError(res, 400, 'Invalid component.');
    const val = marks === '' || marks === null ? null : Number(marks);
    if (val !== null && (Number.isNaN(val) || val < 0 || val > 200)) {
      return sendError(res, 400, 'Enter valid numeric marks.');
    }
    sem.studentMarks = sem.studentMarks || {};
    sem.studentMarks[targetUserId] = sem.studentMarks[targetUserId] || {};
    sem.studentMarks[targetUserId][subjectId] = sem.studentMarks[targetUserId][subjectId] || { ct1: null, ct2: null, assignments: null };
    sem.studentMarks[targetUserId][subjectId][validComp] = val;

    const avg = sem.marksAverages?.[subjectId]?.[validComp];
    const evaluation = evaluateMarks(val, avg);
    saveDB(db);
    notifyUpdate('marks');
    return sendJson(res, 200, { marks: val, average: avg, evaluation });
  }

  // ---- Attendance Sessions (Daily Tracker + Automatic Push Alerts < 75%) ----
  const attMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/attendance\/sessions$/);
  if (method === 'POST' && attMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, attMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const body = await readBody(req);
    const { subjectId, date, topic, records } = body;
    const sub = sem.subjects.find((s) => s.id === subjectId);
    if (!sub) return sendError(res, 404, 'Subject not found.');
    if (!date || !records || typeof records !== 'object') {
      return sendError(res, 400, 'Date and student attendance records are required.');
    }

    const students = db.users.filter((u) => u.role !== 'primary_host');

    // Track who was already below 75% before saving
    const beforeOverall = {};
    const beforeSubject = {};
    students.forEach((stu) => {
      const stats = computeAttendanceStats(sem, stu.id);
      beforeOverall[stu.id] = stats.overallPercentage;
      const ss = stats.subjects.find((x) => x.subjectId === sub.id);
      beforeSubject[stu.id] = ss ? ss.percentage : 100;
    });

    sem.attendanceSessions = sem.attendanceSessions || [];
    const session = {
      id: generateId('att'),
      subjectId,
      date: String(date).slice(0, 10),
      topic: String(topic || '').trim() || `Class on ${String(date).slice(0, 10)}`,
      records: {},
      markedBy: actor.id,
      createdAt: new Date().toISOString()
    };

    students.forEach((stu) => {
      session.records[stu.id] = records[stu.id] === 'A' ? 'A' : 'P';
    });

    sem.attendanceSessions.unshift(session);
    const subSessionCount = sem.attendanceSessions.filter((s) => s.subjectId === sub.id).length;
    sub.classesTaken = Math.max(Number(sub.classesTaken) || 0, subSessionCount);

    // Recalculate and send PUSH notifications when any student is below 75% (especially when dropping below or absent!)
    const alertedStudents = [];
    students.forEach((stu) => {
      const stats = computeAttendanceStats(sem, stu.id);
      const subStat = stats.subjects.find((x) => x.subjectId === sub.id);
      const wasAbsent = session.records[stu.id] === 'A';
      const overallPct = stats.overallPercentage;
      const subPct = subStat ? subStat.percentage : 100;

      if (overallPct < 75 && (beforeOverall[stu.id] >= 75 || wasAbsent)) {
        pushNotification(db, {
          recipientId: stu.id,
          type: 'attendance_warning',
          title: 'WARNING!! Attendance Below 75%',
          message: `Your overall attendance in ${sem.title} is now ${overallPct.toFixed(1)}% (${stats.totalAttended}/${stats.totalHeld}) after marking absent in ${sub.name} on ${session.date}.`
        });
        alertedStudents.push({ name: stu.name, rollNo: stu.rollNo, overallPct });
      } else if (subPct < 75 && (beforeSubject[stu.id] >= 75 || wasAbsent)) {
        pushNotification(db, {
          recipientId: stu.id,
          type: 'attendance_warning',
          title: `WARNING!! ${sub.code} Below 75%`,
          message: `Your attendance in ${sub.name} dropped to ${subPct.toFixed(1)}% (${subStat.attended}/${subStat.held}). Attend upcoming lectures to stay safe.`
        });
        alertedStudents.push({ name: stu.name, rollNo: stu.rollNo, subPct, subject: sub.code });
      }
    });

    const absentCount = Object.values(session.records).filter((v) => v === 'A').length;
    addActivity(
      db,
      actor.name,
      `Recorded attendance for ${sub.name} (${session.date}) — ${students.length - absentCount} Present, ${absentCount} Absent`
    );
    saveDB(db);
    notifyUpdate('attendance');
    return sendJson(res, 201, { session, alertedStudents });
  }

  const attSessionItemMatch = pathname.match(/^\/api\/semesters\/([^/]+)\/attendance\/sessions\/([^/]+)$/);
  if (attSessionItemMatch) {
    const actor = requireHost(req, res);
    if (!actor) return;
    const sem = getSemesterByParam(db, attSessionItemMatch[1]);
    if (!sem) return sendError(res, 404, 'Semester not found.');
    const sessionId = attSessionItemMatch[2];
    const idx = (sem.attendanceSessions || []).findIndex((s) => s.id === sessionId);
    if (idx === -1) return sendError(res, 404, 'Attendance session not found.');

    if (method === 'PUT') {
      const body = await readBody(req);
      const session = sem.attendanceSessions[idx];
      const students = db.users.filter((u) => u.role !== 'primary_host');
      if (body.topic !== undefined) session.topic = String(body.topic).trim();
      if (body.date !== undefined) session.date = String(body.date).slice(0, 10);
      if (body.records && typeof body.records === 'object') {
        const sub = sem.subjects.find((s) => s.id === session.subjectId);
        students.forEach((stu) => {
          const prev = session.records[stu.id];
          const next = body.records[stu.id] === 'A' ? 'A' : 'P';
          session.records[stu.id] = next;
          if (prev !== 'A' && next === 'A') {
            const stats = computeAttendanceStats(sem, stu.id);
            if (stats.overallPercentage < 75) {
              pushNotification(db, {
                recipientId: stu.id,
                type: 'attendance_warning',
                title: 'WARNING!! Attendance Below 75%',
                message: `Updated record for ${sub ? sub.name : 'class'} (${session.date}) dropped your overall attendance to ${stats.overallPercentage.toFixed(1)}%.`
              });
            }
          }
        });
      }
      addActivity(db, actor.name, `Updated attendance session (${session.date})`);
      saveDB(db);
      notifyUpdate('attendance');
      return sendJson(res, 200, { session });
    }

    if (method === 'DELETE') {
      const [removed] = sem.attendanceSessions.splice(idx, 1);
      const sub = sem.subjects.find((s) => s.id === removed.subjectId);
      if (sub) {
        const remaining = sem.attendanceSessions.filter((s) => s.subjectId === sub.id).length;
        sub.classesTaken = Math.min(sub.classesTaken, remaining);
      }
      addActivity(db, actor.name, `Deleted attendance session (${removed.date})`);
      saveDB(db);
      notifyUpdate('attendance');
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendError(res, 404, 'API endpoint not found.');
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
      return;
    }
    serveStatic(req, res, urlObj.pathname);
  } catch (err) {
    console.error('[server error]', err);
    if (!res.headersSent) {
      sendError(res, 500, err.message || 'Internal server error');
    }
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`CSE A (Batch 2026-2030) Portal running at http://localhost:${PORT}`);
  console.log(`Data persisted at ${path.join(__dirname, 'data', 'db.json')}`);
});
