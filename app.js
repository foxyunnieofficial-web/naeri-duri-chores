import {
  PEOPLE, DAYN, WEEK_ORDER, RULES, PRAISE, DEFAULT_PREFS, D, K, add, diff, mondayOf, fmtDay, other,
  generateWeek, isMine, freqLabel, nudgeText,
  NICK, WHEN, askMessage, askCount, STICKERS, sticker, callName,
  isParent, genMessage, COLORS, ACCS, DEFAULT_LOOK, HOME_Q, homeMessage, weekReport, reportCompare,
  soloOn, choresOn, soloList, mealOn, mealOut, mealPlan, mealPlates, choreExtra, MEAL_DOC, MEAL_CATS, MEAL_SETS, MEAL_DAYS, mealWeek, LEAVE_ALARMS, leaveText, planWeekFor, DEFAULT_WORK, workOf, isWorkday, hm, toMins, REPEAT, todoOn, todoDone, todosToday, todoWeek,
} from "./shared/plan.js";
import { createStore } from "./store.js";
import { RECIPES, PANTRY, parseIng, ingText, recipeOf, shoppingList, plateCost, priceOf, fridgeFind, recommendFromFridge, sameIng } from "./shared/recipes.js";

const cfg = self.APP_CONFIG || {};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---- 상태 ----
let store;
let S = { household: null, tasks: {}, logs: [], weeks: {}, requests: {}, stickers: [], messages: {}, todos: {}, meal: {} };
// 엄마용(mom.html)·아빠용(dad.html) 페이지는 그 사람으로 고정돼요
const PARENT = isParent(self.APP_MODE) ? self.APP_MODE : null;
let me = PARENT || "내리";
if (!PARENT) try { const saved = localStorage.getItem("me"); if (PEOPLE.includes(saved)) me = saved; } catch (e) {}
let planWeek = null; // 0 = 이번 주, 1 = 다음 주
let undo = null, toastTimer = null;

const chores = () => S.household.chores;
const chore = id => chores().find(c => c.id === id) || soloList(S.household.prefs).find(c => c.id === id) || { id, name: id, mins: 10, who: "같이" };
const prefs = () => ({ ...DEFAULT_PREFS, ...(S.household.prefs || {}) });
const now = () => new Date();
const thisMonday = () => mondayOf(now());
const starsOf = p => S.logs.filter(l => l.by === p).length;
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const logName = l => l.title || chore(l.chore_id).name;
// 혼자 모드: 두리가 집에 없는 동안 (prefs.solo.until까지)
const solo = () => soloOn(prefs(), K(now()));
const todayChores = () => choresOn(chores(), prefs(), K(now()));
const myWork = () => workOf(prefs(), me);
const SOLO_DEFAULT = "2027-02-16";
const MAIL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/><path d="M12 17.5c-1.6-1.2-2.6-2-2.6-3a1.3 1.3 0 0 1 2.6-.3 1.3 1.3 0 0 1 2.6.3c0 1-1 1.8-2.6 3z" fill="currentColor" stroke="none"/></svg>`;

// ---- 말랑이 ----
let uid = 0;
const lookOf = who => ({ ...(DEFAULT_LOOK[who] || DEFAULT_LOOK["같이"]), ...((S.household && S.household.prefs && S.household.prefs[who] && S.household.prefs[who].look) || {}) });
const ACC_SVG = {
  none: "",
  ribbon: `<path d="M50 14 l-11 -8 q-3 7 0 13 z M50 14 l11 -8 q3 7 0 13 z" fill="#ff7f9a"/><circle cx="50" cy="14" r="3.4" fill="#ff6688"/>`,
  sprout: `<path d="M50 14 q-2 -9 -10 -11 q8 -2 10 9 q2 -11 12 -9 q-8 2 -12 11" fill="#7cc98f" stroke="#4f9d63" stroke-width="1.5"/>`,
  crown: `<path d="M35 19 l3 -15 l8 9 l4 -11 l4 11 l8 -9 l3 15 z" fill="#ffc93c" stroke="#e0a400" stroke-width="1.5" stroke-linejoin="round"/><circle cx="50" cy="13" r="2" fill="#ff6688"/>`,
  beret: `<ellipse cx="46" cy="17" rx="23" ry="8" fill="#e05a6d"/><circle cx="46" cy="9" r="3" fill="#e05a6d"/>`,
  glasses: `<g fill="none" stroke="#3b3350" stroke-width="2.6"><circle cx="37" cy="55" r="10"/><circle cx="63" cy="55" r="10"/><path d="M47 55 h6"/></g>`,
  flower: `<g transform="translate(70 22)"><circle cx="0" cy="-6" r="5" fill="#ff8fb1"/><circle cx="6" cy="-2" r="5" fill="#ff8fb1"/><circle cx="4" cy="5" r="5" fill="#ff8fb1"/><circle cx="-4" cy="5" r="5" fill="#ff8fb1"/><circle cx="-6" cy="-2" r="5" fill="#ff8fb1"/><circle r="4" fill="#ffd45c"/></g>`,
  headphones: `<path d="M12 60 C12 18 88 18 88 60" fill="none" stroke="#3b3350" stroke-width="5" stroke-linecap="round"/><rect x="4" y="50" width="13" height="22" rx="6" fill="#8b7cf6"/><rect x="83" y="50" width="13" height="22" rx="6" fill="#8b7cf6"/>`,
  star: `<path d="M70 15 l3 6 6.5 1 -4.8 4.5 1.2 6.5 -5.9 -3.1 -5.9 3.1 1.2 -6.5 -4.8 -4.5 6.5 -1z" fill="#ffc93c" stroke="#e0a400" stroke-width="1.2" stroke-linejoin="round"/>`,
};
export function mallang(who, mood = "happy", size = 100, cls = "squish", look = null) {
  const id = "g" + (++uid);
  const lk = look || lookOf(who);
  const col = (COLORS[lk.color] || COLORS.peach).c;
  const eyes = mood === "happy"
    ? `<path d="M31 55 q6 -7 12 0 M57 55 q6 -7 12 0" stroke="#3b3350" stroke-width="3.4" fill="none" stroke-linecap="round"/>`
    : mood === "worried"
    ? `<circle cx="37" cy="56" r="4.4" fill="#3b3350"/><circle cx="63" cy="56" r="4.4" fill="#3b3350"/><path d="M30 45 l11 4 M70 45 l-11 4" stroke="#3b3350" stroke-width="3" stroke-linecap="round"/>`
    : `<circle cx="37" cy="55" r="4.6" fill="#3b3350"/><circle cx="63" cy="55" r="4.6" fill="#3b3350"/><circle cx="38.6" cy="53.4" r="1.5" fill="#fff"/><circle cx="64.6" cy="53.4" r="1.5" fill="#fff"/>`;
  const mouth = mood === "worried" ? `<path d="M44 70 q6 -5 12 0" stroke="#3b3350" stroke-width="3" fill="none" stroke-linecap="round"/>`
    : `<path d="M44 66 q6 7 12 0" stroke="#3b3350" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  return `<svg class="mallang" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${esc(who)}의 말랑이">
    <defs><radialGradient id="${id}" cx="40%" cy="30%" r="75%"><stop offset="0" stop-color="${col[0]}"/><stop offset="1" stop-color="${col[1]}"/></radialGradient></defs>
    <ellipse cx="50" cy="94" rx="32" ry="4" fill="#3b3350" opacity=".12"/>
    <g class="${cls}">
      <path d="M50 14 C78 14 93 36 93 62 C93 84 74 93 50 93 C26 93 7 84 7 62 C7 36 22 14 50 14Z" fill="url(#${id})"/>
      <ellipse cx="36" cy="30" rx="10" ry="6" fill="#fff" opacity=".45" transform="rotate(-20 36 30)"/>
      <ellipse cx="26" cy="66" rx="7" ry="4.4" fill="#ff8fa3" opacity=".55"/><ellipse cx="74" cy="66" rx="7" ry="4.4" fill="#ff8fa3" opacity=".55"/>
      ${eyes}${mouth}${ACC_SVG[lk.acc] || ""}
    </g></svg>`;
}
const STAR = (s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="#ffc93c" stroke="#e0a400" stroke-width="1.2" stroke-linejoin="round"/></svg>`;

// ---- 주간 계획 만들기 ----
async function ensureWeek(monday) {
  const wk = K(monday);
  if (S.weeks[wk]) return;
  const rows = planWeekFor(chores(), prefs(), monday, K(now()));
  S.weeks[wk] = { monday: wk, planned: false };
  rows.forEach(r => { if (!S.tasks[r.id]) S.tasks[r.id] = r; });
  await store.upsertTasks(rows);
  await store.setWeek({ monday: wk, planned: false });
}

// ---- 화면: 오늘 ----
function whoChip(who) { return `<span class="chip c-${esc(who)}">${esc(who)}</span>`; }

function dueTasks() {
  const today = K(now());
  // 혼자 모드에서는 혼자 루틴에 없는 예전 일(밀린 같이 하는 일 등)은 안 보여요
  const solo = soloOn(prefs(), today) ? new Set(soloList(prefs()).map(c => c.id)) : null;
  return Object.values(S.tasks).filter(t => t.status === "todo" && t.day <= today && isMine(t.who, me) && (!solo || solo.has(t.chore_id))).sort((a, b) => a.day.localeCompare(b.day));
}
// 매일 하는 일 중 오늘 아직 안 한 것 (그릇 정리, 환기)
function dailyPending() {
  return todayChores().filter(c => c.freq === "daily" && isMine(c.who, me) && !S.logs.some(l => l.chore_id === c.id && l.date === K(now())));
}

function checkCard(t) {
  const c = chore(t.chore_id);
  const day = D(t.day), today = now();
  const when = diff(today, day) === 0 ? `<span class="st today">오늘</span>` : `<span class="st soon">${fmtDay(day)}에 하기로 한 일</span>`;
  const nudge = nudgeText(c, t.postpone_count || 0);
  return `<div class="card due"><div class="top"><div class="main"><span class="name">${esc(c.name)}</span>
    <span class="meta">${whoChip(t.who)}${when}<span class="mins">약 ${c.mins}분</span>${c.note ? `<span>${esc(c.note)}</span>` : ""}</span>${extraLine(t)}</div></div>
    ${nudge ? `<p class="nudge">${esc(nudge)}</p>` : ""}
    <div class="acts"><button type="button" class="btn" data-done="${esc(t.id)}">${STAR(18)} 했어요</button><button type="button" class="btn ghost" data-later="${esc(t.id)}">내일로 미루기</button></div></div>`;
}
function simpleCard(c, extra, btn, t = null) {
  return `<div class="card"><div class="top"><div class="main"><span class="name">${esc(c.name)}</span>
    <span class="meta">${extra}<span class="mins">약 ${c.mins}분</span></span>${t ? extraLine(t) : ""}</div>${btn}</div></div>`;
}
// 장보기·밀프렙 카드에 다음 주 메뉴
function extraLine(t) {
  const x = choreExtra(t.chore_id, D(t.day), S.meal);
  return x ? `<span class="sub">🍱 ${esc(x)} · <a class="cal" href="#meal">식단 보기</a></span>` : "";
}

// ---- 부탁하기 ----
const STATUS = { open: "기다리는 중", done: "해줬어요 💖", declined: "지금은 어렵대요", canceled: "취소했어요" };
function renderRequests() {
  const all = Object.values(S.requests).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const inbox = all.filter(r => r.to_p === me && r.status === "open");
  $("inboxSec").hidden = !inbox.length;
  $("inboxTitle").textContent = `부탁 받은 일 ${inbox.length}개`;
  $("inbox").innerHTML = inbox.map(r => `<div class="card req"><div class="reqfrom">${mallang(r.from_p, "happy", 40, "")}<span>${esc(callName(r.from_p))}의 부탁</span><span class="sub">${esc(WHEN[r.due] || "")}</span></div>
    <p class="reqmsg">${esc(r.msg)}</p>
    <div class="acts"><button type="button" class="btn" data-reqdone="${esc(r.id)}">${STAR(18)} 해줬어요</button><button type="button" class="btn ghost" data-reqno="${esc(r.id)}">지금은 어려워</button></div></div>`).join("");
  const since = Date.now() - 3 * 864e5;
  const sent = all.filter(r => r.from_p === me && (r.status === "open" || new Date(r.created_at).getTime() > since)).slice(0, 5);
  $("sentSec").hidden = !sent.length;
  $("sent").innerHTML = sent.map(r => `<li><span>${esc(r.title)}</span><span class="st ${r.status === "done" ? "ok" : r.status === "open" ? "soon" : "today"}">${STATUS[r.status] || r.status}</span>
    <span class="when">${esc(WHEN[r.due] || "")}</span>${r.status === "open" ? `<button type="button" class="btn ghost small" data-reqcancel="${esc(r.id)}">취소</button>` : ""}</li>`).join("");
}

let ask = { task: null, when: "today", i: 0 };
function askTitleText() { return ask.task ? ask.task.title : $("askText").value.trim(); }
function renderAsk() {
  const to = other(me);
  $("askHead").textContent = `${NICK[to]}에게 부탁하기`;
  const mine = Object.values(S.tasks).filter(t => t.status === "todo" && t.who === me && t.day <= K(add(thisMonday(), 6))).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 8);
  $("askTasks").innerHTML = mine.map(t => `<button type="button" data-asktask="${esc(t.id)}" aria-pressed="${ask.task && ask.task.task_id === t.id}">${esc(chore(t.chore_id).name)} · ${fmtDay(D(t.day))}</button>`).join("")
    || `<span class="sub">내 할 일이 없으면 아래에 직접 써요.</span>`;
  document.querySelectorAll("#askWhen button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.when === ask.when)));
  const title = askTitleText();
  $("askPreview").textContent = title ? askMessage(me, title, ask.when, ask.i) : "부탁할 일을 고르거나 써 주세요. 여기에 보낼 말이 미리 보여요.";
  $("askSend").disabled = !title;
}
function openAsk() { ask = { task: null, when: "today", i: Math.floor(Math.random() * askCount(me)) }; $("askText").value = ""; renderAsk(); $("askSheet").hidden = false; }
async function sendAsk() {
  const title = askTitleText(); if (!title) return;
  const r = { id: newId("r"), from_p: me, to_p: other(me), title, chore_id: ask.task ? ask.task.chore_id : null, task_id: ask.task ? ask.task.task_id : null,
    due: ask.when, msg: askMessage(me, title, ask.when, ask.i), status: "open", created_at: new Date().toISOString() };
  S.requests[r.id] = r; $("askSheet").hidden = true; render();
  try { await store.addRequest(r); toast(`${NICK[r.to_p]}에게 부탁을 보냈어요 💌`, false); store.notify({ request: r.id }).catch(() => {}); }
  catch (e) { fail(e); }
}
async function answerRequest(id, ok) {
  const r = S.requests[id]; if (!r) return;
  const patch = { status: ok ? "done" : "declined", done_at: new Date().toISOString() };
  Object.assign(r, patch);
  let log = null;
  if (ok) {
    log = { id: newId("l"), chore_id: r.chore_id || "request", title: r.chore_id ? null : r.title, by: me, date: K(now()), at: Date.now(), task_id: r.task_id || null };
    S.logs.push(log);
    const t = r.task_id && S.tasks[r.task_id];
    if (t && t.status === "todo") Object.assign(t, { status: "done", done_by: me, done_at: patch.done_at });
    const n = starsOf(me);
    $("cheerMallang").innerHTML = mallang(me, "happy", 120, "hop");
    $("cheerMsg").textContent = `${callName(r.from_p)}가 엄청 좋아할 거예요!`;
    $("cheerPlus").textContent = `${r.title} 완료 · 별 +1 (모두 ${n}개)`;
    $("cheerUndo").hidden = true; $("cheer").hidden = false;
  } else toast("괜찮아요, 마음은 전해졌을 거예요 💕", false);
  render();
  try {
    await store.updateRequest(id, patch);
    if (log) {
      if (log.task_id && S.tasks[log.task_id]) await store.updateTask(log.task_id, { status: "done", done_by: me, done_at: patch.done_at });
      await store.addLog(log);
    }
    store.notify({ reqReply: id }).catch(() => {});
  } catch (e) { fail(e); }
}
async function cancelRequest(id) {
  const r = S.requests[id]; if (!r) return;
  r.status = "canceled"; render();
  try { await store.updateRequest(id, { status: "canceled" }); } catch (e) { fail(e); }
}

// ---- 칭찬 스티커 ----
let praiseLog = null;
function openPraise(logId) {
  const l = S.logs.find(x => x.id === logId); if (!l) return;
  praiseLog = l;
  $("stSub").textContent = `${l.by}가 한 "${logName(l)}"에 보낼 스티커를 골라요`;
  $("stGrid").innerHTML = STICKERS.map(s => `<button type="button" data-stk="${s.id}"><span>${s.e}</span><span>${esc(s.t)}</span></button>`).join("");
  $("stSheet").hidden = false;
}
async function sendSticker(kind) {
  const l = praiseLog; if (!l) return;
  const row = { id: newId("s"), log_id: l.id, from_p: me, to_p: l.by, kind, created_at: new Date().toISOString() };
  S.stickers.push(row);
  $("stSheet").hidden = true; render();
  toast(`${sticker(kind).e} 칭찬 스티커를 보냈어요!`, false);
  try { await store.addSticker(row); store.notify({ sticker: row.id }).catch(() => {}); } catch (e) { fail(e); }
}
// 받은 스티커는 앱을 열었을 때 한 번 크게 보여줘요
// 본 스티커는 사람별로 기억해요 (한 폰에서 내리/두리를 바꿔 써도 섞이지 않게)
const seenKey = () => "seenStickers:" + me;
const seenList = () => { try { return JSON.parse(localStorage.getItem(seenKey()) || "[]"); } catch (e) { return []; } };
function markSeen(id) { const l = seenList(); if (!l.includes(id)) l.push(id); try { localStorage.setItem(seenKey(), JSON.stringify(l.slice(-300))); } catch (e) {} }
function showNewStickers() {
  if (!$("cheer").hidden) return;
  const seenM = (() => { try { return JSON.parse(localStorage.getItem("seenMsgs:" + me) || "[]"); } catch (e) { return []; } })();
  const freshM = Object.values(S.messages).filter(m => m.to_p === me && !m.del_to && !seenM.includes(m.id)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  if (freshM.length) {
    const m = freshM[freshM.length - 1];
    try { localStorage.setItem("seenMsgs:" + me, JSON.stringify([...seenM, ...freshM.map(x => x.id)].slice(-300))); } catch (e) {}
    $("cheerMallang").innerHTML = mallang(m.from_p, "happy", 110, "hop");
    $("cheerMsg").textContent = m.kind === "home" ? `${callName(m.from_p, me)}의 오늘 소식이에요 🏠` : `${callName(m.from_p, me)}가 ${m.reply_to ? "답장을" : "메시지를"} 보냈어요 💌`;
    $("cheerPlus").textContent = m.msg;
    $("cheerUndo").hidden = true; $("cheer").hidden = false;
    return;
  }
  const seen = seenList();
  const fresh = S.stickers.filter(x => x.to_p === me && !seen.includes(x.id)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  if (!fresh.length) return;
  const last = fresh[fresh.length - 1];
  const l = S.logs.find(x => x.id === last.log_id);
  fresh.forEach(x => markSeen(x.id));
  const st = sticker(last.kind);
  $("cheerMallang").innerHTML = `<div class="bigsticker">${st.e}</div>`;
  $("cheerMsg").textContent = `${callName(last.from_p, me)}가 칭찬 스티커를 보냈어요!`;
  $("cheerPlus").textContent = `${st.t}${l ? ` · ${logName(l)}` : ""}${fresh.length > 1 ? ` (외 ${fresh.length - 1}개)` : ""}`;
  $("cheerUndo").hidden = true; $("cheer").hidden = false;
}

// ---- 말랑이 만지면 뿅뿅 ----
const POPS = ["뿅!", "뿅뿅", "말랑~", "히히", "💕", "✨", "뽀잉"];
document.addEventListener("pointerdown", e => {
  const m = e.target.closest(".mallang"); if (!m) return;
  m.classList.remove("boing"); void m.getBoundingClientRect(); m.classList.add("boing");
  for (let i = 0; i < 2; i++) {
    const p = document.createElement("span");
    p.className = "pop"; p.textContent = pick(POPS);
    p.style.left = e.clientX + "px"; p.style.top = e.clientY + "px";
    p.style.setProperty("--dx", `${Math.round((Math.random() - .5) * 90)}px`);
    document.body.appendChild(p); setTimeout(() => p.remove(), 950);
  }
  try { navigator.vibrate && navigator.vibrate(12); } catch (x) {}
});
document.addEventListener("animationend", e => { if (e.target.classList && e.target.classList.contains("boing")) e.target.classList.remove("boing"); });

// ---- 메시지 (내리·두리·엄마·아빠) ----
const isPar = () => !!PARENT;
const byTime = (a, b) => String(b.created_at).localeCompare(String(a.created_at));
// 받는 사람 버튼: 엄마·아빠는 딸들에게, 내리·두리는 서로와 엄마·아빠에게
const msgTargets = () => isPar() ? [["내리", "내리"], ["두리", "두리"], ["둘 다", "둘 다"]] : [[other(me), callName(other(me))], ["엄마", "엄마"], ["아빠", "아빠"]];
let msg = { to: null, text: "", reply: null };
function rerollMsg() { msg.text = genMessage(me, msg.to, !!msg.reply); }
function openMsg(replyId = null) {
  const r = replyId && S.messages[replyId];
  msg = { to: r ? r.from_p : (isPar() ? "둘 다" : other(me)), text: "", reply: r ? r.id : null };
  $("msgText").value = "";
  rerollMsg(); renderMsgSheet(); $("msgSheet").hidden = false;
}
function renderMsgSheet() {
  const r = msg.reply && S.messages[msg.reply];
  $("msgHead").textContent = r ? `${callName(r.from_p, me)}에게 답장하기` : "메시지 보내기";
  $("msgToLabel").hidden = !!r; $("msgTo").hidden = !!r;
  $("msgTo").innerHTML = msgTargets().map(([v, label]) => `<button type="button" data-to="${esc(v)}" aria-pressed="${msg.to === v}">${esc(label)}</button>`).join("");
  $("msgPreview").textContent = $("msgText").value.trim() || msg.text;
}
async function sendMsg() {
  const custom = $("msgText").value.trim();
  const tos = msg.to === "둘 다" ? PEOPLE : [msg.to];
  const at = new Date().toISOString();
  const rows = tos.map(to => ({ id: newId("m"), from_p: me, to_p: to, msg: custom || msg.text, heart: false, reply_to: msg.reply, created_at: at }));
  rows.forEach(r => { S.messages[r.id] = r; });
  const orig = msg.reply && S.messages[msg.reply];
  const archive = orig && !orig.ack_at ? (orig.ack_at = at) : null;
  $("msgSheet").hidden = true; render();
  toast(`${tos.map(t => callName(t, me)).join("·")}에게 ${msg.reply ? "답장을" : "메시지를"} 보냈어요 💌`, false);
  try {
    for (const r of rows) { await store.addMessage(r); store.notify({ msg: r.id }).catch(() => {}); }
    if (archive) await store.updateMessage(orig.id, { ack_at: archive });
  } catch (e) { fail(e); }
}
function renderMessages() {
  // 아직 확인 안 한 메시지만 메인에, 확인한 건 마이 탭 보관함에
  const received = Object.values(S.messages).filter(m => m.to_p === me && !m.del_to).sort(byTime);
  const inbox = received.filter(m => !m.ack_at);
  $("msgInSec").hidden = !inbox.length;
  $("msgIn").innerHTML = inbox.map(m => {
    const replied = Object.values(S.messages).some(x => x.reply_to === m.id && x.from_p === me);
    if (m.kind === "home") return `<div class="card msg"><div class="reqfrom">${mallang(m.from_p, "happy", 40, "")}<span>${esc(callName(m.from_p, me))}의 오늘 소식</span><span class="sub">${fmtDay(new Date(m.created_at))}</span></div>
    <p class="reqmsg">${esc(m.msg)}</p>
    <div class="btnrow"><button type="button" class="btn small" data-ack="${esc(m.id)}">👌 확인했어</button>
      <button type="button" class="linkbtn" data-delmsg="${esc(m.id)}">삭제</button></div></div>`;
    return `<div class="card msg"><div class="reqfrom">${mallang(m.from_p, "happy", 40, "")}<span>${esc(callName(m.from_p, me))}</span>${m.reply_to ? `<span class="chip">답장</span>` : ""}<span class="sub">${fmtDay(new Date(m.created_at))}</span></div>
    <p class="reqmsg">${esc(m.msg)}</p>
    <div class="btnrow"><button type="button" class="btn small" data-ack="${esc(m.id)}">👌 확인</button>${m.heart ? "" : `<button type="button" class="btn small" data-heart="${esc(m.id)}">💖 하트</button>`}
      <button type="button" class="btn ghost small" data-reply="${esc(m.id)}">${replied ? "또 답장하기" : "답장하기"}</button>
      <button type="button" class="linkbtn" data-delmsg="${esc(m.id)}">삭제</button></div></div>`;
  }).join("");
  const kept = received.filter(m => m.ack_at).slice(0, 30);
  $("archiveCount").textContent = kept.length ? `${kept.length}개` : "";
  $("archive").innerHTML = kept.length ? kept.map(m => `<div class="card msg kept"><div class="reqfrom">${mallang(m.from_p, "happy", 32, "")}<span>${esc(callName(m.from_p, me))}${m.kind === "home" ? "의 오늘 소식" : ""}</span><span class="sub">${fmtDay(new Date(m.created_at))}</span></div>
    <p class="reqmsg">${esc(m.msg)}</p>
    <div class="btnrow"><span class="heart">${m.heart ? "💖 하트 보냄" : "👌 확인함"}</span>${m.kind === "home" ? "" : `<button type="button" class="btn ghost small" data-reply="${esc(m.id)}">답장하기</button>`}
      <button type="button" class="linkbtn" data-delmsg="${esc(m.id)}">삭제</button></div></div>`).join("")
    : `<div class="empty">아직 보관한 메시지가 없어요.</div>`;
  const sent = Object.values(S.messages).filter(m => m.from_p === me).sort(byTime).slice(0, 6);
  $("msgSentSec").hidden = !sent.length && !isPar();
  $("msgSent").innerHTML = sent.length ? sent.map(m => {
    const back = Object.values(S.messages).some(x => x.reply_to === m.id && x.to_p === me);
    return `<li><span class="chip c-${esc(m.to_p)}">${esc(callName(m.to_p, me))}</span><span>${esc(m.msg.length > 28 ? m.msg.slice(0, 28) + "…" : m.msg)}</span>
    <span class="when">${fmtDay(new Date(m.created_at))}</span>${m.heart ? `<span class="heart">💖</span>` : ""}${m.ack_at ? `<span class="heart">👌 확인함</span>` : ""}${back ? `<span class="heart">답장 옴</span>` : ""}<button type="button" class="linkbtn" data-delmsg="${esc(m.id)}" aria-label="보낸 메시지 삭제">삭제</button></li>`;
  }).join("") : `<li>아직 보낸 메시지가 없어요.</li>`;
}
// ---- 오늘 집 소식 ----
let homeAns = {};
function renderHome() {
  const qs = HOME_Q[me] || [];
  const to = other(me);
  const todayK = K(now());
  const last = Object.values(S.messages).filter(m => m.kind === "home" && m.from_p === me && K(new Date(m.created_at)) === todayK).sort(byTime)[0];
  $("homeHead").textContent = me === "두리" ? "오늘 밥 소식 알려주기" : "오늘 귀가 소식 알려주기";
  const ready = qs.every(q => homeAns[q.key]);
  $("homeCard").innerHTML = (last ? `<p class="sub">오늘 보낸 소식: ${esc(last.msg)} ${last.ack_at ? `<b>· ${esc(callName(to, me))}가 확인했어 👌</b>` : "· 아직 확인 전"}</p>` : "")
    + qs.map(q => `<div class="field"><span class="homeq">${esc(q.label)}</span><div class="seg">${q.opts.map(([v, t]) =>
      `<button type="button" data-home="${q.key}:${v}" aria-pressed="${homeAns[q.key] === v}">${esc(t)}</button>`).join("")}</div></div>`).join("")
    + `<div class="btnrow"><button type="button" class="btn" id="homeSend" ${ready ? "" : "disabled"}>${esc(callName(to))}에게 ${last ? "다시 " : ""}알려주기</button></div>`;
}
async function sendHome() {
  const row = { id: newId("m"), from_p: me, to_p: other(me), msg: homeMessage(me, homeAns), heart: false, reply_to: null, kind: "home", created_at: new Date().toISOString() };
  S.messages[row.id] = row; homeAns = {}; render();
  toast(`${callName(row.to_p)}에게 알려줬어요 🏠`, false);
  try { await store.addMessage(row); store.notify({ msg: row.id }).catch(() => {}); } catch (e) { fail(e); }
}
async function ackHome(id) {
  const m = S.messages[id]; if (!m || m.ack_at) return;
  m.ack_at = new Date().toISOString(); render(); toast("확인했다고 알려줬어요 👌 보관함으로 옮겼어요", false);
  try { await store.updateMessage(id, { ack_at: m.ack_at }); store.notify({ ack: id }).catch(() => {}); } catch (e) { fail(e); }
}

// 보낸 메시지를 지우면 받은 사람한테서도 사라지고, 받은 메시지를 지우면 내 화면에서만 사라져요
async function deleteMsg(id) {
  const m = S.messages[id]; if (!m) return;
  const mine = m.from_p === me;
  if (!confirm(mine ? `이 메시지를 지울까? ${callName(m.to_p, me)} 화면에서도 사라져.` : "이 메시지를 내 화면에서 지울까?")) return;
  if (mine) delete S.messages[id]; else m.del_to = true;
  render(); toast("메시지를 지웠어요", false);
  try { if (mine) await store.delMessage(id); else await store.updateMessage(id, { del_to: true }); } catch (e) { fail(e); }
}
async function sendHeart(id) {
  const m = S.messages[id]; if (!m || m.heart) return;
  m.heart = true; m.ack_at = m.ack_at || new Date().toISOString(); render(); toast(`${callName(m.from_p, me)}에게 하트를 보냈어요 💖 보관함으로 옮겼어요`, false);
  try { await store.updateMessage(id, { heart: true, ack_at: m.ack_at }); store.notify({ heart: id }).catch(() => {}); } catch (e) { fail(e); }
}
function renderParentToday() {
  const done = S.logs.filter(l => l.date === K(now()));
  $("heroMallang").innerHTML = mallang(me, "happy", 112);
  $("greet").textContent = done.length ? `${me}, 오늘 딸들이 집안일 ${done.length}개 했어요!` : `${me}, 오늘 딸들 소식을 기다려요`;
}

function renderToday() {
  const par = isPar();
  document.querySelectorAll("#v-today [data-kid]").forEach(e => { e.hidden = par; });
  document.querySelectorAll("#v-today [data-parent]").forEach(e => { e.hidden = !par; });
  renderMessages();
  if (par) {
    $("inboxSec").hidden = true; $("sentSec").hidden = true; $("weekBanner").hidden = true; $("planDot").hidden = true;
    $("today").textContent = `${now().getMonth() + 1}월 ${now().getDate()}일 ${DAYN[now().getDay()]}요일`;
    $("starPills").innerHTML = PEOPLE.map(p => `<button type="button" class="starpill" data-stars="${p}" aria-label="${p} 별 ${starsOf(p)}개, 기록 보기">${STAR()}${p} ${starsOf(p)}개</button>`).join("");
    renderParentToday(); renderFeed();
    return;
  }
  const today = now();
  $("today").textContent = `${today.getMonth() + 1}월 ${today.getDate()}일 ${DAYN[today.getDay()]}요일`;
  const due = dueTasks();
  const dailies = dailyPending();
  const todosLeft = todosToday(Object.values(S.todos), me, K(today)).filter(t => !todoDone(t, K(today)));
  const n = due.length + dailies.length + todosLeft.length;
  const moved = due.some(t => (t.postpone_count || 0) >= 2);
  $("heroMallang").innerHTML = mallang(me, n === 0 ? "happy" : moved ? "worried" : "normal", 112);
  $("greet").textContent = n === 0 ? `${me}야, 오늘 할 일 끝! 푹 쉬어` : `${me}야, 오늘 할 일 ${n}개 남았어`;
  const alone = solo();
  $("starPills").innerHTML = (alone ? [me] : PEOPLE).map(p => `<button type="button" class="starpill" data-stars="${p}" aria-label="${p} 별 ${starsOf(p)}개, 기록 보기">${STAR()}${p} ${starsOf(p)}개</button>`).join("");
  $("askRow").innerHTML = (alone ? "" : `<button type="button" class="btn ask" id="askOpen">${MAIL} ${esc(NICK[other(me)])}에게 부탁하기</button>`) + `<button type="button" class="btn ask" data-compose="1">💌 메시지 보내기</button>`;
  const sb = $("soloBanner");
  sb.hidden = !(alone && me === "두리");
  if (alone && me === "두리") sb.innerHTML = mallang(me, "happy", 44, "") + `<span>${fmtDay(D(prefs().solo.until))}까지 언니 혼자 모드예요. 그동안 두리 집안일은 쉬어요 🌿</span>`;
  renderRequests();
  renderHome();
  $("homeSec").hidden = alone;
  renderDay(todosLeft);
  renderTodos();

  // 일요일(토·일) 다음 주 계획 안내
  const nextWk = K(add(thisMonday(), 7));
  const needPlan = [6, 0].includes(today.getDay()) && !(S.weeks[nextWk] && S.weeks[nextWk].planned);
  $("planCallout").innerHTML = needPlan ? `<div class="callout">${mallang(me, "normal", 52, "")}<div class="txt"><b>다음 주 할 일, 무슨 요일에 할까요?</b><a class="btn small" href="#plan">요일 정하기</a></div></div>` : "";
  $("planDot").hidden = !needPlan;

  // 주말 임박
  const wk = K(thisMonday());
  const left = (7 - today.getDay()) % 7;
  const weekLeft = Object.values(S.tasks).filter(t => t.status === "todo" && t.week <= wk && isMine(t.who, me));
  const wb = $("weekBanner");
  if ([5, 6, 0].includes(today.getDay()) && weekLeft.length) {
    const mins = weekLeft.reduce((s, t) => s + chore(t.chore_id).mins, 0);
    wb.hidden = false;
    wb.innerHTML = mallang(me, "normal", 44, "") + `<span>${left ? `이번 주가 ${left}일 남았어요!` : "오늘이 이번 주 마지막 날이에요!"} 남은 일 ${weekLeft.length}개, 다 해도 ${mins}분이에요.</span>`;
  } else wb.hidden = true;

  $("dueCount").textContent = n ? `${n}개` : "";
  const cards = due.map(checkCard);
  for (const dish of dailies) cards.push(`<div class="card due"><div class="top"><div class="main"><span class="name">${esc(dish.name)}</span>
    <span class="meta">${whoChip(dish.who)}<span class="st today">매일${dish.at ? ` ${esc(dish.at)}` : ""}</span><span class="mins">약 ${dish.mins}분</span>${dish.note ? `<span>${esc(dish.note)}</span>` : ""}</span></div></div>
    <div class="acts"><button type="button" class="btn" data-chore="${esc(dish.id)}">${STAR(18)} 했어요</button><span></span></div></div>`);
  $("due").innerHTML = cards.length ? cards.join("") : `<div class="empty">${mallang(me, "happy", 48, "")}<span>오늘 체크할 일이 없어요. 최고예요!</span></div>`;

  const turns = todayChores().filter(c => c.freq === "turn").map(c => {
    const last = [...S.logs].filter(l => l.chore_id === c.id).sort((a, b) => b.at - a.at)[0];
    const next = PEOPLE.includes(c.who) ? c.who : last ? other(last.by) : "두리";
    return simpleCard(c, `<span class="chip c-번갈아">이번엔 ${next}</span><span>${esc(c.note || "")}</span>`,
      `<button type="button" class="btn ${next === me ? "" : "ghost "}small" data-chore="${esc(c.id)}">했어요</button>`);
  });
  $("any").innerHTML = turns.join("");
  $("any").closest("section").hidden = !turns.length;

  const restT = Object.values(S.tasks).filter(t => t.status === "todo" && t.week === wk && t.day > K(today) && isMine(t.who, me)).sort((a, b) => a.day.localeCompare(b.day));
  $("rest").innerHTML = restT.length ? restT.map(t => simpleCard(chore(t.chore_id), `${whoChip(t.who)}<span class="st ok">${fmtDay(D(t.day))}</span>`,
    `<button type="button" class="btn ghost small" data-done="${esc(t.id)}">미리 했어요</button>`, t)).join("")
    : `<div class="empty">이번 주에 남은 일이 없어요.</div>`;

  renderFeed();
  $("rules").innerHTML = RULES.map(r => `<li>${esc(r)}</li>`).join("");
}
// ---- 오늘 하루 (근무 시간) ----
function renderDay(todosLeft) {
  const w = myWork(), t = now(), k = K(t);
  const cur = t.getHours() * 60 + t.getMinutes();
  const choreMins = dueTasks().reduce((s, x) => s + chore(x.chore_id).mins, 0) + dailyPending().reduce((s, c) => s + c.mins, 0);
  const next = todosLeft.find(x => x.at && toMins(x.at) >= cur);
  const meal = mealOn(S.meal, t);
  let big, sub = "", track = "";
  if (!w) { big = "근무 시간을 넣으면 하루를 같이 계획해 줄게"; sub = `<a class="cal" href="#my">마이에서 근무 시간 넣기</a>`; }
  else if (!isWorkday(w, t)) { big = "오늘은 쉬는 날 🌿"; sub = "오래 걸리는 집안일은 쉬는 날에 하면 평일이 가벼워요"; }
  else {
    const st = toMins(w.start), en = toMins(w.end), lv = w.leave ? toMins(w.leave) : st, hmK = w.home ? toMins(w.home) : en;
    const line = `${w.leave ? w.leave + " 집에서 나가기 · " : ""}${w.start}~${w.end} 근무${w.home ? " · " + w.home + " 집 도착" : ""}`;
    if (cur < lv) { big = `${w.leave ? "집 나가기" : "출근"}까지 ${hm(lv - cur)}`; sub = line; }
    else if (cur < st) { big = `출근까지 ${hm(st - cur)}`; sub = line; }
    else if (cur < en) {
      big = `퇴근까지 ${hm(en - cur)}`; sub = line;
      track = `<div class="worktrack" role="img" aria-label="근무 ${Math.round(((cur - st) / (en - st)) * 100)}% 지남"><span style="width:${Math.round(((cur - st) / (en - st)) * 100)}%"></span></div>`;
    } else if (cur < hmK) { big = `퇴근! 집까지 ${hm(hmK - cur)}`; sub = choreMins ? `집에 가면 집안일 ${choreMins}분만 하면 끝` : "오늘 집안일은 없어. 집 가서 푹 쉬어"; }
    else { big = "오늘도 수고했어"; sub = choreMins ? `집안일 ${choreMins}분만 하면 오늘 끝` : "오늘 집안일은 없어. 푹 쉬어"; }
  }
  $("dayCard").innerHTML = `<div class="dayline"><span class="big">${esc(big)}</span></div>${sub ? `<p class="sub">${sub.startsWith("<a") ? sub : esc(sub)}</p>` : ""}${track}
    <div class="sums"><span>집안일 <b>${choreMins ? choreMins + "분" : "없음"}</b></span><span>남은 할 일 <b>${todosLeft.length}개</b></span>${next ? `<span>다음 <b>${esc(next.at)} ${esc(next.title)}</b></span>` : ""}${meal ? `<span>오늘 메뉴 <b>${esc(meal)}</b></span>` : mealOut(S.meal, t) ? `<span>오늘 저녁 <b>약속</b></span>` : ""}</div>`;
}

// ---- 집에서 나가기 알람 (앱이 열려 있으면 화면에 크게 띄우고 소리·진동) ----
let audioCtx = null;
document.addEventListener("pointerdown", () => { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) {} }, { passive: true });
function beep() {
  try {
    const ctx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(t => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.25, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.3);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.3);
    });
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 600]); } catch (e) {}
}
function checkLeaveAlarm() {
  if (!S.household || isPar()) return;
  const w = myWork(), t = now();
  if (!w || !w.leave || w.alarm === false || !isWorkday(w, t)) return;
  const cur = t.getHours() * 60 + t.getMinutes();
  for (const lead of LEAVE_ALARMS) {
    const fire = toMins(w.leave) - lead, key = `leaveRang:${K(t)}:${lead}`;
    if (cur < fire || cur >= fire + 3) continue;
    try { if (localStorage.getItem(key)) continue; localStorage.setItem(key, "1"); } catch (e) {}
    const m = leaveText(lead, w.leave);
    $("cheerMallang").innerHTML = mallang(me, "worried", 110, "hop");
    $("cheerMsg").textContent = m.title; $("cheerPlus").textContent = m.body;
    $("cheerUndo").hidden = true; $("cheer").hidden = false;
    beep();
  }
}
setInterval(checkLeaveAlarm, 15000);

// ---- 밀프렙 ----
let mealOff = null, mealDay = null; // 0 = 이번 주, 1 = 다음 주 / 고르는 중인 요일 (0 = 이번 주 메뉴 고르기)
const mealMonday = () => add(thisMonday(), (mealOff ?? ([5, 6, 0].includes(now().getDay()) ? 1 : 0)) * 7);
const won = n => n.toLocaleString("ko-KR") + "원";
const curWeek = () => mealWeek(S.meal, mealMonday());
function renderMeal() {
  if (mealOff === null) mealOff = [5, 6, 0].includes(now().getDay()) ? 1 : 0;
  const monday = mealMonday(), w = curWeek(), plan = mealPlan(w), out = w.out || [], menus = w.menus || [];
  document.querySelectorAll("#mealWeekSeg button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.mw === mealOff)));
  $("mealTitle").textContent = `${mealOff ? "다음 주" : "이번 주"} 식단 · ${monday.getMonth() + 1}/${monday.getDate()}~`;
  const plates = mealPlates(w);
  $("mealSub").textContent = `${fmtDay(add(monday, -1))}에 평일 저녁 ${plates}접시 만들어요. 고른 메뉴는 약속 없는 날에 차례로 들어가요.`;
  $("mealOut").innerHTML = MEAL_DAYS.map(d => `<button type="button" data-mout="${d}" aria-pressed="${out.includes(d)}">${DAYN[d]}</button>`).join("");
  $("mealMenus").innerHTML = menus.map((n, i) => `<span class="mchip"><button type="button" class="mname" data-mrec="${esc(n)}">${esc(n)}</button><button type="button" data-mrm="${i}" aria-label="${esc(n)} 빼기">×</button></span>`).join("")
    + `<button type="button" class="btn ghost small" id="mealAdd">+ 메뉴 고르기</button>`;
  $("mealDays").innerHTML = MEAL_DAYS.map(d => { const day = add(monday, d - 1), m = plan[d], isOut = out.includes(d);
    return `<button type="button" class="card mealday" data-mday="${d}"><span class="dl">${DAYN[d]}<small>${day.getMonth() + 1}/${day.getDate()}</small></span><span class="mn${m ? "" : " empty2"}">${isOut ? "🍻 저녁 약속" : esc(m || "메뉴 고르기")}${w[d] && !isOut ? ` <small class="sub">(이 날만 고정)</small>` : ""}</span></button>`; }).join("");
  const names = [...new Set(MEAL_DAYS.map(d => plan[d]).filter(Boolean))];
  const set = MEAL_SETS.find(s => names.length && names.every(n => n === s.a || n === s.b));
  $("mealShop").innerHTML = set ? `장보기 (${fmtDay(add(monday, -3))}): ${esc(set.shop)} · 5접시 기준 주 약 ${won(set.week)}, 한 접시 약 ${won(set.plate)}${plates < 5 ? ` (${plates}접시면 재료를 조금 줄여요)` : ""}` : "";
  $("mealDocLink").href = MEAL_DOC;
  const picked = names.length > 0;
  $("mealConfirm").hidden = !picked || !!w.confirmed;
  $("mealUnconfirm").hidden = !w.confirmed;
  $("mealConfirmState").textContent = w.carted ? "🛒 쿠팡 장바구니에 담았어요" : w.confirmed ? "✅ 확정했어요. 쿠팡 장바구니에 담을게요" : picked ? "메뉴를 다 골랐으면 확정해 주세요" : "";
  $("mealSets").innerHTML = MEAL_SETS.map((s, i) => `<button type="button" class="card mealset" data-mset="${i}" style="text-align:left;font:inherit;color:inherit;cursor:pointer">
    <span class="pair">${esc(s.a)} + ${esc(s.b)}</span><span class="sub">${esc(s.shop)}</span>
    <span class="nums"><span>단백질 <b>약 ${s.protein}g</b>/접시</span><span>주 <b>약 ${won(s.week)}</b></span><span>접시당 <b>약 ${won(s.plate)}</b></span></span></button>`).join("");
}
let mealSaveTimer = null;
function saveMeal() { clearTimeout(mealSaveTimer); mealSaveTimer = setTimeout(() => store.saveMeal(S.meal).catch(fail), 300); }
function setMealWeek(patch, replace = false) {
  const k = K(mealMonday());
  const weeks = { ...(S.meal.weeks || {}) };
  weeks[k] = { ...(replace ? {} : weeks[k] || {}), ...patch };
  for (const d of Object.keys(weeks[k])) if (!weeks[k][d]) delete weeks[k][d];
  S.meal = { ...S.meal, weeks };
  renderMeal(); render(); saveMeal();
}
// d = 요일(1~5): 그 날만 메뉴 고정 / d = 0: 이번 주 만들 메뉴 여러 개 고르기
function openMealDay(d) {
  mealDay = d;
  const w = curWeek(), menus = w.menus || [];
  if (d) { const day = add(mealMonday(), d - 1); $("mealHead").textContent = `${DAYN[d]}요일 ${day.getMonth() + 1}/${day.getDate()} 메뉴`; }
  else $("mealHead").textContent = `${mealOff ? "다음 주" : "이번 주"} 만들 메뉴 고르기`;
  $("mealText").value = d ? w[d] || "" : "";
  $("mealSave").textContent = d ? "이 날만 이걸로" : "추가";
  $("mealNone").textContent = d ? "고정 풀기" : "다 빼기";
  $("mealClose").textContent = d ? "닫기" : "다 골랐어요";
  $("mealOutBtn").hidden = !d;
  if (d) $("mealOutBtn").textContent = (w.out || []).includes(d) ? "저녁 약속 취소" : "이 날 저녁 약속 있어요";
  $("mealRecentLbl").textContent = d ? "이번 주에 고른 메뉴" : "고른 메뉴 (누르면 빠져요)";
  const sel = d ? [w[d]] : menus;
  $("mealRecent").innerHTML = menus.length ? menus.map(n => `<button type="button" data-mpick="${esc(n)}" aria-pressed="${sel.includes(n)}">${esc(n)}</button>`).join("") : `<span class="sub">아직 없어요</span>`;
  $("mealPick").innerHTML = MEAL_CATS.map(([cat, list]) => `<details><summary>${esc(cat)}</summary><div class="pickrow">${list.map(n => `<button type="button" data-mpick="${esc(n)}" aria-pressed="${sel.includes(n)}">${esc(n)}</button>`).join("")}</div></details>`).join("");
  $("mealSheet").hidden = false;
}
function pickMeal(name) {
  if (!mealDay) { // 여러 개 고르기: 누를 때마다 넣었다 뺐다
    const menus = [...(curWeek().menus || [])];
    if (!name) setMealWeek({ menus: [] });
    else setMealWeek({ menus: menus.includes(name) ? menus.filter(n => n !== name) : [...menus, name] });
    const open = [...document.querySelectorAll("#mealPick details[open] summary")].map(x => x.textContent);
    const box = document.querySelector("#mealSheet .box"), st = box.scrollTop;
    openMealDay(0);
    document.querySelectorAll("#mealPick details").forEach(x => { if (open.includes(x.querySelector("summary").textContent)) x.open = true; });
    box.scrollTop = st;
    $("mealText").value = "";
    return;
  }
  $("mealSheet").hidden = true;
  setMealWeek({ [mealDay]: name });
  toast(name ? `${DAYN[mealDay]}요일은 ${name}` : `${DAYN[mealDay]}요일은 고른 메뉴 차례대로`, false);
}
function toggleOut(d) {
  const out = curWeek().out || [];
  setMealWeek({ out: out.includes(d) ? out.filter(x => x !== d) : [...out, d].sort() });
  toast(out.includes(d) ? `${DAYN[d]}요일 약속 취소` : `${DAYN[d]}요일은 저녁 약속 · ${mealPlates(curWeek())}접시만 만들어요`, false);
}
function applySet(i) {
  const s = MEAL_SETS[i], w = curWeek();
  setMealWeek({ menus: [s.a, s.b], ...(w.out ? { out: w.out } : {}) }, true);
  toast(`${s.a}, ${s.b}로 골랐어요`, false);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---- 레시피 ----
const coupang = name => `https://www.coupang.com/np/search?q=${encodeURIComponent(name.replace(/\s*\(.*?\)/g, "").replace(/ 또는 .*/, ""))}`;
function recipeHtml(name, plates = 1) {
  const r = recipeOf(name);
  if (!r) return `<p class="sub">이 메뉴는 아직 레시피가 없어요. 메뉴 문서에 적어 주면 넣을게요.</p>`;
  return `<p class="rlbl">재료 (${plates}접시${plates === 1 ? ", 0.7인분" : ""})</p><ul class="ings">${r.i.map(x => `<li>${esc(ingText(parseIng(x), plates))}</li>`).join("")}</ul>
    <p class="rlbl">집에 있는 것</p><p class="sub">${esc(r.h.map(x => ingText(parseIng(x), plates)).join(", "))}</p>
    <p class="rlbl">만드는 법</p><ol class="steps">${r.s.map(x => `<li>${esc(x)}</li>`).join("")}</ol>
    <p class="sub">🧊 ${esc(r.k)}</p>`;
}
let recipeName = null;
// 레시피 팝업에서 Claude에게 묻기: 레시피를 붙여서 Claude 앱(claude.ai)을 새로 열어요
function askClaude() {
  const r = recipeOf(recipeName), q = $("recipeQ").value.trim();
  const ctx = r ? `재료(1접시·0.7인분): ${r.i.join(", ")}\n집에 있는 것: ${r.h.join(", ")}\n만드는 법:\n${r.s.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n보관: ${r.k}` : "";
  const text = `밀프렙 레시피 질문이에요. 메뉴: ${recipeName}\n${ctx}\n\n질문: ${q || "(여기에 질문을 써 주세요)"}`;
  window.open(`https://claude.ai/new?q=${encodeURIComponent(text)}`, "_blank", "noopener");
}

function openRecipe(name) {
  recipeName = name;
  const w = curWeek(), inWeek = (w.menus || []).includes(name);
  const c = plateCost(name);
  $("recipeHead").innerHTML = `${esc(name)}${c ? ` <small class="cost">1회분 재료비 약 ${won(c)}</small>` : ""}`;
  $("recipeBody").innerHTML = recipeHtml(name);
  $("recipeAdd").textContent = mealDay ? `${DAYN[mealDay]}요일 이걸로` : inWeek ? "이번 주 메뉴에서 빼기" : "이번 주 메뉴에 넣기";
  $("recipeAdd").hidden = false;
  $("recipeQ").value = "";
  $("recipeSheet").hidden = false;
}
function weekCounts(w) {
  const plan = mealPlan(w), counts = {};
  for (const d of MEAL_DAYS) if (plan[d]) counts[plan[d]] = (counts[plan[d]] || 0) + 1;
  return counts;
}
function renderRecipes() {
  if (mealOff === null) mealOff = [5, 6, 0].includes(now().getDay()) ? 1 : 0;
  const monday = mealMonday(), w = curWeek(), counts = weekCounts(w), names = Object.keys(counts);
  $("recTitle").textContent = `${mealOff ? "다음 주" : "이번 주"} 레시피 · ${monday.getMonth() + 1}/${monday.getDate()}~`;
  if (!names.length) { $("recShop").innerHTML = `<p class="sub">아직 고른 메뉴가 없어요. <a class="cal" href="#meal">메뉴 고르러 가기</a></p>`; $("recList").innerHTML = ""; return; }
  const skip = w.skip || [], extra = w.extra || [];
  const all = shoppingList(counts), list = all.filter(x => !skip.includes(x.name)), had = all.filter(x => skip.includes(x.name)), noRecipe = names.filter(n => !recipeOf(n));
  const home = [...new Set(names.flatMap(n => (recipeOf(n) || { h: [] }).h.map(x => parseIng(x).name.replace(/\s*약간$/, "").replace(/\(선택\)$/, ""))))].filter(n => !extra.includes(n));
  const total = Math.round(list.reduce((a, x) => a + priceOf(x), 0) / 100) * 100, plates = Object.values(counts).reduce((a, b) => a + b, 0);
  const shopLink = n => `<a class="cal" href="${coupang(n)}" target="_blank" rel="noopener">쿠팡</a>`;
  $("recShop").innerHTML = `<p class="sub">${names.map(n => `${esc(n)} ${counts[n]}접시`).join(" · ")}</p>
    <p class="sub">재료비 약 ${won(total)} · 한 접시 약 ${won(Math.round(total / plates / 100) * 100)} (쿠팡 어림값, 집에 있는 것 빼고)</p>
    <p class="sub" id="cartState">${w.carted ? `🛒 쿠팡 장바구니에 담았어요 (${(t => `${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`)(new Date(w.carted))})` : w.confirmed ? "✅ 확정했어요 · 쿠팡 장바구니 담기 기다리는 중" : "아직 확정 전이에요"}</p>
    <p class="rlbl">사야 할 것 <small class="sub">냉장고에 있으면 "있어요"를 눌러요</small></p>
    <ul class="shop" id="buyList">${list.map(x => { const have = fridgeFind(S.meal.fridge, x.name); return `<li><span>${esc(ingText(x))}${have.length ? ` <small class="fz">🧊 ${esc(have.map(f => `${f.name} ${f.qty}${f.unit}`).join(", "))}</small>` : ""}</span><span class="acts"><button type="button" class="linkbtn" data-skip="${esc(x.name)}">있어요</button>${shopLink(x.name)}</span></li>`; }).join("")}${extra.map((n, i) => `<li><span>${esc(n)} <small class="sub">(추가)</small></span><span class="acts"><button type="button" class="linkbtn" data-xrm="${i}">빼기</button>${shopLink(n)}</span></li>`).join("")}</ul>
    <div class="row2 addrow"><input type="text" id="extraText" maxlength="40" placeholder="더 살 것 (예: 참기름, 쌀 4kg)" aria-label="더 살 것"><button type="button" class="btn ghost small" id="extraAdd">추가</button></div>
    ${home.length ? `<p class="rlbl">집에 있는지 확인 <small class="sub">없으면 눌러서 사야 할 것에 넣어요</small></p><div class="pickrow">${home.map(n => `<button type="button" data-xadd="${esc(n)}">${esc(n)} 없어요</button>`).join("")}</div>` : ""}
    ${had.length ? `<p class="rlbl">냉장고에 있어서 안 사요</p><div class="pickrow">${had.map(x => `<button type="button" data-unskip="${esc(x.name)}" aria-pressed="true">${esc(x.name)} ↩︎</button>`).join("")}</div>` : ""}
    ${noRecipe.length ? `<p class="sub">레시피 없는 메뉴: ${esc(noRecipe.join(", "))}</p>` : ""}`;
  $("recList").innerHTML = names.map(n => `<details class="card rec" open><summary><b>${esc(n)}</b> <span class="sub">${counts[n]}접시 · 1회분 약 ${won(plateCost(n))}</span></summary>${recipeHtml(n, counts[n])}</details>`).join("");
}

// ---- 냉장고 ----
let fridgeZone = "냉장";
const ZONES = ["냉장", "냉동", "상온"];
// 장 본 재료가 어디 들어갈지 어림짐작 (화면에서 옮길 수 있어요)
const guessZone = n => (/냉동/.test(n) ? "냉동" : /파스타|소스|캔|면$|후리카케|^김$|쌀|불구르|오르조|렌틸|페이스트|시즈닝|고형|땅콩|^건|감자|고구마|양파|마늘|바게트|치아바타|모닝빵|토르티야/.test(n) && !/페스토|크림/.test(n) ? "상온" : "냉장");
const fridge = () => S.meal.fridge || [];
const stepOf = unit => (unit === "g" || unit === "ml" ? 50 : 1);
const rnd = n => Math.round(n * 10) / 10;
function setFridge(list) { S.meal = { ...S.meal, fridge: list.filter(f => f.qty > 0) }; saveMeal(); if ((location.hash || "").startsWith("#fridge")) renderFridge(); }
function addToFridge(items) { // items: [{name, qty, unit, zone?}] 같은 이름·단위면 더해요
  const list = fridge().map(f => ({ ...f }));
  for (const x of items) {
    const hit = list.find(f => f.name === x.name && f.unit === x.unit && f.zone === (x.zone || "냉장"));
    if (hit) hit.qty = rnd(hit.qty + x.qty);
    else list.push({ id: "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: x.name, qty: rnd(x.qty), unit: x.unit, zone: x.zone || "냉장", added: K(now()) });
  }
  setFridge(list);
}
function renderFridge() {
  const all = fridge(), list = all.filter(f => fridgeZone === "전체" || f.zone === fridgeZone);
  document.querySelectorAll("#fridgeSeg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.fz === fridgeZone)));
  $("fridgeCount").textContent = ZONES.map(z => `${z} ${all.filter(f => (f.zone || "냉장") === z).length}개`).join(" · ");
  $("fridgeList").innerHTML = list.length ? list.map(f => `<div class="card frow"><div class="main"><span class="ttl">${esc(f.name)}</span><span class="meta"><span class="chip ${f.zone === "냉동" ? "c-같이" : f.zone === "상온" ? "" : "c-번갈아"}">${f.zone}</span>${f.added ? `<span>${fmtDay(D(f.added))}에 넣음</span>` : ""}</span></div>
    <div class="qty"><button type="button" data-fdec="${f.id}" aria-label="${esc(f.name)} 줄이기">−</button><b>${f.qty}${esc(f.unit)}</b><button type="button" data-finc="${f.id}" aria-label="${esc(f.name)} 늘리기">+</button></div>
    <div class="tacts">${ZONES.filter(z => z !== f.zone).map(z => `<button type="button" class="linkbtn" data-fmove="${f.id}" data-fto="${z}">${z}으로</button>`).join("")}<button type="button" class="linkbtn" data-fdel="${f.id}">다 썼어요</button></div></div>`).join("")
    : `<p class="sub">${{ 전체: "냉장고", 냉장: "냉장실", 냉동: "냉동실", 상온: "상온 칸" }[fridgeZone]}이 비어 있어요. 위에서 재료를 넣어 주세요.</p>`;
  const rec = recommendFromFridge(all);
  $("fridgeRec").innerHTML = rec.length ? rec.map(r => `<button type="button" class="card mealset" data-mrec="${esc(r.name)}" style="text-align:left;font:inherit;color:inherit;cursor:pointer">
    <span class="pair">${esc(r.name)}</span><span class="sub">냉장고 재료 ${r.hits.length}개 사용: ${esc(r.hits.join(", "))} · 재료 ${r.total}개 중</span><span class="nums"><span>1회분 <b>약 ${won(plateCost(r.name))}</b></span></span></button>`).join("")
    : `<p class="sub">냉장고에 재료를 넣으면 그 재료를 많이 쓰는 메뉴를 추천해요.</p>`;
}
// 장 본 것 냉장고에 넣기 (이번 주 "사야 할 것" 그대로)
function stockFromShopping() {
  const w = curWeek(), skip = w.skip || [];
  const items = shoppingList(weekCounts(w)).filter(x => !skip.includes(x.name) && x.qty).map(x => ({ name: x.name, qty: x.qty, unit: x.unit, zone: guessZone(x.name) }));
  if (!items.length) return toast("넣을 재료가 없어요", false);
  addToFridge(items);
  toast(`장 본 재료 ${items.length}가지를 냉장고에 넣었어요`, false);
  renderRecipes();
}
// 밀프렙 끝나고 쓴 양 빼기: 이번 주 레시피에 쓰는 재료 중 냉장고에 있는 것
function openFridgeUse() {
  const w = curWeek(), need = shoppingList(weekCounts(w));
  const rows = fridge().map(f => { const n = need.find(x => sameIng(f.name, x.name)); return n ? { f, use: n.unit === f.unit ? Math.min(f.qty, rnd(n.qty)) : f.qty } : null; }).filter(Boolean);
  $("fridgeUseBody").innerHTML = rows.length ? rows.map(({ f, use }) => `<label class="userow"><span>${esc(f.name)} <small class="sub">(있음 ${f.qty}${esc(f.unit)})</small></span><span><input type="number" inputmode="decimal" min="0" step="any" data-fuse="${f.id}" value="${use}"> ${esc(f.unit)}</span></label>`).join("")
    : `<p class="sub">이번 주 레시피에 쓰는 재료가 냉장고에 없어요. 장 본 뒤 "장 본 것 냉장고에 넣기"를 먼저 눌러 주세요.</p>`;
  $("fridgeUseOk").hidden = !rows.length;
  $("fridgeUseSheet").hidden = false;
}
function applyFridgeUse() {
  const use = Object.fromEntries([...document.querySelectorAll("[data-fuse]")].map(i => [i.dataset.fuse, Math.max(0, +i.value || 0)]));
  const list = fridge().map(f => (use[f.id] ? { ...f, qty: rnd(f.qty - use[f.id]) } : f));
  setFridge(list);
  $("fridgeUseSheet").hidden = true;
  toast("쓴 만큼 냉장고에서 뺐어요", false);
  renderRecipes();
}

// ---- 내 할 일·일정 ----
function todoRow(t, k) {
  const done = todoDone(t, k);
  const late = !t.repeat && t.day < k;
  return `<div class="card todo${done ? " done" : ""}"><button type="button" class="tick" data-tdone="${esc(t.id)}" aria-pressed="${done}" aria-label="${esc(t.title)} ${done ? "안 한 걸로 되돌리기" : "했어요"}">✓</button>
    <div class="main"><span class="ttl">${esc(t.title)}</span><span class="meta">${t.at ? `<span class="time">${esc(t.at)}</span>` : ""}${late ? `<span class="st late">${fmtDay(D(t.day))}부터 미룬 일</span>` : ""}${t.repeat ? `<span class="chip c-같이">${esc(REPEAT[t.repeat])}</span>` : ""}${t.at && t.remind ? `<span>${t.remind >= 60 ? "1시간" : t.remind + "분"} 전 알림</span>` : t.at ? "<span>정각 알림</span>" : ""}</span></div>
    <div class="tacts">${!t.repeat && !done ? `<button type="button" class="linkbtn" data-tlater="${esc(t.id)}">내일로</button>` : ""}<button type="button" class="linkbtn" data-tdel="${esc(t.id)}">삭제</button></div></div>`;
}
function renderTodos() {
  const k = K(now());
  const all = Object.values(S.todos);
  const list = todosToday(all, me, k);
  const left = list.filter(t => !todoDone(t, k)).length;
  $("todoCount").textContent = list.length ? `${list.length - left}/${list.length} 끝` : "";
  // 앞으로 7일 안의 한 번짜리 일정
  const end = K(add(now(), 7));
  const soon = all.filter(t => t.who === me && !t.repeat && t.day > k && t.day <= end && !todoDone(t, t.day))
    .sort((a, b) => a.day.localeCompare(b.day) || (a.at || "99").localeCompare(b.at || "99"));
  $("todos").innerHTML = (list.length ? list.map(t => todoRow(t, k)).join("") : `<div class="empty">오늘 정해 둔 할 일이 없어요. 회의, 약속, 해야 할 일을 적어 두면 시간 맞춰 알려줄게요.</div>`)
    + (soon.length ? `<ul class="feed card" aria-label="다가오는 일정">${soon.map(t => `<li><span class="when" style="margin-left:0">${fmtDay(D(t.day))}${t.at ? " " + esc(t.at) : ""}</span><span>${esc(t.title)}</span><button type="button" class="linkbtn" data-tdel="${esc(t.id)}">삭제</button></li>`).join("")}</ul>` : "");
}
let td = { day: 0, remind: 10, repeat: "" };
function openTodo() {
  td = { day: 0, remind: 10, repeat: "" };
  $("todoTitle").value = ""; $("todoAt").value = ""; $("todoDate").value = "";
  renderTodoSheet(); $("todoSheet").hidden = false; $("todoTitle").focus();
}
function renderTodoSheet() {
  document.querySelectorAll("#todoDay [data-tday]").forEach(b => b.setAttribute("aria-pressed", String(td.day === +b.dataset.tday)));
  $("todoDate").classList.toggle("on", td.day === "date");
  document.querySelectorAll("#todoRemind [data-remind]").forEach(b => b.setAttribute("aria-pressed", String(td.remind === +b.dataset.remind)));
  document.querySelectorAll("#todoRepeat [data-repeat]").forEach(b => b.setAttribute("aria-pressed", String(td.repeat === b.dataset.repeat)));
  $("todoRemindRow").hidden = !$("todoAt").value;
  $("todoSave").disabled = !$("todoTitle").value.trim();
}
async function saveTodo() {
  const title = $("todoTitle").value.trim(); if (!title) return;
  const at = $("todoAt").value || null;
  const day = td.day === "date" ? ($("todoDate").value || K(now())) : K(add(now(), td.day));
  const row = { id: newId("t"), who: me, title, day, at, remind: at ? td.remind : 0, repeat: td.repeat, done_on: [], created_at: new Date().toISOString() };
  S.todos[row.id] = row; $("todoSheet").hidden = true; render();
  toast(at ? `${fmtDay(D(day))} ${at}${row.remind ? ` ${row.remind >= 60 ? "1시간" : row.remind + "분"} 전에` : "에"} 알려줄게요` : "할 일을 적어 뒀어요", false);
  try { await store.putTodo(row); } catch (e) { fail(e); }
}
async function toggleTodo(id) {
  const t = S.todos[id]; if (!t) return;
  const key = t.repeat ? K(now()) : t.day;
  const on = (t.done_on || []).includes(key);
  t.done_on = on ? t.done_on.filter(x => x !== key) : [...(t.done_on || []), key].slice(-120);
  render();
  if (!on) toast(pick(["끝! 잘했어 ✓", "하나 해치웠다 💪", "착착 하는 중 ✨"]), false);
  try { await store.putTodo(t); } catch (e) { fail(e); }
}
async function laterTodo(id) {
  const t = S.todos[id]; if (!t) return;
  t.day = K(add(now(), 1)); render(); toast("내일로 옮겼어요", false);
  try { await store.putTodo(t); } catch (e) { fail(e); }
}
async function deleteTodo(id) {
  const t = S.todos[id]; if (!t) return;
  if (t.repeat && !confirm(`"${t.title}" 반복 일정을 지울까? 앞으로 안 나와.`)) return;
  delete S.todos[id]; render(); toast("지웠어요", false);
  try { await store.delTodo(id); } catch (e) { fail(e); }
}

// 위쪽 별 개수를 누르면 그 사람의 별 기록이 떠요
let starWho = null;
function openStars(p) { starWho = p; renderFeed(); $("starSheet").hidden = false; }
function renderFeed() {
  if (!starWho) return;
  const recent = S.logs.filter(l => l.by === starWho).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 40);
  const stickerCount = S.stickers.filter(x => x.to_p === starWho).length;
  $("starHead").textContent = `${starWho}의 별 ${starsOf(starWho)}개`;
  $("starSub").textContent = `받은 칭찬 스티커 ${stickerCount}개${starWho !== me ? " · 칭찬하기로 스티커를 보내 봐요" : ""}`;
  $("feed").innerHTML = recent.length ? recent.map(l => {
    const got = S.stickers.filter(x => x.log_id === l.id).map(x => sticker(x.kind).e).join("");
    const btn = l.by !== me ? `<button type="button" class="btn ghost small" data-praise="${esc(l.id)}">칭찬하기</button>` : "";
    return `<li>${STAR()}<span>${esc(logName(l))}</span>${got ? `<span class="stk" aria-label="받은 스티커">${got}</span>` : ""}<span class="when">${fmtDay(D(l.date))}</span>${btn}</li>`;
  }).join("") : `<li>아직 모은 별이 없어요. 첫 번째 별을 모아 봐요!</li>`;
}

// ---- 화면: 계획 ----
async function renderPlan() {
  const today = now();
  if (planWeek === null) planWeek = [6, 0].includes(today.getDay()) ? 1 : 0;
  const monday = add(thisMonday(), planWeek * 7);
  const wk = K(monday);
  await ensureWeek(monday);
  document.querySelectorAll("#planWeekSeg button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.w === planWeek)));
  $("planTitle").textContent = `${planWeek ? "다음 주" : "이번 주"} 계획 · ${monday.getMonth() + 1}/${monday.getDate()}~`;

  const tasks = Object.values(S.tasks).filter(t => t.week === wk);
  const days = WEEK_ORDER.map(d => add(monday, (d + 6) % 7));
  // 내 요일별 시간
  const mineT = tasks.filter(t => isMine(t.who, me));
  const per = days.map(d => mineT.filter(t => t.day === K(d)).reduce((s, t) => s + chore(t.chore_id).mins, 0));
  const max = Math.max(30, ...per);
  $("loadTitle").textContent = `${me}의 요일별 시간`;
  const work = myWork();
  $("load").innerHTML = days.map((d, i) => `<div class="col${K(d) === K(today) ? " today" : ""}"><span>${per[i] ? per[i] + "분" : "&nbsp;"}</span>
    <div class="barwrap"><div class="bar" style="height:${Math.max(3, Math.round((per[i] / max) * 52))}px"></div></div><span class="dayname">${DAYN[d.getDay()]}</span>${work ? `<span class="work">${isWorkday(work, d) ? "출근" : "쉬는 날"}</span>` : ""}</div>`).join("");
  $("offRow").hidden = !work;

  const order = t => (isMine(t.who, me) ? 0 : 1);
  const sorted = tasks.sort((a, b) => order(a) - order(b) || a.day.localeCompare(b.day) || a.chore_id.localeCompare(b.chore_id));
  $("planList").innerHTML = sorted.length ? sorted.map(t => {
    const c = chore(t.chore_id);
    const done = t.status === "done";
    const chips = days.map(d => {
      const k = K(d), past = k < K(today);
      return `<button type="button" aria-pressed="${t.day === k}" data-move="${esc(t.id)}" data-day="${k}" ${done || past ? "disabled" : ""}>${DAYN[d.getDay()]}<small>${d.getDate()}</small></button>`;
    }).join("");
    return `<div class="card"><div class="top"><div class="main"><span class="name">${esc(c.name)}</span>
      <span class="meta">${whoChip(t.who)}<span class="mins">약 ${c.mins}분</span>${done ? `<span class="donechip">완료 (${esc(t.done_by || "")})</span>` : ""}</span>${extraLine(t)}</div></div>
      <div class="days" data-who="${esc(t.who)}" role="group" aria-label="${esc(c.name)} 요일">${chips}</div></div>`;
  }).join("") : `<div class="empty">이 주에는 정해진 일이 없어요.</div>`;

  const w = S.weeks[wk];
  $("planStatus").textContent = w && w.planned ? `${w.planned_by || ""} 님이 정했어요. 바꿔도 괜찮아요.` : "";
  $("planConfirm").textContent = w && w.planned ? "다시 정했어요" : "이대로 정했어요";
}

// ---- 화면: 주간 리포트 ----
let repOff = -1; // 0 = 이번 주, -1 = 지난주 …
const REP_MIN = -4;
function reportOf(p, monday) {
  const today = D(K(now()));
  const upTo = repOff === 0 ? today : add(monday, 7);
  const label = repOff === 0 ? "이번 주" : repOff === -1 ? "지난주" : "그 주";
  return weekReport(choresOn(chores(), prefs(), K(monday)), Object.values(S.tasks), S.logs, p, monday, upTo, label);
}
function repList(items, mark) {
  return items.length ? `<ul class="replist">${items.map(i => `<li><span class="mark">${mark}</span><span>${esc(i.name)}</span>${i.count > 1 ? `<span class="cnt">${i.count}번</span>` : ""}</li>`).join("")}</ul>` : `<p class="sub">없어</p>`;
}
function renderReport() {
  const monday = add(thisMonday(), repOff * 7);
  const sun = add(monday, 6);
  $("repTitle").textContent = repOff === 0 ? "이번 주 리포트" : repOff === -1 ? "지난주 리포트" : `${-repOff}주 전 리포트`;
  $("repRange").textContent = `${fmtDay(monday)} ~ ${fmtDay(sun)}${repOff === 0 ? " · 진행 중" : ""}`;
  $("repPrev").disabled = repOff <= REP_MIN; $("repNext").disabled = repOff >= 0;
  const reps = PEOPLE.map(p => reportOf(p, monday));
  const shown = isPar() ? reps : reps.filter(r => r.person === me);
  const upTo = repOff === 0 ? add(D(K(now())), 1) : add(monday, 7);
  const tw = isPar() ? null : todoWeek(Object.values(S.todos), me, monday, upTo);
  $("repMine").innerHTML = shown.map(r => `<section class="repcard">
    <div class="head"><h2>${isPar() ? esc(r.person) + "의 리포트" : "내 리포트"}</h2><span class="count">별 ${r.stars}개</span></div>
    <p class="repline">${esc(r.line)}</p>
    <div class="repcols"><div><h3>한 일 <span class="count">${r.done.reduce((a, i) => a + i.count, 0)}</span></h3>${repList(r.done, "✓")}</div>
    <div><h3>못 한 일 <span class="count">${r.missed.reduce((a, i) => a + i.count, 0)}</span></h3>${repList(r.missed, "○")}</div></div>
    ${tw && (tw.done || tw.missed) ? `<p class="sub">내 할 일·일정: 끝낸 일 <b>${tw.done}개</b>${tw.missed ? ` · 못 끝낸 일 ${tw.missed}개` : " · 다 끝냈어 👑"}</p>` : ""}</section>`).join("");
  document.querySelector(".repcompare").hidden = !isPar() && soloOn(prefs(), K(monday));
  const order = isPar() ? reps : [...reps].sort((a, b) => (a.person === me ? -1 : b.person === me ? 1 : 0));
  const max = Math.max(1, ...reps.map(r => r.stars));
  $("repCompare").innerHTML = order.map(r => `<div class="cmp">
    <div class="cmphead">${mallang(r.person, "happy", 36, "")}<b>${esc(r.person)}</b><span class="big">${r.stars}</span><span class="sub">별</span></div>
    <div class="cmpbar"><span class="c-${esc(r.person)}" style="width:${Math.round((r.stars / max) * 100)}%"></span></div>
    <p>${esc(reportCompare(r))}</p>
    ${r.missed.length ? `<p class="sub">못 한 일: ${esc(r.missed.map(i => i.count > 1 ? `${i.name}(${i.count}번)` : i.name).join(", "))}</p>` : `<p class="sub">못 한 일 없음 👑</p>`}
  </div>`).join("");
}

// ---- 화면: 마이 ----
function renderMy() {
  const p = prefs();
  $("myMallang").innerHTML = mallang(me, "happy", 100);
  if (isPar()) { $("myStars").textContent = `내리·두리를 응원하는 ${me}`; }
  $("myName").textContent = `${me}의 페이지`;
  if (!isPar()) $("myStars").textContent = `지금까지 모은 별 ${starsOf(me)}개 · 받은 칭찬 스티커 ${S.stickers.filter(x => x.to_p === me).length}개`;
  document.querySelectorAll(".who button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.p === me)));
  $("prefAlarm").value = (p[me] && p[me].alarm) || "20:00";
  $("prefCheck").value = (p[me] && p[me].check) || "23:30";
  $("prefReport").value = p.report || "09:00";
  document.querySelectorAll("#v-my [data-kid]").forEach(e => { e.hidden = isPar(); });
  if (!isPar() && !$("defaults").dataset.dirty) renderDefaults();
  if (!isPar() && !$("workDays").dataset.dirty) renderWork();
  if (!isPar() && !$("soloCard").dataset.dirty) renderSolo();
  renderLook();
  refreshPushStatus();
}
// ---- 근무 시간 ----
function renderWork() {
  const w = myWork() || DEFAULT_WORK;
  $("workDays").innerHTML = WEEK_ORDER.map(d => `<button type="button" aria-pressed="${w.days.includes(d)}" data-wday="${d}">${DAYN[d]}</button>`).join("");
  $("workStart").value = w.start; $("workEnd").value = w.end; $("workLeave").value = w.leave || ""; $("workHome").value = w.home || ""; $("workAlarm").checked = w.alarm !== false;
  $("prefBrief").value = (prefs()[me] || {}).brief ?? "07:30";
  $("workOff").hidden = !myWork();
  $("workStatus").textContent = myWork() ? "" : "아직 저장 안 했어요";
}
async function saveWork(off = false) {
  const p = prefs();
  const days = [...document.querySelectorAll("#workDays [aria-pressed=true]")].map(b => +b.dataset.wday);
  const work = off ? null : { days, start: $("workStart").value || "09:00", end: $("workEnd").value || "18:00", leave: $("workLeave").value || "", home: $("workHome").value || "", alarm: $("workAlarm").checked };
  S.household = { ...S.household, prefs: { ...p, [me]: { ...(p[me] || {}), work, brief: $("prefBrief").value } } };
  delete $("workDays").dataset.dirty;
  render();
  $("workStatus").textContent = off ? "근무 시간을 지웠어요" : "저장했어요"; $("workStatus").className = "status good";
  try { await store.saveHousehold(S.household); } catch (e) { fail(e); }
}
// ---- 혼자 모드 ----
function renderSolo() {
  const so = prefs().solo || {};
  const on = solo();
  const routine = soloList(prefs());
  $("soloCard").innerHTML = `<p class="status ${on ? "good" : ""}">${on ? `켜져 있어요 · ${fmtDay(D(so.until))}까지` : "꺼져 있어요"}</p>
    <p class="sub">두리가 집에 없을 때 켜요. 두리 알림은 멈추고, 원래 집안일 대신 아래 내리 루틴으로 계획을 만들어요. 날짜가 지나면 원래대로 돌아가요.</p>
    <div class="field"><label for="soloUntil">언제까지</label><input type="date" id="soloUntil" value="${esc(on ? so.until : SOLO_DEFAULT)}"></div>
    <p class="sub">내리 루틴${on ? " · 요일은 아래 기본 요일에서 바꿔요" : ""}</p>
    <ul class="feed">${routine.map(c => `<li><span>${esc(c.name)}</span><span class="when">${esc(freqLabel(c))} · ${c.mins}분</span></li>`).join("")}</ul>
    <div class="btnrow"><button type="button" class="btn" id="soloSave">${on ? "바꾼 내용 저장" : "혼자 모드 켜기"}</button>${on ? `<button type="button" class="btn ghost small" id="soloOff">혼자 모드 끄기</button>` : ""}</div>
    <p class="sub">켜거나 끄면 오늘부터의 집안일 계획을 새로 만들어요.</p>`;
}
async function applySolo(off) {
  const p = prefs();
  const until = $("soloUntil").value || SOLO_DEFAULT;
  const next = off ? null : { ...(p.solo || {}), until };
  S.household = { ...S.household, prefs: { ...p, solo: next } };
  const todayK = K(now());
  for (const t of Object.values(S.tasks)) if (t.status === "todo" && t.day >= todayK) delete S.tasks[t.id];
  const weeks = [thisMonday(), add(thisMonday(), 7)].filter((m, i) => i === 0 || S.weeks[K(m)]);
  const rows = weeks.flatMap(m => planWeekFor(chores(), S.household.prefs, m, todayK));
  rows.forEach(r => { if (!S.tasks[r.id]) S.tasks[r.id] = r; });
  delete $("soloCard").dataset.dirty; delete $("defaults").dataset.dirty;
  render();
  toast(off ? "혼자 모드를 껐어요. 두리 일이 다시 돌아와요" : `${fmtDay(D(until))}까지 혼자 모드예요. 집안일 계획을 새로 만들었어요`, false);
  try { await store.saveHousehold(S.household); await store.delTodoFrom(todayK); await store.upsertTasks(rows); } catch (e) { fail(e); }
}
function renderLook() {
  const lk = lookOf(me);
  $("lookPreview").innerHTML = mallang(me, "happy", 120);
  $("lookColors").innerHTML = Object.entries(COLORS).map(([k, v]) => `<button type="button" class="swatch" data-color="${k}" aria-pressed="${lk.color === k}" aria-label="${v.name}" title="${v.name}"
    style="background:linear-gradient(135deg, ${v.c[0]}, ${v.c[1]})"></button>`).join("");
  $("lookAccs").innerHTML = Object.entries(ACCS).map(([k, v]) => `<button type="button" data-acc="${k}" aria-pressed="${lk.acc === k}">${v}</button>`).join("");
}
async function setLook(patch) {
  const p = prefs();
  const next = { ...p, [me]: { ...(p[me] || {}), look: { ...lookOf(me), ...patch } } };
  S.household = { ...S.household, prefs: next };
  render();
  try { await store.saveHousehold(S.household); } catch (e) { fail(e); }
}
function dayButtons(name, selected, multi, who) {
  return `<div class="days" role="group" data-who="${esc(who)}" data-group="${name}" data-multi="${multi ? 1 : 0}">${WEEK_ORDER.map(d =>
    `<button type="button" aria-pressed="${selected.includes(d)}" data-pick="${d}">${DAYN[d]}</button>`).join("")}</div>`;
}
// 혼자 모드면 내리 루틴의 요일을, 아니면 원래 집안일의 요일을 고쳐요
const editList = () => (solo() ? soloList(prefs()) : chores());
function renderDefaults() {
  const alone = solo();
  $("defaults").innerHTML = editList().filter(c => !["daily", "turn"].includes(c.freq)).map(c => {
    const whoSel = alone ? "" : c.freq === "alt" ? `<span class="chip c-번갈아">번갈아</span>` :
      `<select data-who="${esc(c.id)}" aria-label="${esc(c.name)} 담당">${["내리", "두리", "같이"].map(w => `<option ${w === c.who ? "selected" : ""}>${w}</option>`).join("")}</select>`;
    const picker = c.freq === "alt"
      ? PEOPLE.map(p => `<div class="field"><span class="chip c-${p}">${p} 차례</span></div>${dayButtons(`${c.id}:${p}`, [c.altDays[p]], false, p)}`).join("")
      : dayButtons(c.id, c.days, true, c.who);
    return `<div class="card" data-chore-card="${esc(c.id)}"><div class="top"><div class="main"><span class="name">${esc(c.name)}</span>
      <span class="meta">${esc(freqLabel(c))}</span></div></div>
      <div class="field">${whoSel}<label>걸리는 시간 <input type="number" min="1" max="180" value="${c.mins}" data-mins="${esc(c.id)}"> 분</label></div>${picker}</div>`;
  }).join("");
}

// ---- 동작 ----
function toast(msg, canUndo) {
  $("toastMsg").textContent = msg; $("undoBtn").hidden = !canUndo; $("toast").hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $("toast").hidden = true; }, 6000);
}
const fail = e => { console.error(e); toast("저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.", false); };

function cheer(c) {
  const n = starsOf(me);
  $("cheerMallang").innerHTML = mallang(me, "happy", 120, "hop");
  $("cheerMsg").textContent = n % 10 === 0 ? `별 ${n}개 달성! ${pick(PRAISE)}` : pick(PRAISE);
  $("cheerPlus").textContent = `${c.name} 완료 · 별 +1 (모두 ${n}개)`;
  $("cheerUndo").hidden = false; $("cheer").hidden = false; $("cheerOk").focus();
}
async function complete(taskId, choreId) {
  const t = taskId ? S.tasks[taskId] : null;
  const c = chore(t ? t.chore_id : choreId);
  const log = { id: "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), chore_id: c.id, by: me, date: K(now()), at: Date.now(), task_id: taskId || null };
  undo = { log, task: t ? { ...t } : null };
  S.logs.push(log);
  if (t) Object.assign(t, { status: "done", done_by: me, done_at: new Date().toISOString() });
  render(); cheer(c);
  try {
    if (t) await store.updateTask(t.id, { status: "done", done_by: me, done_at: t.done_at });
    await store.addLog(log);
    // 상대에게 "○○가 ○○을 했어요!" 알림 (되돌리기 시간을 조금 기다렸다가)
    setTimeout(() => { if (S.logs.some(x => x.id === log.id)) store.notify({ did: log.id }).catch(() => {}); }, 8000);
  } catch (e) { fail(e); }
}
async function postpone(taskId) {
  const t = S.tasks[taskId]; if (!t) return;
  const c = chore(t.chore_id);
  undo = { task: { ...t } };
  const patch = { day: K(add(now(), 1)), postpone_count: (t.postpone_count || 0) + 1 };
  Object.assign(t, patch); render();
  toast(patch.postpone_count >= 2 ? `내일로 옮겼어요. 내일은 ${c.mins}분만 내봐요!` : "내일로 옮겼어요. 내일 다시 알려줄게요", true);
  try { await store.updateTask(t.id, patch); } catch (e) { fail(e); }
}
async function doUndo() {
  if (!undo) return; const u = undo; undo = null;
  $("toast").hidden = true; $("cheer").hidden = true;
  if (u.log) S.logs = S.logs.filter(l => l.id !== u.log.id);
  if (u.task) S.tasks[u.task.id] = u.task;
  render();
  try {
    if (u.log) await store.delLog(u.log.id);
    if (u.task) await store.putTask(u.task);
  } catch (e) { fail(e); }
}
async function moveTask(id, day) {
  const t = S.tasks[id]; if (!t || t.day === day) return;
  t.day = day; renderPlan();
  try { await store.updateTask(id, { day }); } catch (e) { fail(e); }
}
// 출근하는 날에 잡힌 오래 걸리는 일(30분 이상, 장보기처럼 stay인 일은 빼고)을 그 주의 남은 쉬는 날로 옮겨요
async function moveToOffDays() {
  const w = myWork(); if (!w) return;
  const monday = add(thisMonday(), planWeek * 7), wk = K(monday), todayK = K(now());
  const off = [0, 1, 2, 3, 4, 5, 6].map(i => add(monday, i)).filter(d => K(d) >= todayK && !isWorkday(w, d)).map(K);
  if (!off.length) { $("offStatus").textContent = "이 주에는 남은 쉬는 날이 없어요."; return; }
  const mine = Object.values(S.tasks).filter(t => t.week === wk && t.who === me);
  const heavy = mine.filter(t => t.status === "todo" && t.day >= todayK && isWorkday(w, D(t.day)) && chore(t.chore_id).mins >= 30 && !chore(t.chore_id).stay)
    .sort((a, b) => chore(b.chore_id).mins - chore(a.chore_id).mins);
  const load = k => mine.filter(t => t.day === k).reduce((s, t) => s + chore(t.chore_id).mins, 0);
  const moved = [];
  for (const t of heavy) {
    const ok = off.filter(k => !mine.some(x => x.day === k && x.chore_id === t.chore_id));
    if (!ok.length) continue;
    const to = ok.sort((a, b) => load(a) - load(b))[0];
    t.day = to; moved.push(t);
  }
  $("offStatus").textContent = moved.length ? `${moved.length}개를 쉬는 날로 옮겼어요.` : "옮길 일이 없어요. 이미 가벼워요!";
  renderPlan(); render();
  try { for (const t of moved) await store.updateTask(t.id, { day: t.day }); } catch (e) { fail(e); }
}
async function confirmPlan() {
  const wk = K(add(thisMonday(), planWeek * 7));
  S.weeks[wk] = { monday: wk, planned: true, planned_by: me };
  renderPlan(); render();
  toast(planWeek ? "다음 주 계획 완료! 정한 날에 알려줄게요" : "이번 주 계획을 바꿨어요", false);
  try { await store.setWeek(S.weeks[wk]); } catch (e) { fail(e); }
}
async function savePrefs() {
  const p = prefs();
  const next = { ...p, [me]: { ...(p[me] || {}), alarm: $("prefAlarm").value || "20:00", check: $("prefCheck").value || "23:30" }, report: $("prefReport").value || "09:00" };
  S.household = { ...S.household, prefs: next };
  try { await store.saveHousehold(S.household); toast("알림 시간을 저장했어요", false); } catch (e) { fail(e); }
}
async function saveDefaults() {
  const alone = solo();
  const list = editList().map(c => ({ ...c }));
  for (const c of list) {
    const card = document.querySelector(`[data-chore-card="${c.id}"]`);
    if (!card) continue;
    const m = card.querySelector(`[data-mins="${c.id}"]`); if (m) c.mins = Math.max(1, Math.min(180, +m.value || c.mins));
    const w = card.querySelector(`[data-who="${c.id}"]`); if (w) c.who = w.value;
    const picked = g => [...card.querySelectorAll(`[data-group="${g}"] [aria-pressed="true"]`)].map(b => +b.dataset.pick);
    if (c.freq === "alt") { c.altDays = { ...c.altDays }; for (const p of PEOPLE) { const d = picked(`${c.id}:${p}`); if (d.length) c.altDays[p] = d[0]; } }
    else { const d = picked(c.id); if (d.length) c.days = d.sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b)); }
  }
  S.household = alone ? { ...S.household, prefs: { ...prefs(), solo: { ...prefs().solo, chores: list } } } : { ...S.household, chores: list };
  delete $("defaults").dataset.dirty;
  try {
    await store.saveHousehold(S.household);
    // 아직 정하지 않은 다음 주 계획은 새 기본 요일로 다시 만들어요 (끝낸 일은 그대로)
    const nm = add(thisMonday(), 7), wk = K(nm);
    let msg = "기본 요일을 저장했어요.";
    if (S.weeks[wk] && !S.weeks[wk].planned) {
      const rows = planWeekFor(chores(), prefs(), nm);
      for (const t of Object.values(S.tasks)) if (t.week === wk && t.status === "todo") delete S.tasks[t.id];
      await store.delWeekTodo(wk);
      rows.forEach(r => { if (!S.tasks[r.id]) S.tasks[r.id] = r; });
      await store.upsertTasks(rows);
      msg += " 다음 주 계획에도 반영했어요.";
    }
    $("defStatus").textContent = msg; $("defStatus").className = "status good";
    renderDefaults(); render();
  } catch (e) { fail(e); }
}

// ---- 푸시 ----
const b64 = s => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map(ch => ch.charCodeAt(0))); };
// 서비스 워커가 늦게 뜨거나 없으면 기다리다 멈추지 않게
const swReady = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error("sw")), 5000))]);
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let pushState = "checking";
function pushHelpText() {
  if (pushState === "local") return "알림 서버가 아직 연결되지 않았어요.";
  if (pushState === "unsupported") return isIOS && !standalone()
    ? "아이폰은 Safari에서 공유 버튼 → \"홈 화면에 추가\"를 누르고, 홈 화면에 생긴 말랑이 아이콘으로 앱을 연 다음 이 버튼을 다시 눌러 주세요. (iOS 16.4 이상)"
    : "이 브라우저는 알림을 지원하지 않아요. 아이폰은 Safari, 안드로이드는 Chrome으로 열어 주세요.";
  if (pushState === "denied") return isIOS
    ? "알림이 꺼져 있어요. 아이폰 설정 → 알림 → 내리두리 → \"알림 허용\"을 켠 다음 앱을 다시 열어 주세요."
    : "알림이 꺼져 있어요. 주소창 옆 자물쇠(또는 폰 설정 → 앱 → 내리두리 → 알림)에서 알림을 허용한 다음 다시 눌러 주세요.";
  return "";
}
async function refreshPushStatus() {
  const st = $("pushStatus"), on = $("pushOn"), test = $("pushTest");
  const set = (t, cls) => { st.textContent = t; st.className = "status " + (cls || ""); };
  on.hidden = false; test.hidden = true;
  if (store.kind !== "server") { pushState = "local"; return set("알림 서버가 아직 연결되지 않았어요.", "bad"); }
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    pushState = "unsupported"; return set(isIOS && !standalone() ? "홈 화면에 추가한 앱으로 열어야 알림을 받을 수 있어요." : "이 화면에서는 알림을 받을 수 없어요.", "bad");
  }
  if (Notification.permission === "denied") { pushState = "denied"; return set("알림이 꺼져 있어요. 아래 버튼을 눌러 켜는 방법을 봐요.", "bad"); }
  let sub = null;
  try { sub = await (await swReady()).pushManager.getSubscription(); } catch (e) {}
  if (sub && Notification.permission === "granted") {
    pushState = "on"; set(`이 폰으로 ${me} 알림을 받고 있어요.`, "good"); on.hidden = true; test.hidden = false; $("pushHelp").hidden = true;
    const j = sub.toJSON();
    if (localStorage.getItem("subPerson") !== me) { await store.saveSub({ endpoint: j.endpoint, person: me, p256dh: j.keys.p256dh, auth: j.keys.auth }); localStorage.setItem("subPerson", me); }
  } else { pushState = "off"; set("아직 이 폰에서 알림을 받지 않고 있어요. 버튼을 눌러 허용해 주세요."); }
}
async function enablePush() {
  const help = pushHelpText();
  $("pushHelp").textContent = help; $("pushHelp").hidden = !help;
  if (help) return;
  try {
    // 아이폰은 버튼을 누른 바로 그 순간에 물어봐야 해서 권한부터 물어요
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return refreshPushStatus();
    if (!navigator.serviceWorker.controller) await navigator.serviceWorker.register("sw.js");
    const key = await store.publicKey();
    if (!key) { toast("알림 서버가 아직 준비 중이에요. 잠시 뒤 다시 눌러 주세요.", false); return; }
    const reg = await swReady();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    const j = sub.toJSON();
    await store.saveSub({ endpoint: j.endpoint, person: me, p256dh: j.keys.p256dh, auth: j.keys.auth });
    localStorage.setItem("subPerson", me);
    toast("알림을 켰어요!", false);
  } catch (e) { fail(e); }
  refreshPushStatus();
}
async function testPush() {
  try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); await store.notify({ test: sub.endpoint }); toast("테스트 알림을 보냈어요", false); }
  catch (e) { fail(e); }
}

// ---- 화면 전환 ----
function route() {
  let v = (location.hash || "#today").slice(1);
  if (v === "recipes-next" || v === "recipes-this") { mealOff = v === "recipes-next" ? 1 : 0; v = "recipes"; } // 장바구니 자동 담기에서 주를 정해서 열어요
  let view = ["today", "plan", "meal", "recipes", "fridge", "report", "my"].includes(v) ? v : "today";
  if ((view === "plan" || view === "meal" || view === "recipes" || view === "fridge") && isPar()) view = "today";
  document.querySelector('.tabs [data-tab="plan"]').hidden = isPar();
  document.querySelector('.tabs [data-tab="meal"]').hidden = isPar();
  document.querySelector(".tabs").style.gridTemplateColumns = isPar() ? "repeat(3, 1fr)" : "";
  for (const name of ["today", "plan", "meal", "recipes", "fridge", "report", "my"]) $("v-" + name).hidden = name !== view;
  const tab = view === "recipes" || view === "fridge" ? "meal" : view;
  document.querySelectorAll(".tabs a").forEach(a => { if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  render();
  window.scrollTo(0, 0);
}
function render() {
  if (!S.household) return;
  document.documentElement.dataset.me = me;
  renderToday();
  const v = (location.hash || "#today").slice(1);
  if (v === "plan") renderPlan();
  if (v === "report") renderReport();
  if (v === "meal" && $("mealSheet").hidden) renderMeal();
  if (v === "recipes" || v === "recipes-next" || v === "recipes-this") renderRecipes();
  if (v === "fridge") renderFridge();
  if (v === "my") renderMy();
}

document.addEventListener("click", e => {
  const el = e.target.closest("button"); if (!el) return;
  if (el.id === "askOpen") return openAsk();
  if (el.id === "todoOpen") return openTodo();
  if (el.dataset.mw !== undefined) { mealOff = +el.dataset.mw; return renderMeal(); }
  if (el.dataset.mday) return openMealDay(+el.dataset.mday);
  if (el.dataset.mpick !== undefined) return openRecipe(el.dataset.mpick);
  if (el.dataset.mrec !== undefined) return openRecipe(el.dataset.mrec);
  if (el.id === "recipeAdd") { $("recipeSheet").hidden = true; if ($("mealSheet").hidden) { const m = curWeek().menus || [], has = m.includes(recipeName); setMealWeek({ menus: has ? m.filter(n => n !== recipeName) : [...m, recipeName] }); if ((location.hash || "").startsWith("#fridge")) renderFridge(); return toast(has ? `${recipeName} 뺐어요` : `${mealOff ? "다음 주" : "이번 주"} 메뉴에 ${recipeName} 넣었어요`, false); } return pickMeal(recipeName); }
  if (el.id === "recipeClose") { $("recipeSheet").hidden = true; return; }
  if (el.id === "mealSave") return pickMeal($("mealText").value.trim());
  if (el.id === "mealNone") return pickMeal("");
  if (el.id === "mealClose") { $("mealSheet").hidden = true; return; }
  if (el.dataset.mset !== undefined) return applySet(+el.dataset.mset);
  if (el.id === "mealClear") { if (confirm("이 주 식단을 다 비울까?")) setMealWeek({}, true); return; }
  if (el.id === "mealAdd") return openMealDay(0);
  if (el.id === "mealConfirm") { setMealWeek({ confirmed: new Date().toISOString() }); return toast("이번 주 메뉴 확정! 쿠팡 장바구니에 담을게요", false); }
  if (el.id === "mealUnconfirm") { setMealWeek({ confirmed: "", carted: "" }); return toast("확정을 풀었어요", false); }
  if (el.dataset.skip !== undefined) { const k = curWeek().skip || []; setMealWeek({ skip: [...k, el.dataset.skip] }); return renderRecipes(); }
  if (el.dataset.unskip !== undefined) { setMealWeek({ skip: (curWeek().skip || []).filter(n => n !== el.dataset.unskip) }); return renderRecipes(); }
  if (el.dataset.xadd !== undefined) { setMealWeek({ extra: [...(curWeek().extra || []), el.dataset.xadd] }); return renderRecipes(); }
  if (el.dataset.xrm !== undefined) { const x = [...(curWeek().extra || [])]; x.splice(+el.dataset.xrm, 1); setMealWeek({ extra: x }); return renderRecipes(); }
  if (el.id === "extraAdd") { const v = $("extraText").value.trim(); if (!v) return; setMealWeek({ extra: [...(curWeek().extra || []), v] }); return renderRecipes(); }
  if (el.id === "recipeAsk") return askClaude();
  if (el.dataset.fz) { fridgeZone = el.dataset.fz; return renderFridge(); }
  if (el.id === "fridgeAdd") { const name = $("fName").value.trim(), qty = +$("fQty").value || 1; if (!name) return $("fName").focus(); addToFridge([{ name, qty, unit: $("fUnit").value, zone: fridgeZone === "전체" ? "냉장" : fridgeZone }]); $("fName").value = ""; $("fQty").value = ""; return toast(`${name} 넣었어요`, false); }
  if (el.dataset.finc || el.dataset.fdec) { const id = el.dataset.finc || el.dataset.fdec, d = el.dataset.finc ? 1 : -1; return setFridge(fridge().map(f => (f.id === id ? { ...f, qty: rnd(Math.max(0, f.qty + d * stepOf(f.unit))) } : f))); }
  if (el.dataset.fmove) return setFridge(fridge().map(f => (f.id === el.dataset.fmove ? { ...f, zone: el.dataset.fto } : f)));
  if (el.dataset.fdel) return setFridge(fridge().filter(f => f.id !== el.dataset.fdel));
  if (el.id === "fridgeStock") return stockFromShopping();
  if (el.id === "fridgeUseOpen") return openFridgeUse();
  if (el.id === "fridgeUseOk") return applyFridgeUse();
  if (el.id === "fridgeUseClose") { $("fridgeUseSheet").hidden = true; return; }
  if (el.id === "cartDone") { setMealWeek({ carted: new Date().toISOString() }); renderRecipes(); return toast("장바구니 담음으로 표시했어요", false); }
  if (el.dataset.mout) return toggleOut(+el.dataset.mout);
  if (el.dataset.mrm !== undefined) { const m = [...(curWeek().menus || [])]; m.splice(+el.dataset.mrm, 1); return setMealWeek({ menus: m }); }
  if (el.id === "mealOutBtn") { $("mealSheet").hidden = true; return toggleOut(mealDay); }
  if (el.id === "todoSave") return saveTodo();
  if (el.id === "todoClose") { $("todoSheet").hidden = true; return; }
  if (el.dataset.tday !== undefined) { td.day = +el.dataset.tday; return renderTodoSheet(); }
  if (el.dataset.remind !== undefined) { td.remind = +el.dataset.remind; return renderTodoSheet(); }
  if (el.dataset.repeat !== undefined) { td.repeat = el.dataset.repeat; return renderTodoSheet(); }
  if (el.dataset.tdone) return toggleTodo(el.dataset.tdone);
  if (el.dataset.tlater) return laterTodo(el.dataset.tlater);
  if (el.dataset.tdel) return deleteTodo(el.dataset.tdel);
  if (el.id === "toOffDays") return moveToOffDays();
  if (el.dataset.wday !== undefined) { el.setAttribute("aria-pressed", String(el.getAttribute("aria-pressed") !== "true")); $("workDays").dataset.dirty = "1"; $("workStatus").textContent = "저장을 눌러야 바뀌어요"; $("workStatus").className = "status"; return; }
  if (el.id === "saveWork") return saveWork(false);
  if (el.id === "workOff") return saveWork(true);
  if (el.id === "soloSave") return applySolo(false);
  if (el.id === "soloOff") return applySolo(true);
  if (el.dataset.compose) return openMsg();
  if (el.dataset.reply) return openMsg(el.dataset.reply);
  if (el.dataset.to) { msg.to = el.dataset.to; rerollMsg(); return renderMsgSheet(); }
  if (el.id === "msgReroll") { rerollMsg(); return renderMsgSheet(); }
  if (el.id === "msgSend") return sendMsg();
  if (el.id === "msgClose") { $("msgSheet").hidden = true; return; }
  if (el.dataset.heart) return sendHeart(el.dataset.heart);
  if (el.dataset.delmsg) return deleteMsg(el.dataset.delmsg);
  if (el.dataset.home) { const [k, v] = el.dataset.home.split(":"); homeAns[k] = v; return renderHome(); }
  if (el.id === "homeSend") return sendHome();
  if (el.dataset.ack) return ackHome(el.dataset.ack);
  if (el.dataset.color) return setLook({ color: el.dataset.color });
  if (el.dataset.acc) return setLook({ acc: el.dataset.acc });
  if (el.dataset.asktask) {
    const t = S.tasks[el.dataset.asktask];
    ask.task = ask.task && ask.task.task_id === t.id ? null : { task_id: t.id, chore_id: t.chore_id, title: chore(t.chore_id).name };
    if (ask.task) $("askText").value = "";
    return renderAsk();
  }
  if (el.dataset.when) { ask.when = el.dataset.when; return renderAsk(); }
  if (el.dataset.reqdone) return answerRequest(el.dataset.reqdone, true);
  if (el.dataset.reqno) return answerRequest(el.dataset.reqno, false);
  if (el.dataset.reqcancel) return cancelRequest(el.dataset.reqcancel);
  if (el.dataset.stars) return openStars(el.dataset.stars);
  if (el.id === "repPrev") { repOff = Math.max(REP_MIN, repOff - 1); return renderReport(); }
  if (el.id === "repNext") { repOff = Math.min(0, repOff + 1); return renderReport(); }
  if (el.id === "starClose") { $("starSheet").hidden = true; starWho = null; return; }
  if (el.dataset.praise) return openPraise(el.dataset.praise);
  if (el.dataset.stk) return sendSticker(el.dataset.stk);
  if (el.dataset.done) return complete(el.dataset.done);
  if (el.dataset.chore) return complete(null, el.dataset.chore);
  if (el.dataset.later) return postpone(el.dataset.later);
  if (el.dataset.move) return moveTask(el.dataset.move, el.dataset.day);
  if (el.dataset.w !== undefined) { planWeek = +el.dataset.w; return renderPlan(); }
  if (el.dataset.pick !== undefined) {
    const g = el.closest("[data-group]");
    if (g.dataset.multi === "1") { const on = el.getAttribute("aria-pressed") === "true"; if (on && g.querySelectorAll('[aria-pressed="true"]').length === 1) return; el.setAttribute("aria-pressed", String(!on)); }
    else g.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === el)));
    $("defaults").dataset.dirty = "1"; $("defStatus").textContent = "저장 버튼을 눌러야 바뀌어요"; $("defStatus").className = "status";
    return;
  }
  if (el.dataset.p && !PARENT) { me = el.dataset.p; try { localStorage.setItem("me", me); } catch (x) {} route(); return showNewStickers(); }
});
$("defaults").addEventListener("input", () => { $("defaults").dataset.dirty = "1"; });
for (const id of ["workStart", "workEnd", "workLeave", "workHome", "prefBrief", "workAlarm"]) $(id).addEventListener("input", () => { $("workDays").dataset.dirty = "1"; $("workStatus").textContent = "저장을 눌러야 바뀌어요"; $("workStatus").className = "status"; });
$("soloCard").addEventListener("input", () => { $("soloCard").dataset.dirty = "1"; });
$("todoTitle").addEventListener("input", renderTodoSheet);
$("todoAt").addEventListener("input", renderTodoSheet);
$("todoDate").addEventListener("input", () => { td.day = "date"; renderTodoSheet(); });
$("undoBtn").addEventListener("click", doUndo);
$("cheerUndo").addEventListener("click", doUndo);
$("cheerOk").addEventListener("click", () => { $("cheer").hidden = true; showNewStickers(); });
$("msgText").addEventListener("input", () => { $("msgPreview").textContent = $("msgText").value.trim() || msg.text; });
$("askText").addEventListener("input", () => { if ($("askText").value.trim()) ask.task = null; renderAsk(); });
$("askReroll").addEventListener("click", () => { ask.i++; renderAsk(); });
$("askSend").addEventListener("click", sendAsk);
$("askClose").addEventListener("click", () => { $("askSheet").hidden = true; });
$("stClose").addEventListener("click", () => { $("stSheet").hidden = true; });
$("planConfirm").addEventListener("click", confirmPlan);
$("saveDefaults").addEventListener("click", saveDefaults);
$("pushOn").addEventListener("click", enablePush);
$("pushTest").addEventListener("click", testPush);
for (const id of ["prefAlarm", "prefCheck", "prefReport"]) $(id).addEventListener("change", savePrefs);
window.addEventListener("hashchange", route);

async function reload() {
  const data = await store.load();
  S = { household: data.household, tasks: Object.fromEntries(data.tasks.map(t => [t.id, t])), logs: data.logs, weeks: Object.fromEntries(data.weeks.map(w => [w.monday, w])),
    requests: Object.fromEntries((data.requests || []).map(r => [r.id, r])), stickers: data.stickers || [],
    messages: Object.fromEntries((data.messages || []).map(m => [m.id, m])), todos: Object.fromEntries((data.todos || []).map(t => [t.id, t])), meal: data.meal || {} };
  await ensureWeek(thisMonday());
  render();
  showNewStickers();
}

(async () => {
  store = await createStore(cfg, me);
  if (store.kind === "local") { const n = $("sync"); n.hidden = false; n.textContent = "지금은 이 기기에만 기록돼요. 알림 서버가 연결되면 두 사람 기록이 함께 보여요."; }
  try { await reload(); } catch (e) { console.error(e); const n = $("sync"); n.hidden = false; n.textContent = "기록을 불러오지 못했어요. 인터넷 연결을 확인하고 앱을 다시 열어 주세요."; return; }
  route();
  store.subscribe(() => reload().catch(console.error));
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(console.error);
  setInterval(render, 10 * 60 * 1000);
})();
