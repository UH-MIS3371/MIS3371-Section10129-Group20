# Week 9: Local Client-Server Layer

The referral form and the backend now run together on one computer. A small Express server (`server/server.js`) serves the form and receives the form's `fetch()` request, calls `processReferral` from `backend/backend.js`, and sends the result back. The server has **no copy of the rules**: every rule runs inside `processReferral`, the same function the AWS Lambda (`index.js`) calls.

## How to run it

Requires Node.js 18 or newer.

```bash
npm install      # first time only: installs Express
npm start        # starts http://localhost:3000
```

Open **http://localhost:3000** in a browser (not the `index.html` file itself). Stop the server with `Ctrl + C`. Saved referrals are kept in memory, so they disappear when the server stops; the deployed AWS version saves to DynamoDB.

To run the backend tests on their own: `npm test`.

## How a request travels

```
Browser (app/index.html + app/app.js)
   │  fetch POST /api/expenses   (JSON body: the six form fields)
   ▼
Express server (server/server.js)
   │  express.json() parses the body  → malformed JSON gets 400, never a crash
   │  processReferral(referral, activeReferrals)   ← backend/backend.js, the only rule code
   │  accepted → saves the record in memory, returns 200 + persisted: true + REF- confirmation number
   │  rejected → returns 400 with the rule code and message, saves nothing
   ▼
Browser shows the confirmation number, or the message
   │  View Status: fetch GET /api/expenses/{referralId}  → 200 with the record, or 404 "Referral not found."
```

## One route name everywhere

| Where | Save | Look up |
|---|---|---|
| Local Express server | `POST /api/expenses` | `GET /api/expenses/{referralId}` |
| AWS API Gateway → Lambda | `POST /api/expenses` | `GET /api/expenses/{referralId}` |
| `app/app.js` `fetch()` | `API_URL` = base + `/api/expenses` | `API_URL + "/" + referralId` |

`app/app.js` picks the base address automatically: when the page is opened from `localhost` it calls the local server; when it is opened from AWS Amplify it calls the API Gateway invoke URL. The path is the same in both. The route keeps the name `/api/expenses` from the course's starting API setup, so the deployed API Gateway route did not have to be rebuilt.

## End-to-end tests (browser → server → backend → browser)

Run on 2026-11-29 in Chromium against `npm start` (time zone America/Chicago, so "today" = 2026-11-29). Every case used the real form at http://localhost:3000 except where the case is about the raw request itself (malformed body), or where the browser blocks the value first and the request was sent directly to confirm the server rejects it too.

| # | Case | Input | Expected result | Actual result | Pass |
|---|---|---|---|---|---|
| 1 | **Accepted** | Form: PAT-50001, DR-4410, 2026-11-29 (today), cardiology, urgent, "Chest pain follow-up" | 200, green "Referral saved…", a `REF-` + UUID confirmation number; after a page reload, View Status shows the saved record | "Referral saved. It is routed to Cardiology Dept for review within 1 business day(s)." Confirmation `REF-f37857e7-dde0-4ae6-8fc6-3e064c02a6d4`. After reload, View Status showed Status Submitted, PAT-50001, Cardiology Dept, Urgent, 2026-11-29. `GET /api/expenses/REF-f378…` returned 200 with the record | Yes |
| 2 | **Rejected: duplicate** (BR-3) | Form, after a page reload (so the browser has no copy): same PAT-50001 + cardiology again | 400 from the **server**, rule BR-3, naming the referral saved in case 1; nothing saved | "Not accepted: This patient already has an active referral for this service (REF-f37857e7-dde0-4ae6-8fc6-3e064c02a6d4)." Server log: `Rejected (BR-3)` | Yes |
| 3 | **Rejected: future date** (BR-9) | Form: PAT-50003 with tomorrow, 2026-11-30. Then the same referral sent directly to `POST /api/expenses` | Browser blocks it before sending; the server also rejects it with BR-9 | Browser: "Referral date cannot be in the future. Choose today or an earlier date." and the date picker refused it ("Value must be 11/29/2026 or earlier."). Direct request: `400 {"success":false,"rule":"BR-9","message":"Referral date cannot be in the future.","persisted":false}` | Yes |
| 4 | **Boundary**: earliest allowed date | Form: PAT-50004, 2020-12-01, orthopedics, routine. Then PAT-50005 with 2020-11-30 (one day earlier) | 2020-12-01 is saved; 2020-11-30 is rejected by the browser and by the server (BR-1) | 2020-12-01: "Referral saved. It is routed to Orthopedics Dept for review within 3 business day(s)." 2020-11-30: browser "Value must be 12/01/2020 or later."; direct request `400 {"success":false,"rule":"BR-1","message":"Referral date cannot be before 2020-12-01.","persisted":false}` | Yes |
| 5 | **Malformed body** | `POST /api/expenses` with the broken JSON `{"patientId": "PAT-50006", ` | 400 with a clear message in the normal result shape; the server keeps running | `400 {"success":false,"message":"Request body must contain valid JSON.","persisted":false}`. The next request was answered normally | Yes |
| 6 | **Server offline** | Form loaded, then the server stopped (`Ctrl + C`), then Submit with PAT-50007 | The page shows a friendly error instead of freezing or a fake confirmation | "Could not reach the referral API. Check your connection and try again." No confirmation number shown | Yes |

Extra check: `GET /api/expenses/REF-does-not-exist` returned `404 {"success":false,"message":"Referral not found."}`.

All 6 cases passed. `npm test` (the 21 backend cases from Week 8) also passes.
