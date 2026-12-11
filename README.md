# 🎅 Secret Santa Guessing Game

A static site for GitHub Pages. Each player:

1. Picks their name.
2. Says who they are Secret Santa for.
3. Guesses who the Secret Santa is for everyone else, including themselves. They skip the person they're gifting, because they already know that one.
4. Locks in. Answers can't be changed after that.

Everything stays hidden until the host reveals it. Then the site shows the leaderboard, who gifted whom, and everyone's guesses. The player with the most correct guesses wins.

GitHub Pages can't store data, so the answers go into a free **Supabase** database. Privacy is enforced by the database rules in `supabase.sql`, not by hiding things in the page. Nobody can read the answers early, even with the browser's dev tools.

## Files

| File | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The site |
| `config.js` | Supabase project address and public key, and the player list |
| `backend-supabase.js` | Reads and writes the Supabase database |
| `supabase.sql` | Database setup: tables and security rules |
| `demo.js` | Local test mode (see below) |

## Try it locally

```
python -m http.server 8000
```

Open <http://localhost:8000/>. This uses the real database. To test without touching real entries, open <http://localhost:8000/?demo>. Demo mode saves data only in your browser, and a yellow bar has buttons to auto-fill the remaining players, reveal or hide the results, and reset everything.

## Setup

### 1. Supabase (one time)
1. At <https://supabase.com/dashboard>, create a **New project** on the Free plan.
2. Open **SQL Editor → New query**, paste in all of `supabase.sql`, and click **Run**.
3. From **Project Settings → API Keys**, copy the **Project URL** and the **publishable key** into `config.js`. Never use the secret or `service_role` key in the site.

### 2. GitHub Pages
1. In the repository, go to **Settings → Pages**. Choose **Deploy from a branch**, then branch `main`, folder `/ (root)`, and click **Save**.
2. After a minute the site is live at `https://<your-username>.github.io/secret-santa/`. Share that link.

## Running the game

- **Who has played:** the status bar shows who has locked in, without their answers. It refreshes every 10 seconds.
- **Reveal:** in Supabase, go to **Table Editor → game_config** and change `revealed` to `true`. Open pages switch to the results within about 10 seconds. After the reveal, nobody can submit any more.
- **Hide again:** set `revealed` back to `false`.
- **Fix a mistake** (someone submitted the wrong answers, or entered under someone else's name): in **Table Editor → submissions**, delete that player's row. They can then submit again.

## Rules the database enforces
- A player can't guess for the person they're Secret Santa for.
- Nobody can be guessed as their own Santa, and no giver can be picked twice. Each person gives exactly one gift.
- Each player gets one entry. It can't be changed or deleted from the site.
- Entries can't be read until `revealed` is `true`.
- The answer key comes from what each player says they're Secret Santa for.

## Things to know
- **Honor system on names.** There are no logins, so someone could submit under another player's name. If that happens, use the "Fix a mistake" steps above.
- **The host can peek.** Whoever owns the Supabase project can see entries in the Table Editor. If the host is also playing, don't open `submissions` before the reveal 🙂
- **Free projects pause** after about a week with no visitors. If the site says "Couldn't connect", open the Supabase dashboard and click **Restore project**.
- **Changing players:** edit the list in **both** `config.js` and `ss_players()` in `supabase.sql`. To update an existing database, run just the `create or replace function public.ss_players()` part again in the SQL Editor.
