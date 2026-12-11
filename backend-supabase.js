// Talks to the Supabase database set up by supabase.sql.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const POLL_MS = 10000;

export function createBackend(url, key) {
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const watchers = new Set();

  async function fetchState() {
    const [cfg, names] = await Promise.all([
      sb.from("game_config").select("revealed").eq("id", 1).maybeSingle(),
      sb.rpc("ss_submitted_names"),
    ]);
    if (cfg.error) throw cfg.error;
    if (names.error) throw names.error;
    const submitted = (names.data || []).map((x) => (typeof x === "string" ? x : Object.values(x)[0]));
    return { revealed: cfg.data?.revealed === true, submitted };
  }

  async function refresh() {
    try {
      const s = await fetchState();
      watchers.forEach((w) => w.cb(s));
    } catch (err) {
      watchers.forEach((w) => w.errCb?.(err));
    }
  }

  setInterval(refresh, POLL_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });

  return {
    // Calls cb({ revealed, submitted: [names] }) now and whenever it changes.
    watch(cb, errCb) {
      watchers.add({ cb, errCb });
      refresh();
    },

    refresh,

    async submit({ name, santaFor, guesses }) {
      const { error } = await sb.from("submissions").insert({ name, santa_for: santaFor, guesses });
      if (error) {
        if (error.code === "23505") throw Object.assign(new Error("already locked in"), { alreadyLocked: true });
        throw error;
      }
      refresh();
    },

    // Readable only after the reveal (the database returns nothing before then).
    async loadSubmissions() {
      const { data, error } = await sb.from("submissions").select("name, santa_for, guesses");
      if (error) throw error;
      return (data || []).map((r) => ({ name: r.name, santaFor: r.santa_for, guesses: r.guesses }));
    },
  };
}
