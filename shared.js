import { firebaseConfig } from "./config.js";

// Test mode: add ?test to the address (or leave config.js empty) to try the game in one browser, no Firebase needed.
export const TEST = new URLSearchParams(location.search).has("test") || !firebaseConfig.databaseURL ||
  String(firebaseConfig.apiKey || "").includes("PASTE") || String(firebaseConfig.databaseURL).includes("your-project");

export const ANIMALS = [
  { emoji: "🐯", name: "Tigers", color: "#FF8A65" }, { emoji: "🐼", name: "Pandas", color: "#5AB0F0" },
  { emoji: "🦊", name: "Foxes", color: "#FFC93C" }, { emoji: "🐸", name: "Frogs", color: "#3DC4A0" },
  { emoji: "🦄", name: "Unicorns", color: "#B79CF0" }, { emoji: "🐧", name: "Penguins", color: "#FF8FB1" },
  { emoji: "🐨", name: "Koalas", color: "#9CCC65" }, { emoji: "🐵", name: "Monkeys", color: "#4DD0E1" },
];

let offset = 0;
export const now = () => Date.now() + offset;

// ---------- Firebase Realtime Database (same setup as Fool the Table) ----------
let F = null;
async function fb() {
  if (F) return F;
  const v = "10.12.2";
  const app = await import(`https://www.gstatic.com/firebasejs/${v}/firebase-app.js`);
  const db = await import(`https://www.gstatic.com/firebasejs/${v}/firebase-database.js`);
  const d = db.getDatabase(app.initializeApp(firebaseConfig));
  db.onValue(db.ref(d, ".info/serverTimeOffset"), (s) => { offset = s.val() || 0; });
  F = { ...db, d, R: (p) => db.ref(d, "rooms/" + p) };
  return F;
}
const live = {
  async connect(onStatus) { const f = await fb(); f.onValue(f.ref(f.d, ".info/connected"), (s) => onStatus && onStatus(!!s.val())); },
  async get(path) { const f = await fb(); return (await f.get(f.R(path))).val(); },
  async set(path, v) { const f = await fb(); await f.set(f.R(path), v); },
  async update(path, v) { const f = await fb(); await f.update(f.R(path), v); },
  async remove(path) { const f = await fb(); await f.remove(f.R(path)); },
  async claim(path, id) { const f = await fb(); const r = await f.runTransaction(f.R(path), (cur) => (cur ? undefined : id)); return r.committed; },
  async onDisconnectSet(path, v) { const f = await fb(); const od = f.onDisconnect(f.R(path)); await od.set(v); return od; },
  serverTime() { return F ? F.serverTimestamp() : Date.now(); },
  watch(path, cb) { let off = () => {}; let dead = false; fb().then((f) => { if (!dead) off = f.onValue(f.R(path), (s) => cb(s.val())); }); return () => { dead = true; off(); }; },
};

// ---------- Test mode (one browser, localStorage) ----------
const LK = "escape-test-db";
const subs = new Set();
const readAll = () => { try { return JSON.parse(localStorage.getItem(LK)) || {}; } catch (e) { return {}; } };
const writeAll = (o) => { localStorage.setItem(LK, JSON.stringify(o)); subs.forEach((f) => f()); };
window.addEventListener("storage", (e) => { if (e.key === LK) subs.forEach((f) => f()); });
const parts = (p) => p.split("/").filter(Boolean);
function getAt(o, p) { return parts(p).reduce((a, k) => (a == null ? null : a[k] ?? null), o); }
function setAt(o, p, v) {
  const ks = parts(p); let a = o;
  ks.slice(0, -1).forEach((k) => { if (a[k] == null || typeof a[k] !== "object") a[k] = {}; a = a[k]; });
  if (v === null || v === undefined) delete a[ks[ks.length - 1]]; else a[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v));
}
const test = {
  async connect(onStatus) { onStatus && onStatus(true); },
  async get(path) { return getAt(readAll(), path); },
  async set(path, v) { const o = readAll(); setAt(o, path, v); writeAll(o); },
  async update(path, v) { const o = readAll(); Object.entries(v).forEach(([k, val]) => setAt(o, path + "/" + k, val)); writeAll(o); },
  async remove(path) { const o = readAll(); setAt(o, path, null); writeAll(o); },
  async claim(path, id) { const o = readAll(); if (getAt(o, path)) return false; setAt(o, path, id); writeAll(o); return true; },
  async onDisconnectSet() { return { cancel: async () => {} }; },
  serverTime() { return Date.now(); },
  watch(path, cb) { const f = () => cb(getAt(readAll(), path)); subs.add(f); f(); return () => subs.delete(f); },
};
export const db = TEST ? test : live;

// ---------- helpers ----------
export const normalize = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().replace(/^(a|an|the) /, "").replace(/ /g, "");
export const isRight = (input, answers) => answers.map(normalize).includes(normalize(input));
export const escapeHTML = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fmt = (ms) => { if (!ms || ms < 0) ms = 0; const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
export function makeId(len = 10) { const c = "abcdefghijkmnpqrstuvwxyz23456789"; let o = ""; for (let i = 0; i < len; i++) o += c[Math.floor(Math.random() * c.length)]; return o; }
export const makeRoomCode = () => String(Math.floor(1000 + Math.random() * 9000)); // 4 numbers: easy to type on phones
export function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
export function recall(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
export const token = (look, cls = "") => { const a = ANIMALS[(look || 0) % ANIMALS.length]; return `<span class="token ${cls}" style="--c:${a.color}" aria-hidden="true">${a.emoji}</span>`; };
export function finalMs(t, startAt, penaltySec) { return t.escapedAt ? (t.escapedAt - startAt) + (t.hints || 0) * penaltySec * 1000 : null; }
export function rank(teams, startAt, penaltySec) {
  return Object.entries(teams || {}).map(([id, t]) => ({ id, ...t })).sort((a, b) => {
    const fa = finalMs(a, startAt, penaltySec), fb2 = finalMs(b, startAt, penaltySec);
    if (fa != null && fb2 != null) return fa - fb2;
    if (fa != null) return -1; if (fb2 != null) return 1;
    if ((b.lock || 0) !== (a.lock || 0)) return (b.lock || 0) - (a.lock || 0);
    return (a.lastSolveAt || 0) - (b.lastSolveAt || 0);
  });
}
export function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let c = document.getElementById("confetti");
  if (!c) { c = document.createElement("canvas"); c.id = "confetti"; c.setAttribute("aria-hidden", "true"); document.body.appendChild(c); }
  const ctx = c.getContext("2d"), dpr = devicePixelRatio || 1; c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const cols = ANIMALS.map((a) => a.color).concat(["#E63946", "#FFC93C"]);
  const ps = Array.from({ length: 160 }, () => ({ x: Math.random() * c.width, y: -Math.random() * c.height * 0.5, r: (4 + Math.random() * 6) * dpr,
    vy: (2 + Math.random() * 3) * dpr, vx: (Math.random() - 0.5) * 2 * dpr, a: Math.random() * 6.28, va: (Math.random() - 0.5) * 0.2, col: cols[Math.floor(Math.random() * cols.length)] }));
  let f = 0;
  (function tick() {
    ctx.clearRect(0, 0, c.width, c.height);
    ps.forEach((p) => { p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.col; ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); });
    if (++f < 240) requestAnimationFrame(tick); else ctx.clearRect(0, 0, c.width, c.height);
  })();
}
export const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
