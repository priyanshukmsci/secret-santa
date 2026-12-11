import { firebaseConfig, PLAYERS } from "./config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2";
const LS_KEY = "ssg-locked-as";

const $app = document.getElementById("app");
const $status = document.getElementById("status");

const state = {
  revealed: false,
  submitted: new Set(),
  lockedAs: localStorage.getItem(LS_KEY),
};
const refs = { nameSel: null };
let fs, db;

// ---------- tiny DOM helper (always uses textContent, never innerHTML) ----------
function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (v === true) n.setAttribute(k, "");
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c != null && c !== false) n.append(c instanceof Node ? c : String(c));
  }
  return n;
}
const options = (list, placeholder) => [
  el("option", { value: "" }, placeholder),
  ...list.map((p) => el("option", { value: p }, p)),
];
const byPlayerOrder = (a, b) => PLAYERS.indexOf(a) - PLAYERS.indexOf(b);

// ---------- boot ----------
main();

async function main() {
  const notConfigured = !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith("PASTE");
  const demo = notConfigured || new URLSearchParams(location.search).has("demo");

  if (demo) {
    // Local test mode: fake database in localStorage (see demo.js)
    const mod = await import("./demo.js");
    fs = mod.fs;
    db = fs.getFirestore();
    mod.mountDemoBar();
  } else {
    const [{ initializeApp }, firestore] = await Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-firestore.js`),
    ]);
    fs = firestore;
    db = fs.getFirestore(initializeApp(firebaseConfig));
  }

  let configReady = false;
  let submittedReady = false;

  fs.onSnapshot(fs.doc(db, "config", "game"), (snap) => {
    const revealed = snap.exists() && snap.data().revealed === true;
    const changed = revealed !== state.revealed || !configReady;
    state.revealed = revealed;
    configReady = true;
    updateStatus();
    if (changed && submittedReady) render();
  }, showLoadError);

  fs.onSnapshot(fs.collection(db, "submitted"), (snap) => {
    state.submitted = new Set(snap.docs.map((d) => d.id));
    const first = !submittedReady;
    submittedReady = true;
    updateStatus();
    syncLockedNames();
    if (first && configReady) render();
  }, showLoadError);
}

function showLoadError(err) {
  console.error(err);
  $app.replaceChildren(
    el("h2", {}, "Couldn't connect"),
    el("p", {}, "Check config.js and that the Firestore rules are published."),
  );
}

function render() {
  if (state.revealed) loadResults();
  else if (state.lockedAs && state.submitted.has(state.lockedAs)) renderLocked(state.lockedAs);
  else renderForm();
}

// ---------- status bar ----------
function updateStatus() {
  const n = state.submitted.size;
  $status.replaceChildren(
    el("div", { class: "count" },
      state.revealed ? "🎉 Results are out!" : `🔒 ${n} / ${PLAYERS.length} locked in`),
    el("div", { class: "chips" },
      PLAYERS.map((p) => el("span", { class: "chip" + (state.submitted.has(p) ? " done" : "") },
        state.submitted.has(p) ? `✓ ${p}` : p))),
  );
}

function syncLockedNames() {
  if (!refs.nameSel || !refs.nameSel.isConnected) return;
  for (const opt of refs.nameSel.options) {
    if (!opt.value) continue;
    const locked = state.submitted.has(opt.value);
    opt.disabled = locked;
    opt.textContent = locked ? `${opt.value} 🔒 already locked in` : opt.value;
  }
}

// ---------- entry form ----------
function renderForm() {
  const nameSel = el("select", { id: "me", required: true }, options(PLAYERS, "— choose your name —"));
  const forSel = el("select", { id: "for", required: true, disabled: true }, options([], "— pick your name first —"));
  const grid = el("div", { class: "grid" });
  const guessArea = el("div", { hidden: true },
    el("h3", {}, "Your guesses"),
    el("p", { class: "hint" },
      "For each person, guess who their Secret Santa is. Each person gives exactly one gift, so you can't pick the same giver twice. You don't guess for the person you're gifting, because you already know that one."),
    grid,
  );
  const err = el("p", { class: "error", role: "alert" });
  const btn = el("button", { type: "submit", disabled: true }, "🔒 Lock in my answers");

  refs.nameSel = nameSel;
  syncLockedNames();

  nameSel.addEventListener("change", () => {
    const me = nameSel.value;
    forSel.replaceChildren(...options(PLAYERS.filter((p) => p !== me), me ? "— choose —" : "— pick your name first —"));
    forSel.disabled = !me;
    buildGrid();
  });
  forSel.addEventListener("change", buildGrid);

  function buildGrid() {
    const me = nameSel.value;
    const santaFor = forSel.value;
    err.textContent = "";
    grid.replaceChildren();
    const ready = Boolean(me && santaFor);
    guessArea.hidden = !ready;
    btn.disabled = !ready;
    if (!ready) return;

    // You guess for yourself (who is MY santa?) and everyone else, except the person you gift.
    const recipients = [me, ...PLAYERS.filter((p) => p !== me && p !== santaFor)];
    for (const r of recipients) {
      const isMe = r === me;
      const sel = el("select", { "data-recipient": r, required: true },
        options(PLAYERS.filter((g) => g !== me && g !== r), "— guess —"));
      sel.addEventListener("change", markDupes);
      grid.append(el("label", { class: "guess" + (isMe ? " me" : "") },
        el("span", {}, isMe ? "🎁 Who is YOUR Secret Santa?" : `Who is ${r}'s Secret Santa?`),
        sel));
    }
  }

  function markDupes() {
    const sels = [...grid.querySelectorAll("select")];
    const counts = {};
    for (const s of sels) if (s.value) counts[s.value] = (counts[s.value] || 0) + 1;
    let dup = false;
    for (const s of sels) {
      const isDup = s.value && counts[s.value] > 1;
      s.classList.toggle("dup", Boolean(isDup));
      dup ||= Boolean(isDup);
    }
    err.textContent = dup ? "You've picked the same person as Santa more than once (highlighted)." : "";
    return dup;
  }

  const form = el("form", { novalidate: true },
    el("h2", {}, "Enter your answers"),
    el("label", { class: "field" }, el("span", {}, "Who are you?"), nameSel),
    el("label", { class: "field" }, el("span", {}, "Who are you Secret Santa for?"), forSel),
    guessArea,
    err,
    btn,
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const me = nameSel.value;
    const santaFor = forSel.value;
    const sels = [...grid.querySelectorAll("select")];

    if (!me || !santaFor) return void (err.textContent = "Pick your name and who you're gifting.");
    if (sels.some((s) => !s.value)) return void (err.textContent = "Make a guess for everyone.");
    if (markDupes()) return;
    if (state.submitted.has(me)) return void (err.textContent = `${me} has already locked in.`);
    if (!confirm(`Lock in as ${me}?\n\nYou won't be able to change your answers afterwards.`)) return;

    const guesses = Object.fromEntries(sels.map((s) => [s.dataset.recipient, s.value]));
    btn.disabled = true;
    btn.textContent = "Locking in…";
    try {
      const batch = fs.writeBatch(db);
      batch.set(fs.doc(db, "submissions", me), { name: me, santaFor, guesses, submittedAt: fs.serverTimestamp() });
      batch.set(fs.doc(db, "submitted", me), { at: fs.serverTimestamp() });
      await batch.commit();
      localStorage.setItem(LS_KEY, me);
      state.lockedAs = me;
      renderLocked(me);
    } catch (ex) {
      console.error(ex);
      err.textContent = state.submitted.has(me)
        ? `${me} has already locked in.`
        : "Couldn't save. The game may be closed, or you can try again.";
      btn.disabled = false;
      btn.textContent = "🔒 Lock in my answers";
    }
  });

  $app.replaceChildren(form);
}

function renderLocked(me) {
  const other = el("button", { class: "link", type: "button" }, "Someone else using this device? Enter answers for another player");
  other.addEventListener("click", () => {
    localStorage.removeItem(LS_KEY);
    state.lockedAs = null;
    renderForm();
  });
  $app.replaceChildren(el("div", { class: "locked" },
    el("div", { class: "big" }, "🎁"),
    el("h2", {}, `You're locked in, ${me}!`),
    el("p", { class: "muted" }, "Your answers are sealed. Come back to this page after the host reveals the results."),
    other,
  ));
}

// ---------- results ----------
async function loadResults() {
  $app.replaceChildren(el("p", { class: "muted" }, "Opening the envelopes… ✉️"));
  try {
    const snap = await fs.getDocs(fs.collection(db, "submissions"));
    renderResults(snap.docs.map((d) => d.data()).filter((s) => PLAYERS.includes(s.name)));
  } catch (ex) {
    console.error(ex);
    $app.replaceChildren(el("p", { class: "error" }, "Couldn't load results. Try refreshing."));
  }
}

function renderResults(subs) {
  // Answer key built from what everyone said they were Santa for: receiver -> giver
  const santaOf = {};
  const conflicts = new Set();
  for (const s of subs) {
    if (santaOf[s.santaFor]) conflicts.add(s.santaFor);
    santaOf[s.santaFor] = s.name;
  }

  const scored = subs.map((s) => {
    let correct = 0;
    let possible = 0;
    const rows = Object.entries(s.guesses || {})
      .sort(([a], [b]) => byPlayerOrder(a, b))
      .map(([r, g]) => {
        const actual = santaOf[r];
        if (actual) possible++;
        const ok = Boolean(actual) && actual === g;
        if (ok) correct++;
        return { r, g, actual, ok };
      });
    return { name: s.name, correct, possible, rows };
  }).sort((a, b) => b.correct - a.correct || byPlayerOrder(a.name, b.name));

  const top = scored[0]?.correct ?? 0;
  const winners = scored.filter((s) => s.correct === top && top > 0).map((s) => s.name);
  const missing = PLAYERS.filter((p) => !subs.some((s) => s.name === p));

  const banner = winners.length
    ? el("div", { class: "winner" },
        el("span", { class: "big" }, "🏆"),
        winners.length === 1
          ? `${winners[0]} wins with ${top} correct guess${top === 1 ? "" : "es"}!`
          : `It's a tie! ${winners.join(" & ")} with ${top} correct each!`)
    : el("div", { class: "winner" }, "No correct guesses this year 🙈");

  const board = el("table", { class: "board" },
    el("thead", {}, el("tr", {}, el("th", {}, "#"), el("th", {}, "Player"), el("th", {}, "Correct"))),
    el("tbody", {}, scored.map((s) => el("tr", { class: winners.includes(s.name) ? "win" : "" },
      el("td", {}, 1 + scored.filter((o) => o.correct > s.correct).length),
      el("td", {}, s.name),
      el("td", {}, `${s.correct} / ${s.possible}`)))));

  const details = scored.map((s) => el("details", { class: "who" },
    el("summary", {}, `${s.name}'s guesses (${s.correct} correct)`),
    el("ul", {}, s.rows.map((row) => el("li", { class: row.ok ? "ok" : "bad" },
      `${row.ok ? "✅" : row.actual ? "❌" : "❔"} ${row.r === s.name ? "Own Santa" : `${row.r}'s Santa`}: guessed ${row.g}`
      + (row.actual && !row.ok ? ` (actually ${row.actual})` : "")
      + (!row.actual ? " (unknown)" : "")))),
  ));

  const key = el("ul", { class: "key" },
    subs.slice().sort((a, b) => byPlayerOrder(a.name, b.name))
      .map((s) => el("li", {}, el("b", {}, s.name), " 🎁 → ", el("b", {}, s.santaFor))));

  $app.replaceChildren(
    banner,
    el("h2", {}, "Leaderboard"),
    board,
    conflicts.size ? el("p", { class: "warn" },
      `Heads up: more than one person said they were Santa for ${[...conflicts].join(", ")}. Scores for those may be off.`) : null,
    missing.length ? el("p", { class: "muted" }, `Didn't enter: ${missing.join(", ")}. Guesses about who they gifted can't be scored.`) : null,
    el("h2", {}, "Who gifted whom"),
    key,
    el("h2", {}, "Everyone's guesses"),
    details,
  );
}
