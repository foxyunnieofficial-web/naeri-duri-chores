// 저장소: Supabase가 설정돼 있으면 두 사람이 함께 쓰는 서버에, 아니면 이 기기에만 저장해요.
import { DEFAULT_CHORES, DEFAULT_PREFS, K, add, mondayOf, isParent } from "./shared/plan.js";

const seed = () => ({ id: 1, chores: DEFAULT_CHORES, prefs: DEFAULT_PREFS });

// viewer가 엄마나 아빠면 그 사람이 주고받은 메시지와 보낸 스티커만 불러와요 (엄마·아빠끼리는 서로 안 보이게)
export async function createStore(cfg, viewer) {
  return cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase ? supabaseStore(cfg, viewer) : localStore(viewer);
}
const mineOnly = (viewer, rows, key) => (isParent(viewer) ? rows.filter(key) : rows);

function supabaseStore(cfg, viewer) {
  const par = isParent(viewer);
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const must = ({ data, error }) => { if (error) throw error; return data; };
  // 새로 생긴 표(todos·mealprep)가 아직 서버에 없어도 앱은 열리게 (없으면 빈 값)
  const soft = empty => ({ data, error }) => { if (error) { console.warn(error.message); return empty; } return data; };
  return {
    kind: "server",
    async load() {
      const since = K(add(mondayOf(new Date()), -35)); // 리포트에서 4주 전까지 봐요
      const recent = new Date(Date.now() - 14 * 864e5).toISOString();
      const [hh, tasks, logs, weeks, requests, stickers, messages, todos, meal] = await Promise.all([
        sb.from("household").select("*").eq("id", 1).maybeSingle().then(must),
        sb.from("tasks").select("*").or(`status.eq.todo,day.gte.${since}`).then(must),
        sb.from("logs").select("*").then(must),
        sb.from("weeks").select("*").then(must),
        par ? [] : sb.from("requests").select("*").or(`status.eq.open,created_at.gte.${recent}`).then(must),
        (par ? sb.from("stickers").select("*").eq("from_p", viewer) : sb.from("stickers").select("*")).then(must),
        (par ? sb.from("messages").select("*").or(`from_p.eq.${viewer},to_p.eq.${viewer}`) : sb.from("messages").select("*"))
          .gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).then(must),
        par ? [] : sb.from("todos").select("*").then(soft([])),
        par ? null : sb.from("mealprep").select("data").eq("id", 1).maybeSingle().then(soft(null)),
      ]);
      let household = hh;
      if (!household) { household = seed(); await sb.from("household").upsert(household).then(must); }
      return { household, tasks, logs, weeks, requests, stickers, messages, todos, meal: (meal && meal.data) || {} };
    },
    upsertTasks: rows => sb.from("tasks").upsert(rows, { onConflict: "id", ignoreDuplicates: true }).then(must),
    updateTask: (id, patch) => sb.from("tasks").update(patch).eq("id", id).then(must),
    putTask: row => sb.from("tasks").upsert(row).then(must),
    delWeekTodo: wk => sb.from("tasks").delete().eq("week", wk).eq("status", "todo").then(must),
    delTodoFrom: day => sb.from("tasks").delete().gte("day", day).eq("status", "todo").then(must),
    putTodo: row => sb.from("todos").upsert(row).then(must),
    saveMeal: data => sb.from("mealprep").upsert({ id: 1, data, updated_at: new Date().toISOString() }).then(must),
    delTodo: id => sb.from("todos").delete().eq("id", id).then(must),
    addLog: row => sb.from("logs").insert(row).then(must),
    delLog: id => sb.from("logs").delete().eq("id", id).then(must),
    saveHousehold: h => sb.from("household").upsert({ ...h, id: 1, updated_at: new Date().toISOString() }).then(must),
    setWeek: row => sb.from("weeks").upsert(row).then(must),
    publicKey: () => sb.from("public_config").select("value").eq("key", "vapid_public").maybeSingle().then(must).then(r => r && r.value),
    saveSub: row => sb.from("push_subs").upsert(row).then(must),
    delSub: endpoint => sb.from("push_subs").delete().eq("endpoint", endpoint).then(must),
    listSubs: () => sb.from("push_subs").select("endpoint, person, created_at").then(must),
    addRequest: row => sb.from("requests").insert(row).then(must),
    updateRequest: (id, patch) => sb.from("requests").update(patch).eq("id", id).then(must),
    addSticker: row => sb.from("stickers").insert(row).then(must),
    addMessage: row => sb.from("messages").insert(row).then(must),
    updateMessage: (id, patch) => sb.from("messages").update(patch).eq("id", id).then(must),
    delMessage: id => sb.from("messages").delete().eq("id", id).then(must),
    // 알림 서버에 바로 보내 달라고 부탁해요 (테스트 알림, 부탁 알림, 부탁 답장)
    notify: body => fetch(`${cfg.supabaseUrl}/functions/v1/tick`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${cfg.supabaseAnonKey}` },
      body: JSON.stringify(body),
    }).then(r => { if (!r.ok) throw new Error("notify " + r.status); }),
    subscribe(onChange) {
      let t = null;
      const ping = () => { clearTimeout(t); t = setTimeout(onChange, 250); };
      const ch = sb.channel("house");
      for (const table of ["household", "tasks", "logs", "weeks", "requests", "stickers", "messages", "todos", "mealprep"]) ch.on("postgres_changes", { event: "*", schema: "public", table }, ping);
      ch.subscribe();
      document.addEventListener("visibilitychange", () => { if (!document.hidden) ping(); });
    },
  };
}

function localStore(viewer) {
  const KEY = "nd-local-v1";
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { db = null; }
  if (!db) db = { household: seed(), tasks: {}, logs: {}, weeks: {} };
  db.requests = db.requests || {};
  db.stickers = db.stickers || {};
  db.messages = db.messages || {};
  db.todos = db.todos || {};
  db.meal = db.meal || {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
  const ok = v => Promise.resolve(v);
  return {
    kind: "local",
    load: () => ok({ household: db.household, tasks: Object.values(db.tasks), logs: Object.values(db.logs), weeks: Object.values(db.weeks), requests: mineOnly(viewer, Object.values(db.requests), () => false),
      stickers: mineOnly(viewer, Object.values(db.stickers), x => x.from_p === viewer),
      messages: mineOnly(viewer, Object.values(db.messages), m => m.from_p === viewer || m.to_p === viewer),
      todos: isParent(viewer) ? [] : Object.values(db.todos), meal: db.meal }),
    upsertTasks: rows => { rows.forEach(r => { if (!db.tasks[r.id]) db.tasks[r.id] = r; }); save(); return ok(); },
    updateTask: (id, patch) => { if (db.tasks[id]) Object.assign(db.tasks[id], patch); save(); return ok(); },
    putTask: row => { db.tasks[row.id] = row; save(); return ok(); },
    delWeekTodo: wk => { for (const [id, t] of Object.entries(db.tasks)) if (t.week === wk && t.status === "todo") delete db.tasks[id]; save(); return ok(); },
    delTodoFrom: day => { for (const [id, t] of Object.entries(db.tasks)) if (t.day >= day && t.status === "todo") delete db.tasks[id]; save(); return ok(); },
    putTodo: row => { db.todos[row.id] = row; save(); return ok(); },
    saveMeal: data => { db.meal = data; save(); return ok(); },
    delTodo: id => { delete db.todos[id]; save(); return ok(); },
    addLog: row => { db.logs[row.id] = row; save(); return ok(); },
    delLog: id => { delete db.logs[id]; save(); return ok(); },
    saveHousehold: h => { db.household = h; save(); return ok(); },
    setWeek: row => { db.weeks[row.monday] = row; save(); return ok(); },
    publicKey: () => ok(null),
    addRequest: row => { db.requests[row.id] = row; save(); return ok(); },
    updateRequest: (id, patch) => { if (db.requests[id]) Object.assign(db.requests[id], patch); save(); return ok(); },
    addSticker: row => { db.stickers[row.id] = row; save(); return ok(); },
    addMessage: row => { db.messages[row.id] = row; save(); return ok(); },
    updateMessage: (id, patch) => { if (db.messages[id]) Object.assign(db.messages[id], patch); save(); return ok(); },
    delMessage: id => { delete db.messages[id]; save(); return ok(); },
    saveSub: () => ok(), delSub: () => ok(), listSubs: () => ok([]), notify: () => Promise.reject(new Error("local")),
    subscribe() {},
  };
}
