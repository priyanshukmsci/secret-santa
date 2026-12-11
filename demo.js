// Local demo backend: same interface as backend-supabase.js, but stores data in localStorage.
// Enforces the same rules (one locked entry per player, hidden until reveal).
// Used automatically when config.js has no Supabase URL, or with ?demo in the URL.
import { PLAYERS } from "./config.js";

const KEY = "ssg-demo-db";
const listeners = new Set();

const load = () => {
  const d = JSON.parse(localStorage.getItem(KEY) || "{}");
  d.config ||= { game: { revealed: false } };
  d.submissions ||= {};
  return d;
};
const save = (data) => { localStorage.setItem(KEY, JSON.stringify(data)); notify(); };
const notify = () => listeners.forEach((fn) => fn());
window.addEventListener("storage", (e) => { if (e.key === KEY) notify(); }); // sync across tabs

const revealed = (data) => data.config?.game?.revealed === true;
const delay = () => new Promise((r) => setTimeout(r, 300)); // feel like a network call

export function createDemoBackend() {
  return {
    watch(cb) {
      const fire = () => { const d = load(); cb({ revealed: revealed(d), submitted: Object.keys(d.submissions) }); };
      listeners.add(fire);
      queueMicrotask(fire);
    },
    refresh: notify,
    async submit({ name, santaFor, guesses }) {
      await delay();
      const d = load();
      if (revealed(d)) throw new Error("game closed");
      if (d.submissions[name]) throw Object.assign(new Error("already locked in"), { alreadyLocked: true });
      d.submissions[name] = { name, santaFor, guesses, submittedAt: new Date().toISOString() };
      save(d);
    },
    async loadSubmissions() {
      await delay();
      const d = load();
      return revealed(d) ? Object.values(d.submissions) : [];
    },
  };
}

// ---------- demo controls (stand in for the host's Supabase dashboard) ----------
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
