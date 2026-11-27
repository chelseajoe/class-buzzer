import { db, TEST, now, escapeHTML as E, makeRoomCode, store, recall } from "./shared.js";

const app = document.getElementById("app");
let code = null, room = null, unsub = null, hostDisc = null, lastFirst = null, audio = null;
const joinURL = () => new URL(`./?room=${code}${TEST ? "&test" : ""}`, location.href).href;
const brand = `<header class="brand"><span class="sticker" aria-hidden="true">🔴</span><h1>Class Buzzer</h1>${TEST ? '<span class="mode">Test mode – one browser only</span>' : ""}</header>`;

db.connect((on) => { if (on && code) markHost(); });

// ---------- sounds (made in the browser, no files needed) ----------
let snd = recall("bz_sound") || { first: true, rest: true };
function ctx() {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === "suspended") audio.resume(); } catch (e) {}
  return audio;
}
document.addEventListener("pointerdown", ctx, { once: true }); // browsers only allow sound after a tap
function tone(freq, start, len, vol, type = "square") {
  const a = ctx(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + start;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + len + 0.02);
}
// First buzz: the original buzzer beep
function soundFirst() {
  const a = ctx(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = "square"; o.frequency.value = 880; g.gain.value = 0.08;
  o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.25);
}
// Every other buzz: a small, quiet “blip”
function soundRest() { tone(660, 0, 0.12, 0.07, "sine"); }
function buzzList() {
  return Object.entries(room.buzzes || {}).filter(([, b]) => b.round === room.round && b.at).sort((a, b) => a[1].at - b[1].at);
}
function viewStart() {
  const saved = recall("bz_host_room");
  app.innerHTML = `${brand}<section class="panel start">
    <h2>Start a buzzer room</h2>
    <p>Students join on their phones with one team name each. You see who buzzed first.</p>
    <div class="controls"><button class="btn primary big" data-act="create">Create a room</button>
    ${saved ? `<button class="btn" data-act="resume">Continue room ${E(saved)}</button>` : ""}</div></section>`;
}
function viewRoom() {
  const teams = Object.entries(room.teams || {});
  const list = buzzList();
  const open = room.state === "open";
  const t0 = list.length ? list[0][1].at : 0;
  const first = list[0];
  const result = list.length
    ? `<div class="first ${lastFirst !== first[0] ? "pop" : ""}"><div class="lab">🥇 First to buzz</div><div class="who">${E(first[1].name)}</div></div>
       <div class="list">${list.slice(1).map(([, b], i) => `<div class="row"><span class="n">${["🥈 2nd", "🥉 3rd"][i] || "#" + (i + 2)}</span><span class="nm">${E(b.name)}</span><span class="t">+${((b.at - t0) / 1000).toFixed(2)}s</span></div>`).join("")}</div>`
    : `<div class="waiting">${open ? "Buzzers are open… waiting for a buzz! ⏳" : "Buzzers are locked 🔒 Read the question, then open them."}</div>`;
  app.innerHTML = `${brand}<div class="grid">
    <section class="panel">
      <div class="join"><div id="qr" class="qr" aria-label="QR code to join"></div>
        <div><p class="hint" style="margin:0">Room code</p><div class="code">${E(code)}</div></div></div>
      <p class="hint" style="margin:10px 0 2px">Students go to:</p><p class="url">${E(joinURL().replace(/^https?:\/\//, "").replace(/\?.*$/, ""))}</p>
      <p class="hint" style="margin:12px 0 0">${teams.length} team${teams.length === 1 ? "" : "s"} joined</p>
      <div class="teams">${teams.map(([id, t]) => `<span class="tchip ${t.online === false ? "off" : ""}">${E(t.name)}<button data-act="kick" data-id="${id}" aria-label="Remove ${E(t.name)}">✕</button></span>`).join("") || '<span class="hint">No teams yet</span>'}</div>
      <div class="controls" style="margin-top:16px"><button class="btn small" data-act="new">Close room & start a new one</button></div>
    </section>
    <section class="panel main">
      <div class="state ${open ? "open" : "locked"}">Question ${room.round} · ${open ? "🟢 Buzzers OPEN" : "🔒 Buzzers LOCKED"}</div>
      ${result}
      <div class="controls">
        ${open ? `<button class="btn big" data-act="lock">🔒 Lock buzzers</button>` : `<button class="btn go big" data-act="open">🔓 Open buzzers</button>`}
        <button class="btn primary big" data-act="next">🔄 Next question</button>
      </div>
      <p class="hint" style="text-align:center;margin:0">“Next question” clears the buzzes and locks the buzzers.</p>
      <div class="controls sounds">
        <button class="btn small" data-act="snd" data-k="first" aria-pressed="${snd.first}">${snd.first ? "🔊" : "🔇"} First buzz sound: ${snd.first ? "On" : "Off"}</button>
        <button class="btn small" data-act="snd" data-k="rest" aria-pressed="${snd.rest}">${snd.rest ? "🔉" : "🔇"} Other buzzes sound: ${snd.rest ? "On" : "Off"}</button>
      </div>
    </section></div>`;
  lastFirst = first ? first[0] : null;
  const el = document.getElementById("qr");
  if (el && window.QRCode) new window.QRCode(el, { text: joinURL(), width: 160, height: 160 }); else if (el) el.classList.add("hidden");
}
async function markHost() {
  if (!code) return;
  try { hostDisc = await db.onDisconnectSet(`${code}/host`, { online: false }); await db.set(`${code}/host`, { online: true }); } catch (e) {}
}
function openRoom(c) {
  code = c; store("bz_host_room", c); lastFirst = null;
  if (unsub) unsub();
  markHost();
  let heard = null, heardRound = null;
  unsub = db.watch(c, (r) => {
    room = r;
    if (!r || !r.state) { store("bz_host_room", null); code = null; return viewStart(); }
    const list = buzzList();
    if (heard === null || heardRound !== r.round) { heard = new Set(heard === null ? list.map(([id]) => id) : []); heardRound = r.round; }
    list.forEach(([id], i) => {
      if (heard.has(id)) return;
      heard.add(id);
      if (i === 0) { if (snd.first) soundFirst(); } else if (snd.rest) soundRest();
    });
    viewRoom();
  });
}
async function createRoom() {
  let c = "", tries = 0;
  do { c = makeRoomCode(); tries++; } while ((await db.get(`${c}/state`)) && tries < 12);
  await db.set(c, { game: "buzzer", state: "locked", round: 1, createdAt: now() });
  openRoom(c);
}
app.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const act = b.dataset.act;
  try {
    if (act === "create") await createRoom();
    else if (act === "resume") openRoom(recall("bz_host_room"));
    else if (act === "snd") {
      const k = b.dataset.k; snd = { ...snd, [k]: !snd[k] }; store("bz_sound", snd);
      if (snd[k]) (k === "first" ? soundFirst : soundRest)(); // play it so you can hear it
      viewRoom(); return;
    }
    else if (act === "open") await db.update(code, { state: "open" });
    else if (act === "lock") await db.update(code, { state: "locked" });
    else if (act === "next") { await db.remove(`${code}/buzzes`); await db.update(code, { state: "locked", round: (room.round || 1) + 1 }); }
    else if (act === "kick") { await db.remove(`${code}/teams/${b.dataset.id}`); await db.remove(`${code}/buzzes/${b.dataset.id}`); }
    else if (act === "new") {
      if (!confirm("Close this room? All phones will be disconnected.")) return;
      if (unsub) { unsub(); unsub = null; }
      if (hostDisc) { try { await hostDisc.cancel(); } catch (e2) {} }
      await db.remove(code); store("bz_host_room", null); code = null; await createRoom();
    }
  } catch (err) { console.error(err); alert("Couldn’t reach Firebase. Check the internet."); }
});
viewStart();
