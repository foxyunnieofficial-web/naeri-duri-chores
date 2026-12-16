// 집안일 정의와 주간 계획 만들기. 앱(브라우저)과 알림 서버(Supabase Edge Function)가 같이 씁니다.
// 요일 숫자: 0=일 1=월 … 6=토. 한 주는 월요일부터 일요일까지.

export const PEOPLE = ["내리", "두리"];
export const DAYN = ["일", "월", "화", "수", "목", "금", "토"];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

// freq: weekly(매주 days 요일마다) · biweekly(격주) · monthly(매달 첫 주) · alt(주마다 번갈아, 사람마다 요일) · daily(매일, at이 있으면 그 시각에 알림) · turn(차면 차례대로)
export const DEFAULT_CHORES = [
  { id: "vacuum",    name: "청소기 돌리기",            who: "내리",  mins: 20, freq: "weekly",   days: [3, 6] },
  { id: "mop",       name: "바닥 밀대",                who: "두리",  mins: 15, freq: "weekly",   days: [3, 6], note: "청소기 다음에" },
  { id: "toilet",    name: "변기·세면대 청소",         who: "두리",  mins: 15, freq: "weekly",   days: [6] },
  { id: "bathfloor", name: "화장실 바닥 청소",         who: "내리",  mins: 20, freq: "biweekly", days: [0] },
  { id: "rug",       name: "러그 털기·소파 돌돌이",    who: "내리",  mins: 10, freq: "weekly",   days: [0] },
  { id: "entry",     name: "현관 청소",                who: "두리",  mins: 10, freq: "weekly",   days: [0], note: "빗자루·물티슈" },
  { id: "steam",     name: "스팀청소기·소파쿠션 털기", who: "같이",  mins: 40, freq: "monthly",  days: [0] },
  { id: "food",      name: "음식물 쓰레기 내놓기",     who: "번갈아", mins: 5, freq: "alt",      altDays: { "두리": 4, "내리": 5 }, first: "두리", note: "겨울" },
  { id: "dishes",    name: "그릇 정리하기",            who: "내리",  mins: 10, freq: "daily" },
  { id: "vent",      name: "환기하기",                 who: "두리",  mins: 5,  freq: "daily", at: "08:00", note: "창문 열고 5분" },
  { id: "recycle",   name: "재활용 내놓기",            who: "번갈아", mins: 10, freq: "turn",    note: "70% 차면" },
];
export const DEFAULT_PREFS = {
  "내리": { alarm: "20:00", check: "23:30" },
  "두리": { alarm: "20:00", check: "23:30" },
  plan: "21:00",
  report: "09:00", // 월요일 지난주 리포트 알림
};
export const RULES = ["밥 먹고 테이블 닦기", "물건 쓰면 제자리에", "설거지는 지금처럼 적당히", "두루마리·각티슈·물티슈 다 쓰면 리필"];
export const PRAISE = ["잘했어요!", "최고!", "역시 너밖에 없어", "오늘도 해냈다!", "집이 반짝반짝해졌어요", "말랑이가 감동했어요",
  "진짜 멋져요", "이 집의 자랑!", "완벽해요!", "우리 집 살림왕", "해낼 줄 알았어!", "덕분에 집이 좋아졌어요"];

// 격주·번갈아의 기준 주(월요일)
export const ANCHOR = "2026-11-02";

export const D = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const K = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const add = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
export const diff = (a, b) => Math.round((D(K(a)) - D(K(b))) / 864e5);
export const mondayOf = d => add(d, -((d.getDay() + 6) % 7));
export const dayInWeek = (monday, dow) => add(monday, (dow + 6) % 7);
export const fmtDay = d => `${d.getMonth() + 1}/${d.getDate()}(${DAYN[d.getDay()]})`;
export const other = p => (p === "내리" ? "두리" : "내리");
const weekIndex = monday => Math.round(diff(monday, D(ANCHOR)) / 7);
const even = n => ((n % 2) + 2) % 2 === 0;

export function altWho(chore, monday) {
  return even(weekIndex(monday)) ? chore.first : other(chore.first);
}

// 한 주의 기본 계획. id가 정해져 있어서 여러 번 만들어도 겹치지 않아요.
// fromDay를 주면 그 날짜 이전 일은 빼요 (주 중간에 처음 시작할 때).
export function generateWeek(chores, monday, fromDay = "") {
  const wk = K(monday);
  const out = [];
  const push = (c, who, dow, slot) => out.push({ id: `${wk}_${c.id}_${slot}`, week: wk, chore_id: c.id, who, day: K(dayInWeek(monday, dow)), status: "todo", postpone_count: 0 });
  for (const c of chores) {
    if (c.freq === "weekly") c.days.forEach((d, i) => push(c, c.who, d, i));
    if (c.freq === "biweekly" && even(weekIndex(monday))) c.days.forEach((d, i) => push(c, c.who, d, i));
    if (c.freq === "monthly") {
      // 그 달의 n째 주(그 주의 일요일이 n째 7일 안)에만. nth가 없으면 첫째 주
      const sun = add(monday, 6), n = c.nth || 1;
      if (sun.getDate() > (n - 1) * 7 && sun.getDate() <= n * 7) c.days.forEach((d, i) => push(c, c.who, d, i));
    }
    if (c.freq === "alt") { const who = altWho(c, monday); push(c, who, c.altDays[who], 0); }
  }
  return out.filter(t => t.day >= fromDay).sort((a, b) => a.day.localeCompare(b.day));
}

export const isMine = (who, me) => who === me || who === "같이";

export function freqLabel(c) {
  const days = (c.days || []).slice().sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b)).map(d => DAYN[d]).join("·");
  if (c.freq === "weekly") return `주 ${c.days.length}회 (${days})`;
  if (c.freq === "biweekly") return `2주에 1번 (${days})`;
  if (c.freq === "monthly") return `월 1회 (${["첫", "둘째", "셋째", "넷째"][(c.nth || 1) - 1]} 주 ${days})`;
  if (c.freq === "alt") return `주 1회 번갈아 (두리 ${DAYN[c.altDays["두리"]]}·내리 ${DAYN[c.altDays["내리"]]})`;
  if (c.freq === "daily") return "매일";
  if (c.freq === "turn") return c.note || "필요할 때";
  return "";
}

export function nudgeText(c, count) {
  if (count <= 0) return "";
  if (count === 1) return `한 번 미룬 일이에요. ${c.mins}분이면 끝나요!`;
  if (count === 2) return `벌써 두 번 미뤘어요. ${c.mins}분밖에 안 걸려요!`;
  return `${count}번째 미루는 중… 딱 ${c.mins}분만 해볼까요? 말랑이가 옆에서 응원할게요`;
}

// ---- 서로에게 부탁하기 ----
// 받는 사람을 부르는 호칭 (두리가 보내면 "언니", 내리가 보내면 "세계최고귀염둥이두리")
export const NICK = { "내리": "언니", "두리": "세계최고귀염둥이두리" };
const ASK = {
  // 두리 → 언니
  "두리": [
    "{n}~~~!!! 💕 우주 최강 멋쟁이 우리 {n}! {w} {t} 한 번만 해주면 안 돼? 해주면 {n} 평생 업고 다닐게 🥺💖",
    "세상에서 제일 착하고 예쁘고 똑똑한 {n}… 🥹 {w} {t} 부탁해도 돼? {n} 없으면 나 진짜 못 살아 💗💗",
    "{n} 사랑해 사랑해 사랑해 💘 (세 번 말했으니까) {w} {t} 해주면 안 될까용? 뿌잉뿌잉 🐣",
    "똑똑~ {n}의 영원한 팬 두리야 🙋‍♀️ {w} {t} 해주면 오늘부터 {n} 팬클럽 회장 할게 📣💕",
    "{n}!!! 지구에서 제일 다정한 {n}!!! {w} {t} 부탁해도 돼? 해주면 하트 백만 개 줄게 💖💖💖",
    "{n}… 나 {n}가 세상에서 제일 좋아 🥺 그래서 말인데… {w} {t} 해줄 수 있어? 헤헤 사랑해 💞",
  ],
  // 내리 → 세계최고귀염둥이두리
  "내리": [
    "{n}야~~~ 🌟 오늘도 귀여움 폭발한 우리 {n}! {w} {t} 부탁해도 될까? 해주면 언니가 볼 꼬집꼬집 해줄게 💖",
    "세상에… 이렇게 귀여운 생명체가 내 동생이라니 🥹 {n}야, {w} {t} 해줄 수 있어? 해주면 언니가 우주만큼 사랑해줄게 🌌💕",
    "{n}야 {n}야 우리 {n}야 💗 {w} {t} 한 번만 부탁할게! 너 없으면 이 집 안 돌아가 진짜 😭💞",
    "📢 긴급 속보: {n}, 오늘도 귀여움 신기록 경신! 그런 {n}에게 {w} {t} 부탁이 도착했습니다 💌 해주면 언니가 맛있는 거 쏜다 🍰",
    "말랑말랑 귀염뽀짝 {n}야~ 🍡 {w} {t} 해주면 언니가 평생 네 편 할게! 사랑해 쪽 💋",
    "{n}야, 너는 존재 자체가 효도야 🥹✨ 근데 효도 하나만 더… {w} {t} 부탁해도 될까? 사랑해 💕",
  ],
};
const THANKS = {
  // 해준 사람이 두리 → 부탁한 언니에게
  "두리": [
    "{n}! 부탁한 {t} 두리가 해냈어 💪✨ 칭찬해줘 🥺💕",
    "{n}~ {t} 끝! 이제 {n}는 푹 쉬어 🛋️💖 사랑해!",
    "미션 완료 🫡 {t} 다 했어! {n} 웃는 얼굴 보려고 열심히 했지 💗",
  ],
  // 해준 사람이 내리 → 부탁한 세계최고귀염둥이두리에게
  "내리": [
    "{n}야, 부탁한 {t} 언니가 다 해놨어! 🫶 고맙다는 말 대신 뽀뽀 💋",
    "{n}의 부탁이라면 언제든지 💪 {t} 끝냈어! 귀여운 게 죄다 진짜 💖",
    "짜잔~ {t} 완료 ✨ {n}야 오늘도 귀여워줘서 고마워 💕",
  ],
};
const SORRY = {
  "두리": ["{n} 미안해 🥺 지금은 {t} 못 할 것 같아… 대신 사랑은 듬뿍 보낼게 💕", "{n}… 오늘은 {t} 어려울 것 같아 😢 다음엔 꼭 해줄게! 사랑해 💗"],
  "내리": ["{n}야, 미안 🥺 지금은 {t} 어려울 것 같아! 다음엔 꼭 해줄게 💗", "{n}야 언니가 오늘은 {t} 힘들 것 같아 😢 대신 꼭 안아줄게 🤗💕"],
};
const fill = (tpl, n, t, w = "") => tpl.replaceAll("{n}", n).replaceAll("{t}", t).replaceAll("{w}", w).replace(/\s+/g, " ").trim();
export const WHEN = { today: "오늘", tomorrow: "내일", week: "이번 주 안에" };
export const askCount = from => ASK[from].length;
export function askMessage(from, task, when, i = 0) {
  const list = ASK[from];
  return fill(list[((i % list.length) + list.length) % list.length], NICK[other(from)], task, WHEN[when] || "");
}
export const askTitle = from => (from === "두리" ? "두리가 언니에게 부탁했어요 💌" : "언니가 세계최고귀염둥이두리에게 부탁했어요 💌");
// doer = 부탁받은 사람, 메시지는 부탁한 사람에게 가요
export function replyMessage(doer, task, ok) {
  const list = (ok ? THANKS : SORRY)[doer];
  return fill(list[Math.floor(Math.random() * list.length)], NICK[other(doer)], task);
}
export const replyTitle = (doer, ok) => ok ? `${doer === "두리" ? "두리" : "언니"}가 부탁을 들어줬어요 💖` : "지금은 어렵대요 🥺";

// ---- 했어요 알림과 칭찬 스티커 ----
// 받침이 있으면 "을", 없으면 "를"
export const eulReul = word => {
  const c = word.charCodeAt(word.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? "을" : "를";
};
export const didTitle = (by, choreName) => `${by}가 ${choreName}${eulReul(choreName)} 했어요!`;
export const STICKERS = [
  { id: "crown", e: "👑", t: "최고!" },
  { id: "heart", e: "💖", t: "사랑해" },
  { id: "hundred", e: "💯", t: "완벽해" },
  { id: "clap", e: "👏", t: "잘했어" },
  { id: "sparkle", e: "✨", t: "반짝반짝" },
  { id: "hug", e: "🤗", t: "고마워" },
];
export const sticker = id => STICKERS.find(s => s.id === id) || STICKERS[0];
// 받는 사람 입장에서 보낸 사람 부르기 (엄마·아빠가 받을 때는 이름 그대로)
export const PARENTS = ["엄마", "아빠"];
export const isParent = p => PARENTS.includes(p);
export const callName = (from, to = "") => (isParent(to) ? from : from === "내리" ? "언니" : from === "두리" ? "두리" : from);
// 엄마·아빠 앱은 따로 열어요 (서로의 활동이 안 보이게)
export const pageOf = p => (p === "엄마" ? "mom.html" : p === "아빠" ? "dad.html" : "");
export const appUrl = (p, hash = "#today") => "./" + pageOf(p) + hash;

// ---- 메시지 ----
// 부를 때마다 새로 섞어서 만들어요. {n} 받는 사람, {p} 보내는 부모, {s} 받는 사람의 자매
const rnd = a => a[Math.floor(Math.random() * a.length)];
const PARENT_MSG = {
  open: ["우리 {n}야~", "사랑하는 우리 {n}에게 💌", "{n}야, {p}야 😊", "세상에서 제일 예쁜 우리 {n}!", "{p} 보물 {n}야", "우리 집 자랑 {n}야~", "{n}야 잘 지내고 있지?"],
  body: [
    "오늘도 밥은 잘 챙겨 먹었니? 바빠도 끼니는 꼭 챙겨 🍚",
    "{s}랑 집안일 나눠서 척척 하는 거 보면 {p}는 너무 뿌듯해",
    "요즘 많이 바쁘지? 너무 무리하지 말고 쉬엄쉬엄 해",
    "집 깨끗하게 해놓고 사는 거 {p}가 다 보고 있다 👀 칭찬해!",
    "날씨가 쌀쌀해졌어. 따뜻하게 입고 다녀 🧣",
    "{p}는 우리 딸 덕분에 매일 힘이 나",
    "힘든 일 있으면 언제든 {p}한테 전화해 📞",
    "{s}랑 사이좋게 지내고 있지? 둘이 같이 있으니 {p} 마음이 든든해",
    "오늘 하루도 정말 수고 많았어",
    "잠은 푹 자고 다니지? 건강이 최고야 💪",
    "물 많이 마시고, 과일도 챙겨 먹어 🍎",
    "우리 딸 혼자서도 이렇게 잘하니까 {p}가 걱정이 없다",
  ],
  close: ["사랑해 💕", "{p}가 늘 응원해 🌷", "보고 싶다 우리 딸 🥰", "항상 고맙고 사랑해 💗", "다음에 맛있는 거 사줄게 🍲", "꼭 안아주고 싶다 🤗", "오늘도 화이팅! 💪"],
};
const KID_TO_PARENT = {
  open: ["{p}~ 💕", "사랑하는 {p}에게 💌", "{p}! 나 {k}야 😊", "세상에서 제일 좋은 우리 {p}~", "{p} {p}~ 🙋‍♀️"],
  body: [
    "오늘도 집안일 열심히 했어 🧹 칭찬해 줘!",
    "밥 잘 챙겨 먹고 있으니까 걱정 마 🍚",
    "{s}랑 사이좋게 잘 지내고 있어",
    "날씨 추워졌는데 감기 조심해 🧣",
    "갑자기 {p} 생각나서 연락했어",
    "다음에 맛있는 거 같이 먹으러 가자 🍜",
    "요즘 많이 바쁘지? 무리하지 마",
    "{p} 목소리 듣고 싶어. 이따 전화할게 📞",
    "우리 집 요즘 반짝반짝해 ✨ 놀러 와!",
  ],
  close: ["사랑해 💕", "{p} 최고! 👍", "건강 꼭 챙겨 💗", "보고 싶어 🥰", "항상 고마워 🌷"],
};
const SIB = {
  // 두리 → 언니
  "두리": [
    "{n}~~~ 🥺💕 그냥 {n}가 너무 좋아서 연락했어! 오늘도 세상에서 제일 멋진 {n}! 사랑해 💖💖💖",
    "📢 공지: 두리는 {n}를 우주만큼 사랑함 🌌 이상! 뿌잉 🐣",
    "{n}! 오늘 하루도 고생했어 🫶 집에 오면 두리가 꼭 안아줄게 🤗💗",
    "{n}… 나 {n} 동생이라서 너무 행복해 🥹 맨날 고마워 💞",
    "똑똑~ {n}의 영원한 팬 두리야 🙋‍♀️ 오늘도 {n} 응원해 📣💕",
  ],
  // 내리 → 세계최고귀염둥이두리
  "내리": [
    "{n}야~~~ 🌟 오늘도 귀여움 폭발한 우리 {n}! 그냥 보고 싶어서 연락했어 💖",
    "세상에… 이렇게 귀여운 생명체가 내 동생이라니 🥹 {n}야, 언니가 우주만큼 사랑해 🌌💕",
    "📢 긴급 속보: {n}, 오늘도 귀여움 신기록 경신! 언니는 오늘도 감동받는 중 💌",
    "말랑말랑 귀염뽀짝 {n}야~ 🍡 오늘 하루도 수고했어! 언니가 평생 네 편이야 💗",
    "{n}야, 너는 존재 자체가 효도야 🥹✨ 사랑해 쪽 💋",
  ],
};
const REPLY = {
  parent: ["우리 {n} 답장 받으니까 {p} 기분 최고다 💕", "{n}야 고마워~ {p}도 많이 사랑해 🥰", "답장 와서 {p}가 하루 종일 웃었어 😊 사랑해 💗", "역시 우리 딸밖에 없다 🥹 {p}가 꼭 안아줄게 🤗"],
  toParent: ["{p} 메시지 받고 너무 행복했어 🥰 사랑해 💕", "{p}~ 나도 보고 싶어! 곧 만나 🤗", "고마워 {p} 💗 나도 {p} 많이 사랑해", "{p} 덕분에 오늘 하루 힘이 났어 💪✨"],
  "두리": ["{n}~ 메시지 받고 심장이 몽글몽글해졌어 🥹💕 두리도 {n} 사랑해!!!", "꺄 {n}가 나한테 연락했다 🥰 오늘 최고의 날이야 💖", "{n} 최고 최고 최고 👑 답장도 하트 백만 개랑 같이 보낸다 💖💖💖"],
  "내리": ["{n}야 답장 받으니까 언니 입꼬리가 내려오질 않아 🥹💕", "귀염둥이한테 답장 받았다 📢 언니도 너무너무 사랑해 💗", "{n}야 고마워~ 오늘도 귀여워줘서 고마워 🌟💖"],
};
// from이 to에게 보내는 메시지. to가 "둘 다"면 내리·두리 모두에게 같은 말
export function genMessage(from, to, reply = false) {
  const both = to === "둘 다";
  const n = both ? "내리·두리" : isParent(to) ? to : NICK[to] && !isParent(from) ? NICK[to] : to;
  const s = to === "내리" ? "두리" : "언니";
  let text;
  if (isParent(from)) {
    const bodies = both ? PARENT_MSG.body.filter(b => !b.includes("{s}")) : PARENT_MSG.body;
    text = reply ? rnd(REPLY.parent) : [rnd(PARENT_MSG.open), rnd(bodies), rnd(PARENT_MSG.close)].join(" ");
  } else if (isParent(to)) {
    text = reply ? rnd(REPLY.toParent) : [rnd(KID_TO_PARENT.open), rnd(KID_TO_PARENT.body), rnd(KID_TO_PARENT.close)].join(" ");
    return text.replaceAll("{p}", to).replaceAll("{k}", from).replaceAll("{s}", from === "내리" ? "두리" : "언니");
  } else text = reply ? rnd(REPLY[from]) : rnd(SIB[from]);
  return text.replaceAll("{n}", n).replaceAll("{p}", from).replaceAll("{s}", s);
}
export const msgTitle = (from, to, reply) => `${callName(from, to)}가 ${reply ? "답장을" : "메시지를"} 보냈어요 💌`;

// ---- 말랑이 꾸미기 ----
export const COLORS = {
  peach: { name: "복숭아", c: ["#ffd2c6", "#ff9b85"] },
  sky: { name: "하늘", c: ["#bfe0ff", "#8cc4ff"] },
  mint: { name: "민트", c: ["#c4f0d3", "#8fd8a8"] },
  lemon: { name: "레몬", c: ["#fff1b8", "#ffd45c"] },
  lilac: { name: "라일락", c: ["#e6d9ff", "#b99cff"] },
  pink: { name: "딸기우유", c: ["#ffd6e8", "#ff9cc8"] },
  cocoa: { name: "코코아", c: ["#efdccb", "#c9a383"] },
};
export const ACCS = { none: "없음", ribbon: "리본", sprout: "새싹", crown: "왕관", beret: "베레모", glasses: "안경", flower: "꽃", headphones: "헤드폰", star: "별 핀" };
export const DEFAULT_LOOK = { "내리": { color: "peach", acc: "ribbon" }, "두리": { color: "sky", acc: "sprout" }, "엄마": { color: "lilac", acc: "flower" }, "아빠": { color: "cocoa", acc: "glasses" }, "같이": { color: "mint", acc: "none" } };

// ---- 오늘 집 소식 ----
// 두리는 점심·저녁을 집에서 먹는지, 내리는 오늘 집에 들어오는지 알려줘요
export const HOME_Q = {
  "두리": [
    { key: "lunch", label: "점심", opts: [["home", "집에서 먹어"], ["out", "밖에서 먹어"]] },
    { key: "dinner", label: "저녁", opts: [["home", "집에서 먹어"], ["out", "밖에서 먹어"]] },
  ],
  "내리": [
    { key: "home", label: "오늘", opts: [["yes", "집에 들어가"], ["late", "늦게 들어가"], ["no", "안 들어가"]] },
  ],
};
export function homeMessage(from, a) {
  if (from === "두리") {
    const meal = k => (a[k] === "home" ? "집에서" : "밖에서");
    const tail = a.lunch === "home" || a.dinner === "home" ? "밥 같이 먹자 🍚💕" : "오늘은 밖에서 냠냠하고 올게 🍽️💕";
    return `언니~ 두리 오늘 점심은 ${meal("lunch")}, 저녁은 ${meal("dinner")} 먹어! ${tail}`;
  }
  return {
    yes: "세계최고귀염둥이두리야~ 언니 오늘 집에 들어가! 🏠 이따 보자 💖",
    late: "세계최고귀염둥이두리야, 언니 오늘 좀 늦게 들어가 🌙 먼저 자도 돼! 사랑해 💕",
    no: "세계최고귀염둥이두리야, 언니 오늘은 집에 못 들어가 🥺 문단속 꼭 하고 푹 자! 사랑해 💗",
  }[a.home];
}
export const homeTitle = from => (from === "두리" ? "두리의 오늘 밥 소식 🍚" : "언니의 오늘 귀가 소식 🏠");
export const ackTitle = (by, to = "") => `${callName(by, to)}가 확인했어 👌`;

// ---- 주간 리포트 ----
// monday 주(월~일)에 person이 한 일과 안 한 일. tasks는 그 주의 할 일, logs는 별 기록.
// upTo(포함 안 함)까지만 셉니다. 지난주면 다음 주 월요일, 이번 주면 오늘.
export function weekReport(chores, tasks, logs, person, monday, upTo = add(monday, 7), label = "이번 주") {
  const wk = K(monday), upK = K(upTo);
  const find = id => chores.find(c => c.id === id);
  const tally = list => {
    const m = new Map();
    for (const name of list) m.set(name, (m.get(name) || 0) + 1);
    return [...m].map(([name, count]) => ({ name, count }));
  };
  // 정해진 일을 한 기록은 그 일이 속한 주로 세요 (일요일 일을 월요일에 체크해도 지난주에 한 걸로)
  const weekOfTask = new Map(tasks.map(t => [t.id, t.week]));
  const weekOf = l => (l.task_id && weekOfTask.has(l.task_id) ? weekOfTask.get(l.task_id) : K(mondayOf(D(l.date))));
  const mine = logs.filter(l => l.by === person && weekOf(l) === wk);
  const done = tally(mine.map(l => l.title || find(l.chore_id)?.name || l.chore_id));
  // 아직 안 한 일만 못 한 일로 세요 (늦게라도 했으면 한 일)
  const missedTasks = tasks.filter(t => t.week === wk && isMine(t.who, person) && t.day < upK && t.status === "todo");
  const missedNames = missedTasks.map(t => find(t.chore_id)?.name || t.chore_id);
  // 매일 하는 일은 빠진 날 수. 시각이 정해진 일(환기)만 세고, 필요할 때 하는 일(그릇 정리)은 안 세요
  const days = Math.max(0, Math.min(7, diff(upTo, monday)));
  for (const c of chores.filter(c => c.freq === "daily" && c.at && isMine(c.who, person))) {
    const hit = new Set(mine.filter(l => l.chore_id === c.id).map(l => l.date)).size;
    for (let i = hit; i < days; i++) missedNames.push(c.name);
  }
  const missed = tally(missedNames);
  return { person, week: wk, label, stars: mine.length, done, missed, line: reportLine(missed, mine.length, label) };
}
const nameList = items => items.map(i => (i.count > 1 ? `${i.name}(${i.count}번)` : i.name)).join(", ");
export const reportItems = nameList;
// 받는 사람에게 하는 한 마디 (반말)
// label: 이 리포트가 가리키는 주("이번 주", "지난주" …)
export function reportLine(missed, stars, label = "이번 주") {
  const next = label === "이번 주" ? "다음 주" : "이번 주";
  if (!missed.length) return stars ? `${label} 할 일 다 했어! 별 ${stars}개, 진짜 최고 👑` : `${label}는 쉬어 가는 주였어. ${next}에 같이 힘내자 💪`;
  const top = missed.slice(0, 2);
  const obj = missed.length > 2 ? `${nameList(top)} 등을` : `${nameList(top)}${eulReul(top[top.length - 1].count > 1 ? "번" : top[top.length - 1].name)}`;
  return `${label}에는 ${obj} 못 했어. ${next}에는 꼭 해줘! 🙏`;
}
// "두리는 이번 주에 바닥 밀대, 현관 청소를 했어"
export function reportCompare(r) {
  const label = r.label || "이번 주";
  if (!r.done.length) return `${r.person}는 ${label}에 아직 별이 없어`;
  const last = r.done[r.done.length - 1];
  return `${r.person}는 ${label}에 ${nameList(r.done)}${eulReul(last.count > 1 ? "번" : last.name)} 했어`;
}

// ---- 혼자 모드 ----
// prefs.solo = { until: "YYYY-MM-DD", chores?: 내리 루틴 }
// until 날짜까지 원래 집안일 대신 내리 루틴(SOLO_CHORES)만 쓰고 두리 알림은 멈춰요. 날짜가 지나면 원래대로.
// 혼자 모드에서 쓰는 내리 루틴 (평일 퇴근 후에 가벼운 일 하나씩, 주말은 밀프렙이라 청소기·밀대·냉장고만)
// stay: "쉬는 날로 옮기기"에서 옮기지 않는 일 (장보기는 금요일)
export const SOLO_CHORES = [
  { id: "s_laundry", name: "빨래",              who: "내리", mins: 20, freq: "weekly",  days: [1], note: "돌리고 자기 전에 널기" },
  { id: "s_toilet",  name: "변기 청소",         who: "내리", mins: 10, freq: "weekly",  days: [2] },
  { id: "s_mop",     name: "밀대걸레",          who: "내리", mins: 15, freq: "weekly",  days: [3, 6], note: "토요일은 청소기 다음에" },
  { id: "s_shop",    name: "장보기",            who: "내리", mins: 60, freq: "weekly",  days: [5], note: "주말 밀프렙 재료", stay: true },
  { id: "s_vacuum",  name: "청소기 돌리기",     who: "내리", mins: 20, freq: "weekly",  days: [6] },
  { id: "s_fridge",  name: "냉장고 정리",       who: "내리", mins: 15, freq: "weekly",  days: [0], note: "밀프렙 전에 자리 비우기" },
  { id: "s_mealprep", name: "밀프렙",           who: "내리", mins: 150, freq: "weekly", days: [0], stay: true },
  { id: "s_steam",   name: "스팀청소",          who: "내리", mins: 40, freq: "monthly", days: [0], nth: 1 },
  { id: "s_bedding", name: "이불 빨래",         who: "내리", mins: 20, freq: "monthly", days: [6], nth: 2 },
  { id: "s_bath",    name: "화장실 청소",       who: "내리", mins: 30, freq: "monthly", days: [0], nth: 3 },
  { id: "s_smoothie", name: "스무디 프렙", who: "내리", mins: 60, freq: "monthly", days: [6], nth: 4, stay: true, note: "양배추·케일 씻어 찌고 소분해서 냉동" },
];
export const soloList = prefs => (prefs && prefs.solo && prefs.solo.chores) || SOLO_CHORES;
export const soloOn = (prefs, dayK) => !!(prefs && prefs.solo && prefs.solo.until && dayK <= prefs.solo.until);
export const soloChores = (chores, solo) => ((solo && solo.chores) || SOLO_CHORES).map(c => ({ ...c, who: "내리" }));
// 그날 쓰는 집안일 목록
export const choresOn = (chores, prefs, dayK) => (soloOn(prefs, dayK) ? soloChores(chores, prefs.solo) : chores);
// 혼자 모드를 생각한 한 주 계획 (혼자 모드가 끝나는 날 다음부터는 원래 계획)
export function planWeekFor(chores, prefs, monday, fromDay = "") {
  const solo = prefs && prefs.solo;
  if (!solo || !solo.until) return generateWeek(chores, monday, fromDay);
  const a = generateWeek(soloChores(chores, solo), monday, fromDay).filter(t => t.day <= solo.until);
  const b = generateWeek(chores, monday, fromDay).filter(t => t.day > solo.until);
  return [...a, ...b].sort((x, y) => x.day.localeCompare(y.day));
}

// ---- 근무 시간 ----
// prefs[사람].work = { days: [1..5], start: "09:00", end: "18:00" }
// leave: 집에서 나가는 시각, home: 집에 오는 시각
export const DEFAULT_WORK = { days: [1, 2, 3, 4, 5], start: "09:00", end: "18:00", leave: "08:00", home: "18:40" };
export const workOf = (prefs, p) => (prefs && prefs[p] && prefs[p].work) || null;
export const isWorkday = (work, d) => !!work && work.days.includes(d.getDay());
// 집에서 나가기 전 알람 (분 전). work.alarm === false면 안 울려요
export const LEAVE_ALARMS = [10, 1];
export const leaveText = (lead, leave) => lead > 1
  ? { title: `🚪 집에서 나가기 ${lead}분 전!`, body: `${leave}에 나가요. 폰·지갑·출입증·도시락 챙겼지?` }
  : { title: "🚪 1분 뒤 출발! 지금 신발 신어", body: `${leave} 출발. 오늘도 화이팅 💪` };
export const hm = mins => { const h = Math.floor(mins / 60), m = mins % 60; return h ? `${h}시간${m ? ` ${m}분` : ""}` : `${m}분`; };
export const toMins = hhmm => { const [h, m] = String(hhmm || "0:0").split(":").map(Number); return h * 60 + (m || 0); };

// ---- 내 할 일·일정 ----
// todo = { id, who, title, day, at("HH:MM"|null), remind(분 전), repeat(""|daily|weekdays|weekly), done_on: [날짜] }
export const REPEAT = { "": "한 번", daily: "매일", weekdays: "평일", weekly: "매주" };
export function todoOn(t, dayK) {
  if (dayK < t.day) return false;
  if (!t.repeat) return dayK === t.day;
  const dow = D(dayK).getDay();
  if (t.repeat === "daily") return true;
  if (t.repeat === "weekdays") return dow >= 1 && dow <= 5;
  if (t.repeat === "weekly") return dow === D(t.day).getDay();
  return false;
}
// 반복하는 일은 그날 했는지, 한 번 하는 일은 했는지
export const todoDone = (t, dayK) => (t.done_on || []).includes(t.repeat ? dayK : t.day);
// 오늘 볼 할 일: 오늘 할 일 + 지난날 못 끝낸 한 번짜리 (시간 순, 시간 없는 건 뒤로)
export function todosToday(todos, who, todayK) {
  return todos.filter(t => t.who === who && (todoOn(t, todayK) || (!t.repeat && t.day < todayK && !todoDone(t, todayK))))
    .sort((a, b) => (a.at || "99:99").localeCompare(b.at || "99:99") || String(a.created_at || "").localeCompare(String(b.created_at || "")));
}
// 한 주(월~upTo 전날)에 끝낸 할 일 수와 못 끝낸 할 일 수
export function todoWeek(todos, who, monday, upTo) {
  let done = 0, missed = 0;
  for (let d = monday; d < upTo && diff(d, monday) < 7; d = add(d, 1)) {
    const k = K(d);
    for (const t of todos) {
      if (t.who !== who || !todoOn(t, k)) continue;
      if (t.repeat ? todoDone(t, k) : (t.done_on || []).length) done++;
      else missed++;
    }
  }
  return { done, missed };
}

// ---- 밀프렙 ----
// 일요일에 평일 저녁 5접시를 만들어요. 식단은 mealprep 테이블 data.weeks["월요일 날짜"] = { menus: [이번 주 만들 메뉴], out: [저녁 약속 있는 요일] }
// 메뉴를 고르면 약속 없는 날에 차례로 돌려 넣어요. 예전처럼 요일 숫자(1~5)에 메뉴를 직접 넣으면 그 날은 그 메뉴로 고정돼요.
// 메뉴 후보는 이 프로젝트의 "밀프렙 메뉴" 문서(2026-12-16 저녁 기준)를 옮겨 온 거예요. 문서와 자동으로 맞춰지지는 않아요.
export const MEAL_DOC = "https://claude.ai/artifact/AiLWtdRfXHZS4N6KYzgnVT";
export const MEAL_CATS = [
  ["중국 본토 요리", ["마파두부 덮밥", "토마토 달걀볶음 & 닭가슴살", "어향가지 돼지볶음", "궁보계정 덮밥", "회과육 (돼지고기 양배추볶음)", "수자육편 (얼큰 돼지고기 숙주·배추)", "경장육슬 덮밥", "지삼선 & 돼지고기", "부추 계란 돼지고기볶음", "홍소 닭다리살 감자조림"]],
  ["서양 요리 (파스타·샌드위치·스튜)", ["볼로네제 통밀 파스타", "미트볼 토마토 파스타", "새우 아라비아타 파스타", "닭다리살 버섯 크림 파스타 (라이트)", "치킨 페스토 치아바타 샌드위치", "풀드포크 샌드위치 & 코울슬로", "비프 스튜 (감자·당근 듬뿍)", "칠리 콘 카르네", "헝가리안 굴라시", "치킨 카치아토레", "화이트빈 소시지 스튜"]],
  ["한식 일품", ["제육덮밥", "닭갈비 덮밥", "오징어 덮밥", "불고기 비빔밥", "김치 돼지고기 볶음밥 & 계란", "소고기 무 국밥", "낙지 덮밥"]],
  ["일식 일품 (돈부리·오차즈케)", ["규동", "오야코동", "부타동", "차슈동", "닭고기 소보로동 (3색)", "연어 오차즈케", "명란 오차즈케 & 닭가슴살", "일본식 함박 덮밥"]],
  ["동남아 요리", ["팟타이 (새우·두부)", "팟카파오 (태국식 바질 닭볶음)", "태국식 그린커리 닭고기", "얌운센 (새우 당면 샐러드)", "분짜 스타일 돼지고기 쌀국수볼", "베트남 소고기 쌀국수", "나시고랭 & 계란", "미고랭"]],
  ["그릭·터키·지중해", ["그릭 치킨 수블라키 & 차지키", "샥슈카 & 병아리콩", "하리사 닭고기 병아리콩 스튜", "치킨 기로스 볼 (차지키·토마토·적양파)", "터키식 쾨프테 & 불구르 필라프", "아다나 케밥 볼 (매콤 다진 소고기)", "무사카 (가지·다진 소고기 토마토 그라탕)", "터키식 렌틸 수프 & 레몬 닭가슴살", "그릭 레몬 치킨 오르조", "페타 시금치 닭고기 볼 (스파나코피타 맛)"]],
  ["토마토·치즈", ["구운 치킨 파르미자나 & 토마토소스", "소고기 가지 라자냐 (면 적게)", "매콤 토마토 닭다리살 스튜 (아라비아타 맛)", "페타 토마토 오븐 파스타 & 닭가슴살", "미트볼 토마토 치즈 그라탕", "로제 닭고기 뇨끼", "에그 인 헬 & 모차렐라 (치즈 샥슈카)"]],
  ["인도·중동", ["버터치킨 커리", "치킨 티카 마살라 볼", "치킨 샤와르마 볼", "키마 커리 (다진 소고기·완두콩)"]],
  ["멕시칸", ["치폴레 닭고기 부리또볼", "소고기 타코 라이스", "치킨 파히타 볼"]],
  ["대만·홍콩", ["루러우판 (대만식 돼지고기 간장조림 덮밥)", "삼배계 (바질 간장 닭볶음)", "차슈 & 청경채 덮밥"]],
  ["양지·채소찜·샤브샤브", ["알배추 양지 밀푀유나베 (칠리 폰즈)", "마라 양지 샤브샤브 (알배추·청경채·브로콜리)", "양지 채소찜 & 땅콩 칠리 소스 (양배추·브로콜리·애호박)", "얼큰 양지 육개장 (알배추·숙주·대파)", "양지 양배추 토마토 스튜 (보르시 맛)", "양지 콜리플라워 레드커리", "애호박 양지 고추장찌개 덮밥", "양지 수육 & 알배추 겉절이"]],
];
// 재료를 같이 쓰는 한 주 세트 (두 메뉴를 번갈아). 비용은 쿠팡 어림값(평일 5접시, 0.7인분), 1회용 소스 값 포함
// 마지막 두 세트(지중해·토마토치즈)는 앱에만 있어요 (문서에는 안 넣음)
export const MEAL_SETS = [
  { name: "중국 다짐육", a: "마파두부 덮밥", b: "어향가지 돼지볶음", shop: "돼지 다짐육 550g, 두부 1모, 가지 3개, 대파, 양파, 표고 + 마파두부 소스(3~4인분), 어향육슬 소스", protein: 22, week: 23500, plate: 4700 },
  { name: "중국 돼지 슬라이스", a: "수자육편 (얼큰 돼지고기 숙주·배추)", b: "회과육 (돼지고기 양배추볶음)", shop: "돼지 앞다리 슬라이스 600g, 숙주, 알배추, 양배추, 대파, 피망 + 하이디라오 수자육편 소스, 회과육 소스", protein: 23, week: 26000, plate: 5200 },
  { name: "닭다리살", a: "궁보계정 덮밥", b: "팟카파오 (태국식 바질 닭볶음)", shop: "닭다리살 600g, 파프리카, 양파, 대파, 그린빈, 계란 + 궁보계정 소스, 팟카파오 소스", protein: 23, week: 23000, plate: 4600 },
  { name: "새우·두부", a: "팟타이 (새우·두부)", b: "나시고랭 & 계란", shop: "새우 400g, 두부 1모, 계란, 숙주, 쪽파, 쌀국수면 + 팟타이 소스, 나시고랭 양념", protein: 22, week: 23500, plate: 4700 },
  { name: "다진 소고기", a: "칠리 콘 카르네", b: "볼로네제 통밀 파스타", shop: "다진 소고기 550g, 토마토캔 2개, 강낭콩캔, 양파, 당근, 파프리카 + 칠리 시즈닝, 토마토 파스타소스(반 병)", protein: 24, week: 24000, plate: 4800 },
  { name: "닭고기·계란", a: "오야코동", b: "닭고기 소보로동 (3색)", shop: "닭다리살 600g, 계란 10개, 양파, 대파, 시금치, 당근 + 돈부리 소스(쯔유)", protein: 25, week: 19000, plate: 3800 },
  { name: "돼지 앞다리", a: "제육덮밥", b: "부타동", shop: "돼지 앞다리 600g, 양배추, 양파, 대파, 당근, 깻잎 + 제육 양념 소스, 부타동 소스", protein: 24, week: 21000, plate: 4200 },
  { name: "지중해 닭가슴살", a: "치킨 기로스 볼 (차지키·토마토·적양파)", b: "그릭 레몬 치킨 오르조", shop: "닭다리살 600g, 그릭요거트, 오이, 방울토마토, 적양파, 레몬, 시금치, 페타, 오르조 + 기로스 시즈닝", protein: 25, week: 24000, plate: 4800 },
  { name: "토마토·치즈 소고기", a: "무사카 (가지·다진 소고기 토마토 그라탕)", b: "소고기 가지 라자냐 (면 적게)", shop: "다진 소고기 500g, 가지 3개, 토마토캔 2개, 모차렐라 200g, 양파, 라자냐면 조금 + 토마토 파스타소스(반 병)", protein: 23, week: 26000, plate: 5200 },
];
export const MEAL_DAYS = [1, 2, 3, 4, 5];
export const mealWeek = (meal, monday) => ((meal && meal.weeks) || {})[K(mondayOf(monday))] || {};
// 그 주 요일별 메뉴: { 1..5: 메뉴 | null }. 저녁 약속 있는 날은 null, 고른 메뉴는 남은 날에 차례로
export function mealPlan(w) {
  w = w || {};
  const out = new Set(w.out || []), menus = (w.menus || []).filter(Boolean), res = {};
  let i = 0;
  for (const d of MEAL_DAYS) {
    if (out.has(d)) res[d] = null;
    else if (w[d]) res[d] = w[d];
    else res[d] = menus.length ? menus[i++ % menus.length] : null;
  }
  return res;
}
export const mealPicked = w => !!w && ((w.menus || []).some(Boolean) || MEAL_DAYS.some(d => w[d]));
export const mealPlates = w => MEAL_DAYS.filter(d => !(w && w.out || []).includes(d)).length;
// 그날 먹는 메뉴 (정한 게 없으면 null)
export const mealOn = (meal, d) => mealPlan(mealWeek(meal, d))[d.getDay()] || null;
export const mealOut = (meal, d) => (mealWeek(meal, d).out || []).includes(d.getDay());
// 장보기(금)·밀프렙(일)에 붙는 말: 다음 주 식단
export function choreExtra(choreId, day, meal) {
  if (!["s_shop", "s_mealprep"].includes(choreId)) return "";
  const w = mealWeek(meal, add(mondayOf(day), 7)), plan = mealPlan(w);
  const names = [...new Set(MEAL_DAYS.map(d => plan[d]).filter(Boolean))];
  const out = (w.out || []).length ? ` · 저녁 약속 ${w.out.map(d => DAYN[d]).join("·")}` : "";
  return names.length ? `다음 주 ${mealPlates(w)}접시: ${names.join(", ")}${out}` : "다음 주 식단을 아직 안 정했어요";
}
