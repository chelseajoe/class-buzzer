import { db, TEST, now, escapeHTML as E, makeId, store, recall, buzz as vibrate } from "./shared.js";

const $ = (id) => document.getElementById(id);
const app = $("app");
const urlRoom = (new URLSearchParams(location.search).get("room") || "").replace(/\D/g, "");
// In test mode each browser tab is its own phone.
const keep = (v) => { if (TEST) { try { v === null ? sessionStorage.removeItem("bz_player") : sessionStorage.setItem("bz_player", JSON.stringify(v)); } catch (e) {} } else store("bz_player", v); };
const remember = () => { if (TEST) { try { return JSON.parse(sessionStorage.getItem("bz_player")); } catch (e) { return null; } } return recall("bz_player"); };
let saved = remember() || {};
let code = saved.code || "", tid = saved.tid || "", name = saved.name || "", room = null, unsub = null, onlineDisc = null;
let joinCode = urlRoom || "", joinName = "", joinMsg = "", pressedRound = 0, lastKey = "";

db.connect((on) => { $("conn").className = "dot " + (on ? "on" : "off"); $("conn").title = on ? "Connected" : "No connection"; });

function viewJoin() {
  lastKey = "join";
  $("me").textContent = "🔴 Class Buzzer"; $("leaveBtn").classList.add("hidden");
  app.innerHTML = `<section class="card">
    <h1>Join the buzzer</h1>
    <label class="lbl" for="code">Room code</label>
    <input class="field code" id="code" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="0000" value="${E(joinCode)}">
    <label class="lbl" for="tname" style="margin-top:.9rem">Team name</label>
    <input class="field" id="tname" maxlength="18" autocomplete="off" placeholder="e.g. Tigers" value="${E(joinName)}">
    <p class="err" role="status">${E(joinMsg)}</p>
    <button class="btn primary big wide" data-act="join">Join</button>
    ${TEST ? '<p class="hint" style="margin-top:.8rem">Test mode: works in one browser only.</p>' : ""}
  </section>`;
}
function place(n) { return ["🥇 1st", "🥈 2nd", "🥉 3rd"][n - 1] || `#${n}`; }
function myPosition() {
  const list = Object.entries((room && room.buzzes) || {}).filter(([, b]) => b.round === room.round).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
  const i = list.findIndex(([id]) => id === tid); return i < 0 ? 0 : i + 1;
}
function viewBuzz() {
  $("me").textContent = name; $("leaveBtn").classList.remove("hidden");
  const mine = room.buzzes && room.buzzes[tid] && room.buzzes[tid].round === room.round;
  const pos = mine ? myPosition() : 0;
  const open = room.state === "open";
  let status, btn;
  if (mine) { status = `<div class="place">${pos ? place(pos) : "…"}</div><div>You buzzed!</div>`; btn = `<button class="buzz done" disabled>✓</button>`; }
  else if (open) { status = "GO! Tap the button!"; btn = `<button class="buzz" data-act="buzz" aria-label="Buzz">BUZZ!</button>`; }
  else { status = "Wait for your teacher…"; btn = `<button class="buzz" disabled aria-label="Buzzer locked">🔒</button>`; }
  app.innerHTML = `<div class="stage"><div class="status">${typeof status === "string" && !mine ? E(status) : status}</div>${btn}
    <p class="hint">Room ${E(code)} · Team ${E(name)}</p></div>`;
}
function key() {
  if (!room) return "join";
  const mine = room.buzzes && room.buzzes[tid] && room.buzzes[tid].round === room.round;
  return [room.state, room.round, mine ? myPosition() : 0, name].join("|");
}
function render() { if (!room || !tid) return viewJoin(); viewBuzz(); }

function listen() {
  if (unsub) unsub();
  markOnline();
  unsub = db.watch(code, (r) => {
    room = r;
    if (!r || !r.state) return leave("That buzzer room was closed.");
    if (!r.teams || !r.teams[tid]) return leave("Your team was removed. You can join again.");
    name = r.teams[tid].name || name;
    $("hostWait").classList.toggle("hidden", !(r.host && r.host.online === false));
    const k = key(); if (k !== lastKey) { lastKey = k; render(); }
  });
}
async function markOnline() {
  try { await db.set(`${code}/teams/${tid}/online`, true); onlineDisc = await db.onDisconnectSet(`${code}/teams/${tid}/online`, false); } catch (e) {}
}
function leave(msg) {
  if (unsub) { unsub(); unsub = null; }
  if (onlineDisc) { onlineDisc.cancel().catch(() => {}); onlineDisc = null; }
  keep(null); joinCode = code || joinCode; joinName = name; room = null; tid = ""; code = ""; joinMsg = msg || ""; render();
}
async function join() {
  const c = ($("code").value || "").replace(/\D/g, ""), n = ($("tname").value || "").trim();
  joinCode = c; joinName = n;
  if (c.length !== 4) { joinMsg = "Type the 4-number room code."; return viewJoin(); }
  if (!n) { joinMsg = "Type your team name."; return viewJoin(); }
  try {
    const st = await db.get(`${c}/state`);
    if (!st) { joinMsg = `There’s no buzzer room with the code ${c}.`; return viewJoin(); }
    const teams = (await db.get(`${c}/teams`)) || {};
    if (Object.values(teams).some((t) => (t.name || "").trim().toLowerCase() === n.toLowerCase())) { joinMsg = "Another team already has that name. Try a different one."; return viewJoin(); }
    const id = makeId();
    await db.set(`${c}/teams/${id}`, { name: n, joinedAt: now(), online: true });
    code = c; tid = id; name = n; joinMsg = ""; keep({ code, tid, name }); vibrate(60);
    listen();
  } catch (e) { console.error(e); joinMsg = "Couldn’t join. Check the internet and try again."; viewJoin(); }
}
async function press() {
  if (!room || room.state !== "open" || pressedRound === room.round) return;
  pressedRound = room.round; vibrate(150);
  const b = document.querySelector(".buzz"); if (b) { b.disabled = true; b.classList.add("done"); b.textContent = "✓"; }
  try { await db.set(`${code}/buzzes/${tid}`, { at: db.serverTime(), round: room.round, name }); } catch (e) { pressedRound = 0; render(); }
}

app.addEventListener("input", (e) => { if (e.target.id === "code") { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4); joinCode = e.target.value; } if (e.target.id === "tname") joinName = e.target.value; });
app.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.target.id === "code" || e.target.id === "tname")) join(); });
app.addEventListener("pointerdown", (e) => { const b = e.target.closest('[data-act="buzz"]'); if (b && !b.disabled) { e.preventDefault(); press(); } });
app.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (!b || b.disabled) return; if (b.dataset.act === "join") join(); if (b.dataset.act === "buzz") press(); });
$("leaveBtn").onclick = async () => {
  if (!confirm("Leave the buzzer? Your team will be removed.")) return;
  const c = code, id = tid;
  if (onlineDisc) { try { await onlineDisc.cancel(); } catch (e) {} onlineDisc = null; }
  if (unsub) { unsub(); unsub = null; }
  try { await db.remove(`${c}/teams/${id}`); await db.remove(`${c}/buzzes/${id}`); } catch (e) {}
  code = c; leave("You left the buzzer.");
};

if (code && tid) listen(); else render();
