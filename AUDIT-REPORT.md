# PixelNest Phase 2: audit report

## What was and was not reviewed
Reviewed: `index.html` (all 1,588 lines), `firestore.rules`, `README-status.md`.
**Not provided, so NOT reviewed or tested:** the five game files, `manifest.json`, `sw.js`, icons. The PWA install and the games' own code could not be checked; only the site's handling of their messages was.
**Not testable here:** the uploaded `index.html` has an empty `PN_FIREBASE` config, and there is no Firebase project or emulator in this environment. All Firebase Auth / Google sign-in / Firestore paths and the rules are desk-checked only.
Backups of the three original files were saved before editing (`/home/claude/backup`, not part of the deliverables; your uploads are the originals).

## Security issues found
| # | Severity | Issue | Status |
|---|---|---|---|
| 1 | High | Stored XSS. Another player's `level` (and `det.level`, `ach.n`) were inserted into the page unescaped, and the rules did not check types, so anyone could write HTML into their own card and have it run in friends'/searchers' browsers. **Reproduced** on the original: script ran from the Find-players list. | Fixed (client sanitising, plus type checks in rules) and re-tested: no execution |
| 2 | Medium | Crafted profile data could crash viewers' pages (non-string name, out-of-range timestamp, level 0). | Fixed by the same sanitising |
| 3 | Medium | Other players' avatar/banner could be any URL, which leaks viewers' IPs to a third party. | Fixed: only data-image or Google photo URLs are shown |
| 4 | Medium | Game messages: no origin check, no rate limit, score unbounded (1e15 accepted), 80 unique achievement ids accepted and stored forever. **Reproduced.** | Fixed and re-tested (score capped, ids rate-limited, forged message from the page itself was already blocked and still is) |
| 5 | Low | `public/` and `detail/` accepted any fields up to 200 KB / 100 KB (free storage for anyone). | Fixed with field whitelist |
| 6 | Low | Sign-up accepted 6-character passwords while change-password needs 8 with letter and number. | Aligned for new sign-ups |
| 7 | Info | Added a minimal CSP (`object-src`, `base-uri`, `form-action`). A full script/connect CSP was **not** added because it could break Firebase/Google sign-in and cannot be tested here. | Open |

## Security limits that remain (need a server, not fixable in the browser)
- XP, scores and achievements can be forged by a user with developer tools; the rules only stop XP from decreasing.
- Session "sign out" and account deletion are enforced by the site, not by Firebase; deleting the Auth user and documents after 14 days needs a scheduled Cloud Function.
- Any signed-in user who knows a UID can read that player's basic card (name, avatar, photo) even if the profile is Private. Tightening this would break friend requests to private players without emulator testing, so I left it.
- `follows` is readable by every signed-in user.
- Games run same-origin in an iframe without `sandbox`; sandboxing would break games that use storage and could not be tested without the game files.
- In test mode (no Firebase) the Google token is not signature-checked; that is acceptable only because test-mode accounts live in the visitor's own browser.

## Performance issues found / changed
- XP + achievement + timeline pass ran every 5 s during play, each re-parsing the whole stored profile (including images): now at most every 15 s (and on stop/leave).
- Profile was re-uploaded every 30 s even when unchanged: identical writes are now skipped.
- Search re-rendered the page on every keystroke: debounced 180 ms.
- Thumbnails: async decode added.
- Not done (needs files I do not have): image compression of `thumb-*.jpg`, game asset loading, service worker caching strategy.

## Bugs fixed
- Royal Gold theme could be chosen but the old rules rejected it, so profile saves failed in Firebase mode (found by reading; not run live).
- Malformed URL hash (`#/search/%E0%A4%A`) threw an error and blanked the page (reproduced).
- About page showed a developer instruction to visitors; install help showed developer-only Hinglish text. Now clean English / optional contact email.

## Tests performed (headless Chromium, test mode, mobile 390 px and desktop 1280 px)
Home loads (15 cards); sign-up rejects a weak password; sign-up/log-in/log-out for two accounts; play a game and record score; friend search, request, accept, friend list, friend profile; own profile; no horizontal overflow on home, all games, profile, friends, about, game, player pages; no page errors; XSS attempt and bad-hash test run against both the original (vulnerable) and patched file. The game used in the test was a stub that sends the documented messages, not your real game.

## Files modified
`index.html`, `firestore.rules`, `README-status.md` (appended section).

## Remaining / next steps
1. Publish `firestore.rules` to a **test** Firebase project and run it in the Rules Playground or emulator (especially the new `validCard`/`validDetail`, which reject any extra field; if an older stored document has one, the next full publish rewrites it).
2. Fill `PN_FIREBASE` and test email sign-up, Google sign-in (popup and redirect), friends and privacy against the real project.
3. Send me `manifest.json`, `sw.js` and the game files to audit the PWA and games.
4. Cloud Function for account deletion and server-side XP/score validation; Firebase App Check.
5. Set `PN_CONTACT_EMAIL`.
