"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const express = require("express"), helmet = require("helmet"), rateLimit = require("express-rate-limit");
const { DatabaseSync: Database } = require("node:sqlite");
const nodemailer = require("nodemailer");
try { for (const l of fs.readFileSync(".env", "utf8").split("\n")) { const m = l.match(/^\s*([A-Z_]+)=(.*)$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^"|"$/g, ""); } } catch {}
const E = process.env, PORT = E.PORT || 3000, SITE = (E.SITE_URL || "http://localhost:" + PORT).replace(/\/$/, "");
if (!E.ADMIN_PASSWORD || !E.SESSION_SECRET) console.warn("Set ADMIN_PASSWORD and SESSION_SECRET in .env (admin login is disabled until then).");

// ---------- database ----------
fs.mkdirSync("data", { recursive: true });
const db = new Database("data/amora.db");
db.exec(`CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
CREATE TABLE IF NOT EXISTS menu(id INTEGER PRIMARY KEY,category TEXT,name TEXT,price REAL,description TEXT,sort INTEGER,available INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY,created TEXT DEFAULT CURRENT_TIMESTAMP,first TEXT,last TEXT,phone TEXT,email TEXT,date TEXT,time TEXT,guests TEXT,occasion TEXT,notes TEXT,status TEXT DEFAULT 'pending');`);
const defaults = { name: "Amora Italian Kitchen & Bar", phone: "0430 040 954", email: "info@amoraitalian.com.au",
  street: "Shop 4, 3180 Surfers Paradise Boulevard", suburb: "Surfers Paradise", state: "QLD", postcode: "4217",
  hours: "Monday–Sunday, 3:00 PM–11:00 PM", open: "15:00", close: "23:00", tagline: "Buon Cibo, Bella Vita." };
for (const [k, v] of Object.entries(defaults)) db.prepare("INSERT OR IGNORE INTO settings VALUES(?,?)").run(k, v);
if (!db.prepare("SELECT COUNT(*) n FROM menu").get().n) {
  const ins = db.prepare("INSERT INTO menu(category,name,price,description,sort) VALUES(?,?,?,?,?)");
db.exec("BEGIN");
try {
  JSON.parse(fs.readFileSync("data/menu.json", "utf8"))
    .forEach(i => ins.run(
      i.category,
      i.name,
      i.price,
      i.description,
      i.sort
    ));
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}}
const S = () => Object.fromEntries(db.prepare("SELECT * FROM settings").all().map(r => [r.key, r.value]));

// ---------- helpers ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mailer = E.SMTP_HOST && E.SMTP_USER && E.SMTP_PASS
  ? nodemailer.createTransport({
      host: E.SMTP_HOST,
      port: Number(E.SMTP_PORT) || 465,
      secure: Number(E.SMTP_PORT || 465) === 465,
      auth: {
        user: E.SMTP_USER,
        pass: E.SMTP_PASS
      }
    })
  : null;
  async function mail(to, subject, text) {
  if (!mailer) return console.log(`[mail disabled] to=${to} subject=${subject}\n${text}\n`);
  try { await mailer.sendMail({ from: E.MAIL_FROM || S().email, to, subject, text }); } catch (e) { console.error("mail error", e.message); }
}
const sign = v => crypto.createHmac("sha256", E.SESSION_SECRET || "x").update(v).digest("hex");
const token = () => { const t = Date.now() + 8 * 3600e3; return t + "." + sign("admin" + t); };
const okToken = t => { const [exp, sig] = String(t || "").split("."); return E.SESSION_SECRET && +exp > Date.now() && sig && crypto.timingSafeEqual(Buffer.from(sig.padEnd(64)), Buffer.from(sign("admin" + exp).padEnd(64))); };
const cookie = req => Object.fromEntries((req.headers.cookie || "").split(/;\s*/).map(c => c.split("=")));
const needAdmin = (req, res, next) => okToken(cookie(req).amora_admin) ? next() : res.status(401).json({ error: "Unauthorised" });
const nowBrisbane = () => new Date(new Date().toLocaleString("en-US", { timeZone: "Australia/Brisbane" }));

// ---------- page templates ----------
const NAV = [["/", "Home"], ["/menu", "Menu"], ["/book-a-table", "Book a Table"], ["/location", "Location"], ["/gallery", "Gallery"], ["/reviews", "Reviews"]];
function layout({ title, desc, url, body, home, ld }) {
  const s = S();
  const graph = { "@context": "https://schema.org", "@type": "Restaurant", name: s.name, servesCuisine: "Italian", telephone: s.phone, email: s.email, url: SITE,
    address: { "@type": "PostalAddress", streetAddress: s.street, addressLocality: s.suburb, addressRegion: s.state, postalCode: s.postcode, addressCountry: "AU" },
    openingHoursSpecification: [{ "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], opens: s.open, closes: s.close }], priceRange: "$$", hasMenu: SITE + "/menu" };
  return `<!DOCTYPE html><html lang="en-AU"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="canonical" href="${SITE}${url}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Manrope:wght@400;600&display=swap">
<link rel="stylesheet" href="/style.css"><script type="application/ld+json">${JSON.stringify(ld ? [graph, ld] : graph)}</script></head>
<body class="${home ? "home" : ""}"><header><a class="logo" href="/">AMORA</a><button id="burger" aria-label="Menu" aria-expanded="false">☰</button>
<nav id="nav">${NAV.map(([h, l]) => `<a href="${h}"${h === url ? ' class="on" aria-current="page"' : ""}>${l}</a>`).join("")}<a class="btn" href="/book-a-table">Book a Table</a></nav></header>
<main>${body}</main>
<footer><div><h3>${esc(s.name)}</h3><p><em>${esc(s.tagline)}</em></p></div><div><h3>Visit</h3><p>${esc(s.street)}<br>${esc(s.suburb)} ${esc(s.state)} ${esc(s.postcode)}</p><p>${esc(s.hours)}</p></div>
<div><h3>Contact</h3><p><a href="tel:${esc(s.phone.replace(/\s/g, ""))}">${esc(s.phone)}</a><br><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></p><p><a href="/privacy-policy">Privacy Policy</a></p></div></footer>
<div id="bar"><a href="tel:${esc(s.phone.replace(/\s/g, ""))}">Call</a><a href="/book-a-table">Book a Table</a></div><script src="/app.js" defer></script></body></html>`;
}
const ph = t => `<div class="ph">Photo placeholder<br>${esc(t)} — replace with Amora photography</div>`;
const pages = {
  "/": () => { const s = S(); return { title: `${s.name} | Italian Restaurant Surfers Paradise, Gold Coast`, desc: "Authentic Italian dining in Surfers Paradise. Handmade gnocchi, fresh pasta and Italian wines. Open daily 3pm–11pm.", home: 1,
    body: `<div class="hero"><div class="kick">Benvenuti da Amora</div><h1>Authentic Italian dining in the <em>heart</em> of Surfers Paradise</h1><p>Handmade gnocchi, fresh pasta, premium wines and warm Italian hospitality.</p><div class="row"><a class="btn" href="/book-a-table">Book a Table</a><a class="btn ghost" href="/menu">View Menu</a></div></div>
<section class="split"><div><div class="kick">Our story</div><h2>Where <em>tradition</em> meets the Gold Coast</h2><p>Amora brings the warmth of la cucina italiana to Surfers Paradise, pairing Queensland produce with imported Italian staples. Gnocchi is made by hand, fresh, every day.</p><p><em>${esc(s.tagline)}</em></p></div>${ph("Dining room")}</section>
<section class="band"><h2>Open daily <em>3pm–11pm</em></h2><p>${esc(s.street)}, ${esc(s.suburb)}. Walk-ins welcome, subject to table availability and restaurant approval.</p><div class="row"><a class="btn" href="/book-a-table">Reserve</a><a class="btn ghost" href="/location">Find us</a></div></section>` }; },
  "/menu": () => { const rows = db.prepare("SELECT * FROM menu WHERE available=1 ORDER BY sort").all(), cats = [...new Set(rows.map(r => r.category))];
    return { title: "Menu | Amora Italian Kitchen & Bar, Surfers Paradise", desc: "Starters, handmade gnocchi, fresh pasta, seafood, salads and desserts at Amora Italian Kitchen & Bar. Prices in AUD.",
      body: `<div class="page"><div class="kick">La Cucina</div><h1>Menu</h1><div class="tabs">${cats.map((c, i) => `<button data-c="${esc(c)}"${i ? "" : ' class="on"'}>${esc(c)}</button>`).join("")}</div>
<div class="menu">${rows.map(r => `<div class="item" data-c="${esc(r.category)}"><b>${esc(r.name)}</b><span>$${r.price.toFixed(2)}</span>${r.description ? `<p>${esc(r.description)}</p>` : ""}</div>`).join("")}</div>
<p class="mut">Prices in AUD. Please tell us about any allergies when ordering.</p></div>` }; },
  "/book-a-table": () => { const times = []; for (let m = 900; m <= 1320; m += 30) times.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 ? "30" : "00"}`);
    return { title: "Book a Table | Amora Italian Kitchen & Bar", desc: "Reserve a table at Amora Italian Kitchen & Bar in Surfers Paradise. Open daily 3pm–11pm.",
      body: `<div class="page"><div class="kick">Reservations</div><h1>Book a <em>table</em></h1><p>Send a request and we’ll confirm by email or phone. Walk-ins welcome, subject to availability.</p>
<form id="bk" novalidate><label>First name<input name="first" required maxlength="60"></label><label>Last name<input name="last" required maxlength="60"></label><label>Phone<input name="phone" type="tel" required maxlength="20"></label><label>Email<input name="email" type="email" required maxlength="120"></label>
<label>Date<input name="date" type="date" required></label><label>Time<select name="time">${times.map(t => `<option>${t}</option>`).join("")}</select></label>
<label>Guests<select name="guests">${[...Array(10)].map((_, i) => `<option>${i + 1}</option>`).join("")}<option>11–20 (private dining)</option></select></label><label>Occasion<select name="occasion"><option>Regular dining</option><option>Birthday</option><option>Anniversary</option><option>Date night</option><option>Other</option></select></label>
<label class="w">Special requests<textarea name="notes" rows="3" maxlength="500"></textarea></label><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="btn w" type="submit">Send request</button><div id="out" class="msg w" role="status" hidden></div></form></div>` }; },
  "/location": () => { const s = S(); return { title: "Location & Opening Hours | Amora Italian Kitchen & Bar", desc: `Find Amora at ${s.street}, Surfers Paradise. Open daily 3pm–11pm.`,
    body: `<div class="page split"><div><div class="kick">Find us</div><h1>Location</h1><p>${esc(s.street)}, ${esc(s.suburb)} ${esc(s.state)} ${esc(s.postcode)}</p><p>${esc(s.hours)}<br>Kitchen closes 30 minutes before closing.</p>
<div class="row"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.name + " " + s.street + " " + s.suburb)}">Open in Maps</a><a class="btn ghost" href="tel:${esc(s.phone.replace(/\s/g, ""))}">Call ${esc(s.phone)}</a></div></div>${ph("Exterior")}</div>` }; },
  "/gallery": () => ({ title: "Gallery | Amora Italian Kitchen & Bar", desc: "A look inside Amora: the dining room, handmade gnocchi, the bar and celebrations.",
    body: `<div class="page"><div class="kick">Life at Amora</div><h1>Gallery</h1><div class="grid">${["Dining room", "Our kitchen", "Handmade gnocchi", "The bar", "Signature dishes", "Celebrations"].map(ph).join("")}</div></div>` }),
  "/reviews": () => ({ title: "Guest Reviews | Amora Italian Kitchen & Bar", desc: "See what guests say about dining at Amora Italian Kitchen & Bar in Surfers Paradise.",
    body: `<div class="page"><div class="kick">Guests</div><h1>Reviews</h1><p>Only verified reviews appear on this site. Read what guests say on Google.</p><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Amora Italian Kitchen & Bar Surfers Paradise")}">See Google reviews</a></div>` }),
  "/privacy-policy": () => { const s = S(); return { title: "Privacy Policy | Amora Italian Kitchen & Bar", desc: "How Amora Italian Kitchen & Bar collects and uses booking information.",
    body: `<div class="page"><h1>Privacy Policy</h1><p>Template only: have it reviewed against the Privacy Act 1988 (Cth) before launch.</p><p>When you request a booking we collect your name, phone, email, party details and notes, store them securely, and use them only to manage your booking and contact you about it. We do not sell your information. To access or delete your details, contact ${esc(s.email)}.</p></div>` }; }
};

// ---------- app ----------
const app = express();
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], styleSrc: ["'self'", "https://fonts.googleapis.com"], fontSrc: ["https://fonts.gstatic.com"], scriptSrc: ["'self'"], imgSrc: ["'self'", "data:"], connectSrc: ["'self'"], frameAncestors: ["'none'"] } } }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static("public", { maxAge: "1h", index: false, extensions: [] }));
for (const p of Object.keys(pages)) app.get(p, (req, res) => res.send(layout({ ...pages[p](), url: p })));
app.get("/robots.txt", (q, r) => r.type("text/plain").send(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${SITE}/sitemap.xml\n`));
app.get("/sitemap.xml", (q, r) => r.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.keys(pages).map(p => `<url><loc>${SITE}${p === "/" ? "" : p}</loc></url>`).join("")}</urlset>`));
app.get("/admin", (q, r) => r.set("X-Robots-Tag", "noindex").sendFile(path.join(__dirname, "admin.html")));

app.post("/api/bookings", rateLimit({ windowMs: 3600e3, limit: 8, standardHeaders: true, legacyHeaders: false }), async (req, res) => {
  const b = req.body || {}; if (b.website) return res.json({ ok: true }); // honeypot
  const v = k => String(b[k] ?? "").trim(), s = S(), now = nowBrisbane(), errs = [];
  if (!v("first") || !v("last")) errs.push("Please enter your name.");
  if (!/^[+\d][\d\s()-]{7,18}$/.test(v("phone"))) errs.push("Please enter a valid phone number.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v("email"))) errs.push("Please enter a valid email.");
  const d = new Date(v("date") + "T00:00:00");
  if (isNaN(d) || !/^\d{4}-\d\d-\d\d$/.test(v("date"))) errs.push("Please choose a date.");
  else if (v("date") < now.toLocaleDateString("en-CA") || d - now > 120 * 864e5) errs.push("Please choose a date within the next 120 days.");
  if (!/^\d\d:\d\d$/.test(v("time")) || v("time") < s.open || v("time") > "22:00") errs.push("Please choose a time between 3:00 PM and 10:00 PM.");
  else if (v("date") === now.toLocaleDateString("en-CA") && v("time") <= now.toTimeString().slice(0, 5)) errs.push("That time has passed.");
  if (errs.length) return res.status(400).json({ error: errs.join(" ") });
  const id = db.prepare("INSERT INTO bookings(first,last,phone,email,date,time,guests,occasion,notes) VALUES(?,?,?,?,?,?,?,?,?)").run(v("first").slice(0, 60), v("last").slice(0, 60), v("phone"), v("email").slice(0, 120), v("date"), v("time"), v("guests").slice(0, 30), v("occasion").slice(0, 40), v("notes").slice(0, 500)).lastInsertRowid;
  const sum = `${v("date")} at ${v("time")}, ${v("guests")} guest(s)`;
  mail(s.email, `New booking request #${id}`, `${v("first")} ${v("last")}\n${v("phone")} / ${v("email")}\n${sum}\nOccasion: ${v("occasion")}\nNotes: ${v("notes")}\n\nManage: ${SITE}/admin`);
  mail(v("email"), "We’ve received your booking request", `Hi ${v("first")},\n\nThanks for your request (${sum}). This is not yet a confirmed booking; we’ll be in touch shortly.\n\n${s.name}\n${s.phone}`);
  res.json({ ok: true, id });
});

app.post("/api/admin/login", rateLimit({ windowMs: 15 * 60e3, limit: 10 }), (req, res) => {
  const a = Buffer.from(sign(String(req.body?.password ?? ""))), b = Buffer.from(sign(E.ADMIN_PASSWORD || "\0unset"));
  if (!E.ADMIN_PASSWORD || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: "Incorrect password" });
  res.setHeader("Set-Cookie", `amora_admin=${token()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${SITE.startsWith("https") ? "; Secure" : ""}`); res.json({ ok: true });
});
app.get("/api/admin/data", needAdmin, (q, r) => r.json({ bookings: db.prepare("SELECT * FROM bookings ORDER BY date DESC,time DESC LIMIT 300").all(), menu: db.prepare("SELECT * FROM menu ORDER BY sort").all(), settings: S() }));
app.patch("/api/admin/bookings/:id", needAdmin, async (req, res) => {
  const st = req.body?.status; if (!["pending", "confirmed", "cancelled"].includes(st)) return res.status(400).json({ error: "Bad status" });
  const b = db.prepare("SELECT * FROM bookings WHERE id=?").get(req.params.id); if (!b) return res.status(404).json({ error: "Not found" });
  db.prepare("UPDATE bookings SET status=? WHERE id=?").run(st, b.id);
  if (st !== b.status && st !== "pending") mail(b.email, `Your Amora booking is ${st}`, `Hi ${b.first},\n\nYour booking for ${b.date} at ${b.time} (${b.guests} guest(s)) is ${st}.\n\n${S().name}\n${S().phone}`);
  res.json({ ok: true });
});
app.patch("/api/admin/menu/:id", needAdmin, (req, res) => {
  const p = +req.body?.price, a = req.body?.available ? 1 : 0; if (!(p >= 0 && p < 1000)) return res.status(400).json({ error: "Bad price" });
  db.prepare("UPDATE menu SET price=?,available=? WHERE id=?").run(p, a, req.params.id); res.json({ ok: true });
});
app.put("/api/admin/settings", needAdmin, (req, res) => {
  const up = db.prepare("UPDATE settings SET value=? WHERE key=?");
  for (const k of Object.keys(defaults)) if (typeof req.body?.[k] === "string" && req.body[k].length < 200) up.run(req.body[k].trim(), k);
  res.json({ ok: true });
});
app.use((req, res) => res.status(404).send(layout({ title: "Page not found | Amora Italian Kitchen & Bar", desc: "Page not found.", url: "/404", body: `<div class="page"><h1>Page not <em>found</em></h1><p>That page doesn’t exist.</p><a class="btn" href="/">Back home</a></div>` })));
app.listen(PORT, () => console.log(`Amora running at ${SITE}`));
