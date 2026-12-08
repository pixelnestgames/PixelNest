# Grandmaster Lab: status (session 4). Continue from here, do NOT restart.
Files: grandmaster-lab.html, tutor-backend/worker.js (new), chess.html (menu card, unchanged this session), this file. PixelNest site files untouched.

## Tested (node + headless Chromium)
- 14 lessons: every solution is the best move (or among equally-best mates) in a depth-3 material search over the Lab's own rules engine; castling checked for legality only. Two flawed lessons were found and fixed by this test.
- Browser: lessons, quizzes, hint, language switch, stats, achievements, localStorage: no console errors.
- Plumbing with MOCKS (not real services): game analyzer reads UCI output, classifies moves, stops on illegal move; translation request/response; tutor request.

## NOT tested (needs you; sandbox has no internet)
- REAL Stockfish (stockfish.js@10.0.2 from jsDelivr, Web Worker): analysis labels (Excellent<=10cp, Good<50, Inaccuracy<100, Mistake<300, Blunder) are computed from its centipawn loss at depth 10, but the engine itself never ran here. Try "Analyze game" and the 🧠 button on a phone.
- REAL AI tutor + AI translation: needs YOUR free backend. tutor-backend/worker.js (Cloudflare Workers free plan, Google Gemini free-tier key stored as a secret, never in the page). Not deployed, never called. Set window.GM_TUTOR_URL in grandmaster-lab.html. Limits: Gemini free tier has rate limits; the worker checks Origin and the Firebase ID token. Voice answers use the browser's speech voices.
- Firebase sync (gmProgress/{uid}): written, never run against real Firebase. Publish the rule below; open the Lab from the PixelNest site while signed in.
- Real mic/voices on a phone; other-language voice availability depends on the device.

## Content status
14 lessons (L1:7, L2:4, L3:2, L4:1), 14 quizzes en+hi, 7 achievements. Still thin: pins, skewers, openings, pawn structure, prophylaxis, L3/L4 depth, classical master games; multi-move puzzles are not supported yet (single best move only).
Languages: lesson text static in en+hi; other 10 languages work ONLY when the tutor backend is deployed (AI translates; cached per session). Quiz text is not translated.

## Rule to publish (Firestore > Rules, inside match /databases/{database}/documents, above the final deny)
match /gmProgress/{uid} {
  allow read: if request.auth != null && request.auth.uid == uid;
  allow create, update: if request.auth != null && request.auth.uid == uid
    && request.resource.data.keys().hasOnly(['done','quiz','att','ok','secs','streak','last','ts']);
  allow delete: if false;
}

## Session 4
- Engine: one search at a time, uci/readyok handshake, failed worker discarded. Tested with a FAKE engine and with the CDN blocked; real Stockfish still never run.
- Worker: token verification (tested in node with a locally generated key: valid 200; expired, wrong project, tampered, missing 401). New var FIREBASE_PROJECT_ID. Default model gemini-3.8-flash (2.0-flash is shut down); free-tier access not verified. Not deployed.
- Voice: clearer mic errors, no double start. Not tested with a mic.
- Open question: sync and tutor need window.PN_FIREBASE (own page or parent frame). Neither file defines it; check how PixelNest index.html opens chess.html.

## Next
1 deploy worker; 2 phone test (Stockfish, sync, tutor, voice); 3 fix PN_FIREBASE if sync says device only; 4 new lessons + multi-move puzzles; 5 quiz translations (10 languages).
