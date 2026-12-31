# DoodleBlitz — Draw & Guess (Web + PWA)

Fast-paced multiplayer Draw & Guess party game built with **React + Vite + PWA**, **Supabase Realtime + Postgres**, and a **Node.js WebSocket** local fallback.

## Features
- **3,093+ Random Words** across **14 Categories** + custom comma-separated words (`Use custom words only` toggle).
- **4 Game Modes**: `Classic`, `Blitz Speed (35s)`, `Blind / No Hints`, and `Chill Studio (120s + 3 Hints)`.
- **Smooth HTML5 Drawing Pad**: Bezier-smoothed brush, marker, scanline bucket fill, eraser, 26-color palette + custom color picker, 5 brush sizes, undo/redo, clear, and PNG export.
- **Public & Private Rooms (2–30 Players)**:
  - **Public Rooms (Unlocked)** for open random matchmaking.
  - **Private Rooms (Locked)** with unique/custom room codes and direct `/room/CODE` invite links.
  - **Tap `(You)`** in the Players list to copy the invite link.
  - **2-Player Minimum Check** & animated **"Waiting for friends..."** lobby.
- **Live Sorted Leaderboard & Majority Vote-Kick**: Players sort in real time by score, with a 1st / 2nd / 3rd Prize Podium + all remaining ranks at match end.
- **Network Resilience & Reconnection**: 45s disconnect grace period, persistent score restoration, auto-reconnect countdown banner, and **Accidental Back-Navigation Guard** (`Stay Here` / `Go Back`).
- **Installable PWA**: Offline-ready service worker, responsive mobile & full-screen desktop layout.

---

## Screenshots

### Home & Live Rooms Browser
![DoodleBlitz Home](screenshots/home.png)

### Private Room Settings & 2-Player Guard
![DoodleBlitz Lobby](screenshots/lobby.png)

### Active Match (Board Top, Players Left, Chat Right)
![DoodleBlitz Game](screenshots/game.png)

### Mobile Responsive View (390×844)
![DoodleBlitz Mobile](screenshots/mobile.png)

---

## Setup & Deployment

### 1. Local Development
```bash
npm install
npm run dev
```
- Frontend: `http://localhost:5173`
- Local WebSocket server: `http://localhost:3001`

### 2. Supabase + Vercel (Production)
1. Run [`supabase/schema.sql`](supabase/schema.sql) in your Supabase **SQL Editor**.
2. Set these Environment Variables in **Vercel** (see [`.env.example`](.env.example)):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Deploy with Vite preset (`npm run build` → `dist/`).
