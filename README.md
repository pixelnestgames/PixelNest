# Gaming statistics: how the data is collected
All numbers are real (nothing random or fake):
- Games played: counted each time a signed-in user presses Play.
- Playtime: seconds counted while a game is open in the player and the browser tab is visible.
- Most played game / Recently played / Activity chart: derived from the above.
- Achievements: the site badges the user has unlocked, plus achievements reported by games.
- High scores / Games completed: reported by the games themselves. A game must send:
    parent.postMessage({pixelnest:true, type:'score', score:1234}, '*');
    parent.postMessage({pixelnest:true, type:'complete', level:'3'}, '*');   // level optional
    parent.postMessage({pixelnest:true, type:'achievement', id:'first-flip'}, '*');
  Until a game sends these, those sections honestly show an empty state.
Deploy: set PN_FIREBASE in index.html, publish firestore.rules in the Firebase console.

# Level & XP system
- XP is never added directly. It is recomputed from verified data (active play time, game-reported results, unlocked achievements) and every source has a unique id (for example `min:2026-12-05`, `done:chaos:3`, `ach:first`). The amount paid for each id is stored, so repeating an action cannot pay twice and XP can only grow.
- Game-based XP needs 60 s of verified active play in that game (tab visible, counted in steps of at most 15 s). Play-time XP is capped at 60 a day. Only messages coming from the open game frame are accepted.
- Level n needs 50*n*(n-1) total XP (max level 50). Milestone rewards: themes at levels 5, 10, 20, extra badge slots at 8 and 15, golden avatar ring at 25.
- Limit: this is a browser-only site, so a user with developer tools can still edit their own saved data. firestore.rules checks the fields and that XP never decreases, but fully cheat-proof XP needs a server (for example a Cloud Function) that validates play sessions.

# Social system (friends, follows, public profiles, privacy)
- Pages: `#/friends` (Friends, Requests, Find players, Following) and `#/player/<id>` (public profile). Own profile has a "Friends & followers" card and a Privacy tab in Customize profile.
- Data (Firestore): `public/{uid}` basic card, `detail/{uid}` full public profile, `friendships/{uidA_uidB}`, `follows/{follower_followee}`. Private data stays in `profiles/{uid}`.
- Privacy: Public (searchable), Friends only, Private (hidden from search, cannot be followed, shows no online status). Toggles for stats, achievements, friend count, friends list (off by default) and "allow friend requests". "Appear offline" hides online status. Level and title appear on the basic card only for Public profiles. Friends with a Private profile are never listed on someone else's page.
- Online = heartbeat in the last 2.5 minutes. Friend counts on other players' profiles refresh when that player next opens the site.
- Without Firebase the site runs in test mode: the same code uses this browser's storage, so "other players" are other accounts created in the same browser. Real cross-device friends need Firebase and the published `firestore.rules`.

# Firestore rules (one combined file: firestore.rules)
`firestore.rules` replaces the older, shorter version (which only protected `profiles/{uid}`). It covers everything in one place:
- `profiles/{uid}`: owner-only read and write, size limit, only the fields the site writes, known themes only, XP can never decrease, no deletes.
- `public/{uid}` and `detail/{uid}`: public card and full public profile, written only by the owner. `detail` is readable according to the owner's privacy setting (public, friends only, private).
- `friendships/{uidA_uidB}`: only the two players can read; only the receiver can accept; either can reject, cancel or remove.
- `follows/{follower_followee}`: only the follower creates or deletes; private profiles cannot be followed.
- `profiles/{uid}` also accepts `tl` (timeline events, max 800), `tlb` and `name` (checked type and size).
- `detail/{uid}` also accepts `tl` (max 40 events) and `tlc` (max 5 categories).
- `security/{uid}`: login sessions and the account-deletion request. Owner-only read and write, checked shape and size, no deletes.
- `public/{uid}` can only be listed for Public (searchable) cards, so Private and Friends-only players cannot be enumerated.
- Everything else is denied.
Not tested against a live Firebase project (needs your project; test in the Rules Playground or the Firebase emulator before going live).

# Profile privacy & security (profile page > Security & account, and Customize profile > Privacy)
- Change password: asks for the current password, needs 8+ characters with a letter and a number, then signs your other devices out. Google accounts have no password here (managed by Google).
- Active sessions: each browser/device that logs in is listed (device name and last-active time only; no IP address). "Sign out" ends one device, "Sign out all other devices" ends the rest. A device whose session was ended is logged out within about a minute.
- Account deletion request: needs the password (or just the word DELETE for Google accounts). The profile is hidden at once (private, unsearchable, no requests) and other devices are signed out. It is kept for 14 days and can be cancelled. In test mode the account is erased automatically after 14 days.
- Account information: the email is masked until you tap Show. Email, password data and sessions are never written to `public/` or `detail/`. In test mode, new passwords are stored salted (PBKDF2); older accounts are upgraded the next time they log in.
- Firestore: add the one-time composite index that Firebase asks for the first time someone searches by name (collection `public`, fields `searchable` ascending then `nameKey` ascending). The console shows a link in the browser error message; search by User ID needs no index.
- Limits to know about:
  - Ending a session is enforced by the site (each device checks every minute). Firebase Auth cannot list or revoke other devices from the browser, so a copied login token keeps working until it expires. Instant revocation needs a server (Firebase Admin SDK `revokeRefreshTokens`).
  - Firebase mode: the deletion request is only recorded. Erasing the Auth user and the documents after 14 days needs a server job (for example a scheduled Cloud Function). The profile stays hidden until then.
  - The friends-list filter that hides Private friends runs in the viewer's browser, not in the rules.
  - `firestore.rules` and the Firebase code paths were not run against a live Firebase project or the emulator. Test in the Rules Playground before going live. Everything else was tested in test mode.

# Gaming activity timeline (profile page > "Gaming activity timeline")
- One event log, no second system: `profiles/{uid}.tl` stores events as they really happen; achievement unlock dates (`unl`, `achAt`), reward dates (`rw`), last-played dates (`last`) and the join date are read from the records the site already keeps and merged in by id. Newest first, grouped by day, with filters (All / Games / Achievements / Level-ups / Milestones / Account) and "Show more".
- Event kinds: `play` (one entry per game per day with a count), `ach`, `lvl` (one per level reached), `mile` (completed games or levels, new high scores, 50/100/250/500/1000 total plays, 2/10/25/50/100 hours, 3 and all games tried), `acct` (joined, sign-in, password change, profile update, privacy change, deletion request or cancel).
- Accounts created before the timeline existed: milestones they had already reached are remembered without a date (`tlb` flag, entries with `ts:0`) and are never shown, so no date is invented. Dated records that already existed (unlocks, rewards, last played, join date) appear normally.
- Visibility: Customize profile > Privacy > "Activity timeline: what others can see" has one switch per kind (account activity is off by default). Games and milestones also need "Show my gaming statistics" on; achievements need "Show my achievements" on. Sign-ins, password changes, privacy changes and deletion requests are never published. The owner always sees everything, with an "Only you" label on private entries. Other players see up to 30 shared events in `detail/{uid}.tl` and the enabled kinds in `detail/{uid}.tlc`; changes reach other players on the next publish (profile save, or within 45 s).
- Safety fixes made at the same time (Firebase mode): the site no longer writes the profile or publishes the public card before the saved profile has been loaded (a failed load could otherwise overwrite saved data or publish a Private profile as Public); the display name is also kept in the saved profile; Google sign-in falls back to redirect when the pop-up is blocked or unsupported (installed app); clear messages for unauthorized domain / sign-in method disabled.
- Limits: category filtering happens in the owner's browser when the public copy is written, not in the rules. Firestore rules were not run against the emulator or a live project; only desk-checked. Test in the Rules Playground before going live. If the site uses a service worker that caches index.html, users may need one reload to get the new version.

# Phase 2 audit and hardening (December 2026)
Scope: the files provided were `index.html`, `sw.js`, `manifest.json`, `firestore.rules` and this README. The five game files, icons and thumbnails were NOT provided, so they were not reviewed. Nothing was run in a browser or against a live Firebase project or the emulator.

## Changed
- Untrusted data: everything read from another player's `public/` and `detail/` documents is coerced field by field (`cleanCard`, `cleanDet`, `cleanEv`) before it is shown. Titles are derived from the level, not taken from the document.
- Images from other players (avatars, banners, photos) are filtered by `safeSrc()`: only embedded PNG/JPEG/WebP (`data:image/...;base64`) or Google profile photos (`https://*.googleusercontent.com/`) are shown. Outside URLs, SVG and `javascript:` are dropped, so a player cannot use an image URL to see the IP address of people viewing their profile.
- Game messages: accepted only from the open game frame and the same origin, at most 40 per minute, score capped at 1e12, achievement ids limited to letters, numbers, spaces and `. : _ -`, and `achAt` pruned so a game cannot grow the profile without limit. The game iframe sends no referrer.
- Router no longer crashes on a malformed URL hash. Sign-up needs 8+ characters with a letter and a number (log-in unchanged, old accounts still work).
- `firestore.rules` (this version replaces the shorter one):
  - `theme` accepts `gold` (Royal Gold was selectable but rejected by the old rules, which blocked every profile save).
  - `public/` and `detail/` have a field whitelist and type/size checks (`validCard`, `validDetail`).
  - `ts` must be a number on friendships and follows.
  - `detail.cover` now accepts a number or a string up to 90,000 characters. The previous check allowed numbers only, which would have rejected uploaded banner images. Check this in the Rules Playground.
- Performance: the XP/achievement pass runs at most every 15 s during play (was every 5 s); identical profile writes are skipped; search input is debounced; thumbnails decode async.
- `window.PN_CONTACT_EMAIL` (empty by default) shows a contact line on About; the old "add your email in index.html" text no longer shows to visitors.
- `sw.js`: cache name changed to `pixelnest-v2` so devices fetch the new version. Otherwise unchanged (network first, cache as offline backup).
- `manifest.json`: unchanged.

## Verified
- The JavaScript in `index.html` and `sw.js` has no syntax errors (`node --check`) in the version I checked.
- `safeSrc()` blocks an outside URL, `javascript:` and SVG data, and allows PNG data and Google photo URLs (small script test).

## Not verified
- Login, Google sign-in, friends, privacy settings, statistics, the five games and app install were not tested on desktop or mobile.
- `firestore.rules` and the Firebase code paths have not been run in the Rules Playground or the emulator. Test before going live.
- Real Google account photos should be checked once, to confirm the photo filter does not hide them.

## Known issues (not fixed)
- Any signed-in player can read all `follows` documents (who follows whom). Restricting this would break follower counts on other players' profiles.
- Rules only check that XP entries are not removed, not that amounts stay the same or grow.
- Games run on the same origin, so any game page can send fake scores or achievements. Trusted XP needs a server (for example a Cloud Function).
- No Content Security Policy yet; it must be tested against the Firebase and Google sign-in scripts before adding.
- Account erasure after 14 days and revoking other devices' logins need a server job.
- Not reviewed: game loading speed, image optimization, CSS and JavaScript size, mobile layout.

## Next steps
1. Add the five game files and icons to the project and review them.
2. Put your Firebase config in a test project, run the rules in the emulator, and check sign-in and friends.
3. Add a Cloud Function that validates play sessions and handles account deletion.
