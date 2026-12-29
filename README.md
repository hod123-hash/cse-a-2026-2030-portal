# CSE A · Batch 2026–2030 Class Portal

Full-stack, zero-dependency Node.js class portal for **CSE A (Batch 2026–2030)** with persistent disk storage (`db.json`), role-based Host permissions (WhatsApp admin style), real-time Server-Sent Events (SSE) notifications, and HTML5 History routing.

## Features
- **Overview Page (`/overview`)** with **CSE A · Batch 2026–2030** header, class stats, Semester directory (**Sem 2** default + **New Page** up to **Sem 8**), Announcements preview, Upcoming Events preview, and a dedicated **Quick Links** column.
- **Semester Pages (`/sem/sem-2` … `/sem/sem-8`)** featuring:
  - Announcements Board (pinned + priority + real-time broadcast)
  - Weekly Timetable Schedule (editable Mon–Fri grid for Hosts)
  - Separate Subject columns with editable **`(Credits)`** in brackets, **`+` Classes Taken** counter, and accordion dropdowns for **Previous Year Questions**, **CT1**, **CT2**, **Assignments**, plus **`+ Add Custom Column`**
  - Upcoming Events
  - Marks & Average comparison (`> avg+2` → green `GOOD TO GO!!`, `avg < marks <= avg+2` → amber `You are in an intermittent zone`, `marks = avg` → slight red `You are in the average zone`, `marks < avg` → dark red `IMPROVE !!`)
- **Attendance Maintenance Page (`/attendance`)**:
  - Refreshing `/attendance` keeps you on `/attendance`; back navigation returns to `/overview`.
  - Overall & per-subject attendance with inline editable **Credits**.
  - Threshold badges: `> 90%` shining green **`VERY SAFE!!`**, `75%–90%` neon green **`QUITE SAFE!`**, `< 75%` red **`WARNING!!`** with automatic push notification alerts when below 75%.
  - Daily Present/Absent tracker, Class Roster matrix, and editable Daily History Log.
- **Members & Host Admin (`/members`)**:
  - WhatsApp admin-style **Make Host / Remove Host** permissions (Primary Host is protected).
  - Live student sign-up & removal with automatic SSE sync and cleanup.

## Default Quick-Access Accounts
| Role | Email | Password |
| :--- | :--- | :--- |
| Primary Host (You) | `host@csea.edu` | `host123` |
| Student (Safe demo) | `arjun@csea.edu` | `student123` |
| Student (Warning demo) | `rohan@csea.edu` | `student123` |

## Run Locally
```bash
npm start
# Opens on http://localhost:3000
# Optional: set DATA_DIR=/path/to/persistent/folder
```

## Deploy for a Permanent Public `https://` Link
Because this app includes a Node.js backend, Server-Sent Events, auth cookies, and persistent JSON storage, deploy it on a Node.js host (not static-only GitHub Pages).

### Option A: Render
1. Go to [render.com](https://render.com) → **New +** → **Web Service** (or **Blueprint** using `render.yaml`).
2. Connect this GitHub repository (`cse-a-2026-2030-portal`).
3. Start command: `node server.js`, Health check path: `/api/state`.
4. To persist all edits across redeploys, attach a **Persistent Disk** mounted at `/var/data` and set environment variable `DATA_DIR=/var/data` (on Render's Free tier without a disk, remove the `disk:` block in `render.yaml` and note that data resets on redeploy).

### Option B: Railway
1. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub Repo**.
2. Select this repository (Railway automatically detects `Dockerfile` or Node.js).
3. Add a **Volume** mounted at `/data` and ensure `DATA_DIR=/data` is set.
4. Generate a public domain under **Settings → Networking** to get your permanent `https://` link.
