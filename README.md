# Amora Italian Kitchen & Bar – website

Node 18+ / Express / SQLite. Server-rendered pages with real URLs, booking API, email, admin dashboard.

1. `npm install`
2. `cp .env.example .env` and set ADMIN_PASSWORD, SESSION_SECRET (random 64 chars), SITE_URL, SMTP_*.
3. `npm start` → http://localhost:3000 (admin at /admin)

Without SMTP_* set, emails are printed to the console. Run behind HTTPS (e.g. Caddy/nginx or a host like Render/Fly) and back up `data/amora.db`.
Replace the labelled photo placeholders in server.js (`ph()`) with `<img>` tags pointing at files in /public/images.
