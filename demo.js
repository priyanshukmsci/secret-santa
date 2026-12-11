// Local demo backend: mimics the small part of the Firestore API that app.js uses,
// storing data in localStorage. Enforces the same lock / privacy rules as firestore.rules.
// Used automatically when config.js still has placeholder values, or with ?demo in the URL.
import { PLAYERS } from "./config.js";

const KEY = "ssg-demo-db";
const listeners = new Set();

const load = () => JSON.parse(localStorage.getItem(KEY) || '{"config":{"game":{"revealed":false}},"submissions":{},"submitted":{}}');
const save = (data) => { localStorage.setItem(KEY, JSON.stringify(data)); notify(); };
const notify = () => listeners.forEach((fn) => fn());
window.addEventListener("storage", (e) => { if (e.key === KEY) notify(); }); // sync across tabs

const revealed = (data) => data.config?.game?.revealed === true;
const docSnap = (id, value) => ({ id, exists: () => value !== undefined, data: () => value });
const collSnap = (coll) => ({ docs: Object.entries(coll || {}).map(([id, v]) => docSnap(id, v)) });
const denied = () => Object.assign(new Error("permission-denied (demo rules)"), { code: "permission-denied" });

function snapshotFor(ref) {
  const data = load();
  if (ref.type === "doc") {
    if (ref.coll === "submissions" && !revealed(data)) throw denied();
    return docSnap(ref.id, data[ref.coll]?.[ref.id]);
  }
  if (ref.coll === "submissions" && !revealed(data)) throw denied();
  return collSnap(data[ref.coll]);
}

export const fs = {
  getFirestore: () => ({}),
  doc: (_db, coll, id) => ({ type: "doc", coll, id }),
  collection: (_db, coll) => ({ type: "coll", coll }),
  serverTimestamp: () => new Date().toISOString(),
  onSnapshot(ref, cb, errCb) {
    const fire = () => { try { cb(snapshotFor(ref)); } catch (e) { errCb?.(e); } };
    listeners.add(fire);
    queueMicrotask(fire);
    return () => listeners.delete(fire);
  },
  async getDocs(ref) { return snapshotFor(ref); },
  writeBatch() {
    const ops = [];
    return {
      set: (ref, value) => ops.push([ref, value]),
      async commit() {
        await new Promise((r) => setTimeout(r, 300)); // feel like a network call
        const data = load();
        for (const [ref] of ops) {
          if (revealed(data)) throw denied();
          if (data[ref.coll]?.[ref.id] !== undefined) throw denied(); // create-only = locked
        }
        for (const [ref, value] of ops) (data[ref.coll] ||= {})[ref.id] = value;
        save(data);
      },
    };
  },
};

// ---------- demo controls (stand in for the host's Firebase console) ----------
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function autofill() {
  const data = load();
  if (revealed(data)) return alert("Hide results first.");
  const subs = data.submissions;
  const takenRecipients = new Set(Object.values(subs).map((s) => s.santaFor));
  const givers = PLAYERS.filter((p) => !subs[p]);
  const openRecipients = PLAYERS.filter((p) => !takenRecipients.has(p));

  let assign = null;
  for (let tries = 0; tries < 5000 && !assign; tries++) {
    const r = shuffle(openRecipients);
    if (givers.every((g, i) => g !== r[i])) assign = Object.fromEntries(givers.map((g, i) => [g, r[i]]));
  }
  if (!assign) return alert("Couldn't build a valid assignment from the existing entries. Reset and try again.");

  for (const g of givers) {
    const keys = PLAYERS.filter((p) => p !== assign[g]);
    const pool = PLAYERS.filter((p) => p !== g);
    let vals;
    do { vals = shuffle(pool); } while (keys.some((k, i) => k === vals[i]));
    const guesses = Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
    subs[g] = { name: g, santaFor: assign[g], guesses, submittedAt: new Date().toISOString() };
    data.submitted[g] = { at: new Date().toISOString() };
  }
  save(data);
}

export function mountDemoBar() {
  const bar = document.createElement("div");
  bar.className = "demo-bar";
  const btn = (label, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.onclick = fn; return b; };
  const setReveal = (v) => { const d = load(); d.config.game.revealed = v; save(d); };
  bar.append(
    Object.assign(document.createElement("strong"), { textContent: "🧪 Demo mode, saved in this browser only" }),
    btn("Auto-fill remaining players", autofill),
    btn("Reveal results", () => setReveal(true)),
    btn("Hide results", () => setReveal(false)),
    btn("Reset everything", () => {
      if (!confirm("Wipe all demo entries?")) return;
      ["ssg-demo-db", "ssg-demo-db-v2", "ssg-demo-user", "ssg-locked-as"].forEach((k) => localStorage.removeItem(k));
      location.reload();
    }),
  );
  document.body.prepend(bar);
}
