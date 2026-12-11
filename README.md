# 🎅 Secret Santa Guessing Game

A static site for GitHub Pages. Each player:

1. Picks their name.
2. Says who they are Secret Santa for.
3. Guesses who the Secret Santa is for everyone else, including themselves. They skip the person they're gifting, because they already know that one.
4. Locks in. Answers can't be changed after that.

Everything stays hidden until the host reveals it. Then the site shows the leaderboard, who gifted whom, and everyone's guesses. The player with the most correct guesses wins.

GitHub Pages can't store data, so the answers go into a free **Firebase Firestore** database. Privacy is enforced by `firestore.rules` on Google's servers, not by hiding things in the page. Nobody can read the answers early, even with the browser's dev tools.

## Files

| File | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The site |
| `config.js` | Your Firebase settings and the player list |
| `firestore.rules` | Database security rules: private until reveal, write-once |
| `demo.js` | Local test mode (see below) |

## Try it locally first

```
python -m http.server 8000
```

Open <http://localhost:8000/>. While `config.js` still has the `PASTE_…` placeholders, the site runs in **demo mode**. Data is saved only in your browser, and a yellow bar has buttons to auto-fill the remaining players, reveal or hide the results, and reset everything.

## Setup (about 10 minutes, free)

### 1. Firebase
1. Go to <https://console.firebase.google.com>, click **Add project**, and give it any name. You can turn Google Analytics off.
2. Go to **Build → Firestore Database → Create database**. Choose **production mode** and any location.
3. Open the **Rules** tab. Replace everything with the contents of `firestore.rules`, then click **Publish**.
4. Open the **Data** tab and click **Start collection**:
   - Collection ID: `config`
   - Document ID: `game`
   - Field: `revealed`, type **boolean**, value **false**
5. Click **⚙ Project settings → General → Your apps → Web (`</>`)** and register an app. You don't need Firebase Hosting. Copy the `firebaseConfig` values into `config.js`.

### 2. GitHub Pages
1. Create a new **public** repository on GitHub, for example `secret-santa`.
2. Upload all the files in this folder (**Add file → Upload files**), or push them with git.
3. Go to **Settings → Pages → Build and deployment**. Choose **Deploy from a branch**, then branch `main`, folder `/ (root)`, and click **Save**.
4. After a minute your site is live at `https://<your-username>.github.io/secret-santa/`. Share that link.

## Running the game

- **Who has played:** the status bar at the top shows who has locked in. It never shows their answers.
- **Reveal:** in Firestore **Data**, open `config/game` and change `revealed` to `true`. Every open page updates by itself. After the reveal, nobody can submit any more.
- **Hide again:** set `revealed` back to `false`.
- **Fix a mistake** (someone submitted the wrong answers, or entered under someone else's name): in Firestore **Data**, delete that player's document in both `submissions` and `submitted`. They can then submit again.

## Rules the site enforces
- A player can't guess for the person they're Secret Santa for.
- Nobody can be guessed as their own Santa, and no giver can be picked twice. Each person gives exactly one gift.
- Once a player locks in, their answers can't be changed, either from the site or by calling the database directly.
- The answer key comes from what each player says they're Secret Santa for.

## Things to know
- **Honor system on names.** There are no logins, so someone could submit under another player's name. If that happens, use the "Fix a mistake" steps above.
- **The host can peek.** Whoever owns the Firebase project can see entries in the Firebase console. If the host is also playing, don't open the `submissions` collection before the reveal 🙂
- **Changing players:** edit the list in **both** `config.js` and `firestore.rules`, then publish the rules again.
