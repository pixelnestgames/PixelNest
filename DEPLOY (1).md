# PixelNest Chess Online: integration + deployment

## What is in this package (folder layout matters)

```
pixelnest-site/            <- your GitHub Pages repo (what you already have)
  index.html               MODIFIED  (Pixel Chess text + tall player box on phones)
  chess.html               MODIFIED  (rematch fix + button colour fix)

pixelnest-firebase/        <- a SEPARATE local folder, not the GitHub Pages repo
  firebase.json            new
  firestore.rules          your existing rules, which already contain the chessRooms block (unchanged)
  firestore.indexes.json   new
  functions/
    index.js               MODIFIED  (own-code bug fix)
    chess-core.js          new, unchanged
    package.json           new, unchanged
```
Your upload names (`firestore__12_.rules`, `firestore_indexes.json`, flat `index.js`...) must be renamed to the names above, with the three function files inside `functions/`. Keep the Firebase folder out of the GitHub Pages repo: Pages would publish everything in it.

## Changes made (and why)
1. `chess.html` rematch bug: after "Rematch" the server swaps colours, but the client kept the old colour and board orientation, so each player was stuck as the wrong side. Fixed (1 line in `onRoom`).
2. `chess.html` lobby buttons: "Quick match" and "Private room" were dark text on a dark background (CSS specificity clash). Fixed with one CSS rule.
3. `functions/index.js`: a player typing their OWN room code deleted their own waiting room before the "you created this room" check. Fixed.
4. `index.html`: the Pixel Chess description / "How to play" now mention Play online, and a new optional `tall:true` game flag gives the player box a phone-friendly height when fullscreen is refused (iPhone Safari does not allow fullscreen for an embedded page; the 16:9 box was too short for a board). Only Pixel Chess sets the flag; every other game is untouched. Total: 9 changed lines in index.html.

Nothing else in index.html was touched: login, Google sign-in, profiles, friends, XP, achievements and all other games are as you sent them.

## How it connects (one Firebase config)
`index.html` holds the only config: `window.PN_FIREBASE = {...}` (line ~402). The game page `chess.html` runs inside the site's player iframe, reads `parent.PN_FIREBASE`, and signs in as the same user (same origin, same default Firebase app, same stored login). The site uses the modular SDK and chess uses the compat SDK of the same version (10.12.2) in its own page, so there are no duplicate apps in one page.

## Before online play can work: Firebase must be set up
`index.html` currently has an EMPTY config (`apiKey:''`). Until you fill it, the site runs in test mode and Chess shows "Online play needs your PixelNest account". Everything else in Chess works offline as before.
1. Firebase console: create/choose the project, add a Web app, copy `apiKey, authDomain, projectId, appId` into `window.PN_FIREBASE` in index.html.
2. Authentication: enable Email/Password and Google; add your GitHub Pages domain (e.g. `sunnykumar997399.github.io`) under Authorized domains.
3. Create the Firestore database.
4. Upgrade the project to the **Blaze** plan (needed for Cloud Functions + Cloud Scheduler; light use stays in the free quota).
5. If you restricted the API key by HTTP referrer, allow your site URL (`https://sunnykumar997399.github.io/*`).

## Deploy the backend
```
npm i -g firebase-tools
firebase login
cd pixelnest-firebase
firebase use --add            # pick your project
cd functions && npm install && cd ..
firebase deploy --only firestore:rules,firestore:indexes,functions
```
- **Rules:** `firestore.rules` is your full current rules plus the `chessRooms` block, so deploying it keeps everything. (Or paste it into Firebase console > Firestore > Rules > Publish.) No other rule change is needed.
- **Indexes:** if the CLI asks whether to DELETE indexes that exist in the console but not in the file, answer **No**. (Safer: run `firebase firestore:indexes` first, and merge any indexes it prints that are not in `firestore.indexes.json`.) Index building takes a few minutes; until then lobby lists / history show an index error.
- **Region:** `asia-south1` in both `functions/index.js` and `chess.html` (`REGION`). Change both together if you change it.
- Functions created: `chessCreate, chessJoinCode, chessQuick, chessChallenge, chessAccept, chessCancel, chessMove, chessResign, chessFlag, chessRematch, chessSweep` (the last runs every 2 minutes).

## Deploy the site
1. Replace `index.html` and `chess.html` in your GitHub Pages repo, commit, push.
2. `sw.js` was not in the upload, so I could not check it. If phones keep the old game, bump its cache name (e.g. `pixelnest-v3`) and push.

## Test it with two accounts (two browsers or devices)
Log in on both, open Pixel Chess > Play online: Quick match, Private room + code, challenge a friend, play to checkmate, a timeout (1+0), Resign, Rematch (colours must swap), Menu > Resume.

## What I tested, and how (honestly)
Tested in a headless Chromium with a MOCKED Firebase SDK, running your real `chess.html`, the real `index.html` and the real `functions/index.js` against an in-memory fake database:
- Game engine/clock/result logic: 12 checks pass. Cloud Function handlers (create, code join, quick match, challenge/accept/decline, move, resign, flag, rematch, sweep, auth, bad input): 29 checks pass.
- Two players in the browser at desktop and phone width (390 px): lobby, quick match, private code, wrong code, friend challenge, out-of-turn click, resume after Menu, checkmate, early-resign abort, timeout, promotion chooser, history, rematch colour swap. All pass after the fixes above.
- Real `index.html` signed in (mocked login) > Pixel Chess > Play > online lobby > win: chess reads the site's config once, the "chess-online-win" achievement shows the site toast and is saved to the profile.

## NOT tested (needs you)
- The real Firebase services: real Auth, Firestore, Functions, Cloud Scheduler (the Firebase packages cannot be installed offline here, so the SDK was mocked and `firebase-admin` was faked). First deploy may reveal issues I could not see; try the Firebase emulator first (`firebase emulators:start`).
- Firestore security rules against the chess queries, and the exact composite indexes. I checked them by reading only.
- Login carrying from the site into the chess iframe with the real SDK; real Google sign-in; API-key referrer restrictions.
- Real fullscreen on phones, iPhone Safari, the installed app (PWA), and `sw.js` caching.
- Browsers other than Chromium; sound; real network latency; many players at once.
- I did not open every other game; I changed nothing in them. Email sign-up/log-in screens and the profile page were not exercised.

## Not included
Draw offers, spectating, ratings, App Check, per-user rate limits. The online-win achievement is a client message (like your other games), so real XP trust still needs a server step.
