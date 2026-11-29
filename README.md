# TPS_3371_TEAM_20 — Patient Referral Management System

**Course:** MIS 3371 — Capstone Project
**Current release:** Week 9 (local Express client-server), Weeks 10–11 (deployed on AWS: Amplify → API Gateway → Lambda → DynamoDB)

**Live application:** https://staging.d1v806iyw2cuwt.amplifyapp.com

## Project Purpose
Clinics send patient referrals by phone, fax, paper, and email. Coordinators re-key the details, chase missing information, and decide by hand which department should receive each referral. Referrals get lost, the same patient can be referred twice for the same service, and providers and patients cannot see where a referral stands.

This project builds a **Patient Referral Management System** that handles one transaction: a referring provider **submits a patient referral**, and the system validates it, routes it to the correct receiving department, and tracks it to a final status.

## Scenario
A referring provider submits a referral for a patient to receive a specific service. The system checks required fields and blocks duplicate active referrals, assigns a referral ID, and routes the referral to the department that offers the service. The receiving department accepts it, rejects it with a reason, or requests more information. Every status change is recorded with a timestamp so the provider and referral coordinator can see where it stands.

All demo data is fictional — no real patient information is used.

## Team
| Name | Role |
|---|---|
| Peter | Team Lead / PM |
| Daja | Requirements & Documentation Lead |
| Sophia | Systems Analyst / Design Lead |
| Elizabeth | Development & Git Lead |
| Yoki | QA / Testing Lead |

## Repository Structure
```
TPS_3371_TEAM_20/
├── README.md
├── package.json                      (npm install / npm start / npm test)
├── index.js                          (AWS Lambda handler: POST and GET /api/expenses, saves to DynamoDB)
├── Performance_Tracker.xlsx
├── server/
│   └── server.js                     (local Express server: same routes, calls processReferral)
├── app/
│   ├── index.html                    (referral form + View Status)
│   ├── styles.css
│   └── app.js                        (fetch to the local server or to AWS, same route)
├── backend/
│   ├── backend.js                    (processReferral: every validation and business rule; creates referral IDs)
│   └── test-backend.js               (21 named test cases, expected vs. actual)
├── test-events/                      (Lambda console test events, route /api/expenses)
│   ├── test-event-accepted.json
│   ├── test-event-rejected.json
│   ├── week11-post-valid.json
│   ├── week11-get-valid.json
│   └── week11-get-notfound.json
├── docs/
│   ├── team-charter.md
│   ├── business-problem-scope.md
│   ├── stakeholders.md
│   ├── main-transaction.md
│   ├── requirements.md
│   ├── user-stories-acceptance.md
│   ├── business-rules-states.md      (rules, field limits, states)
│   ├── traceability-matrix.md
│   ├── week8-testing.md              (backend rules and test results)
│   ├── week9-client-server.md        (local server, run steps, 6 end-to-end tests)
│   └── data-dictionary.html
├── diagrams/
│   ├── architecture-v1.html
│   ├── state_transaction_workflow.html
│   └── transaction_workflow.html
└── archive/                          (superseded drafts, kept for history)
```

## Run It Locally

Requires Node.js 18 or newer.

```bash
npm install      # first time only
npm start        # then open http://localhost:3000
npm test         # the 21 backend test cases
```

Open **http://localhost:3000**, not the `index.html` file directly. The page then talks to the local server instead of AWS. Details and the six end-to-end test results are in `docs/week9-client-server.md`.

## Milestone 2 Browser Tests

These tests were run in Week 7, before the server existed, by opening `app/index.html` in a browser. Sample active referrals in `app.js`: `PAT-88213` + Cardiology (`REF-2026-004821`) and `PAT-10452` + Orthopedics (`REF-2026-004905`). A referral that passes is added to that list for the rest of the page session. Reloading the page resets it.

Actual results were recorded by running each input in Chrome (desktop width) on 2026-10-17. All 14 passed.

| # | Test | Input | Expected result | Actual result | Pass |
|---|---|---|---|---|---|
| 1 | Date boundary: today | Referral date = today | Passes (BR-9 allows today) | Success message with demo ID and Cardiology Dept | Yes |
| 2 | Date boundary: tomorrow | Referral date = tomorrow | Blocked: "Referral date cannot be in the future. Choose today or an earlier date." | Blocked before submit (date picker `max` = today) | Yes |
| 3 | Duplicate referral | `PAT-88213` + Cardiology | Blocked at submit: shows `REF-2026-004821`; cursor moves to Patient ID (BR-3) | Error naming `REF-2026-004821` | Yes |
| 4 | Same patient, different service | `PAT-88213` + Dermatology | Passes: only the same patient + same service is a duplicate | Success, routed to Dermatology Dept | Yes |
| 5 | New patient | `PAT-12345` + Cardiology + Urgent | Passes: routed to Cardiology Dept, review within 1 business day (BR-2, BR-7) | Success, Cardiology Dept, 1 business day | Yes |
| 6 | Urgency changes the path | Routine instead of Urgent | Message changes from 1 to 3 business days; the referral is still valid (BR-7) | Success, Orthopedics Dept, 3 business days | Yes |
| 7 | Department routing | Pick each service | Message names the matching department (BR-2) | Cardiology, Dermatology, Orthopedics, and Physical Therapy each routed to their own department | Yes |
| 8 | Resubmit after success | Submit test 5 again | Blocked as a duplicate of the referral just created (BR-3) | Error naming the demo ID created by the first submit | Yes |
| 9 | Form resets after success | Submit a valid referral | Fields clear for the next referral | All fields empty | Yes |
| 10 | Whitespace-only reason | Reason = spaces | Blocked: reason is required (BR-1) | "Cannot submit: enter a reason for the referral (1 to 500 characters)." | Yes |
| 11 | Reason over 500 characters | Reason = 501 characters | Blocked (BR-1) | Same reason error | Yes |
| 12 | Patient ID one digit short | `PAT-1234` | Blocked by the field pattern (BR-1) | Blocked before submit | Yes |
| 13 | Patient ID in lowercase | `pat-12345` | Blocked by the field pattern (BR-1) | Blocked before submit | Yes |
| 14 | Date before the minimum | `2020-11-30` | Blocked by the date minimum | Blocked before submit | Yes |

Test 2 is the main boundary test: today is the last valid date, so tomorrow is the first blocked value. Layout was also checked at 360 px wide (single column) and 1200 px wide (three columns).

## Week 8: Local Backend

`backend/backend.js` holds the application-tier logic for the transaction. It checks every rule again on its own, because browser code can be bypassed. It never saves anything; the server or Lambda that calls it does.

```bash
npm test
```

21 cases (valid, invalid, boundary, and a forged-field edge case) all pass. See `docs/week8-testing.md`.

## Week 9: Local Client-Server

`server/server.js` is a small Express server. It serves the form and exposes the same routes as the AWS version, `POST /api/expenses` and `GET /api/expenses/{referralId}`. It parses the JSON body, calls `processReferral` with no copy of the rules, saves accepted referrals in memory, and returns the result. Six end-to-end cases (accepted, duplicate, future date, boundary, malformed body, server offline) are in `docs/week9-client-server.md`.

## Weeks 10–11: AWS Deployment

| Part | Setting |
|---|---|
| Website | AWS Amplify, branch `staging`: https://staging.d1v806iyw2cuwt.amplifyapp.com (upload a ZIP with `index.html`, `app.js`, `styles.css` at the top level) |
| API | API Gateway HTTP API `MIS3371-Expense-API`, payload format 2.0, CORS allows the Amplify origin with GET and POST |
| Routes | `POST /api/expenses` (save) and `GET /api/expenses/{referralId}` (look up) |
| Lambda | `MIS3371-ExpenseProcess`, Node.js, handler `index.handler`, environment variable `TABLE_NAME = MIS3371-Referrals`, timeout 10 s (the 3 s default can run out on a cold start) |
| Database | DynamoDB table `MIS3371-Referrals`, partition key `referralId` (String) |

The route keeps the name `/api/expenses` from the course's starting API setup. The local server uses the same path, so `app/app.js` only switches the base address.

`index.js` reads the request, looks up saved active referrals for the duplicate rule, calls `processReferral`, and only if the referral is accepted writes it to DynamoDB with `PutCommand`. It returns `persisted: true` and the confirmation number only after the write succeeds. `GET` reads one item by its key with `GetCommand` (404 if not found).

Lambda ZIP (from the repository root; `index.js` must be at the top level):

```bash
zip team20-lambda.zip index.js backend/backend.js
```

Test it in the Lambda console with the files in `test-events/`.

**Referral IDs:** one format everywhere, `REF-` + a UUID (for example `REF-3f2a9c1e-7b4d-4e0a-9f12-6c8d5e4b3a21`), created only by `createReferralId()` in `backend/backend.js`. The browser never creates IDs. The two fictional sample referrals that existed before the system (`REF-2026-004821`, `REF-2026-004905`) keep their original IDs.

## Key Distinctions
- **Workflow vs. state:** the workflow shows actions and decisions ("department reviews referral"); the state shows what is true now ("Under Review").
- **Validation vs. business rule:** validation asks whether a value is usable (a future referral date is not); a business rule decides what happens because of a value (a duplicate active referral is blocked).
- **Referral ID vs. status:** `referralId` identifies the referral and never changes; `status` changes as the referral moves through the workflow.

## Git Workflow
Pull before starting · one focused branch per task · pull request with one reviewer before merging to `main` · wait for the author to say "ready" before merging · no real patient data or secrets in the repo.

## Milestone Status
- [x] Milestone 1 — Project definition
- [x] Week 3 — Workflow, state model, data dictionary, architecture
- [x] Week 4 — Semantic, accessible HTML form
- [x] Week 5 — External CSS and responsive layout
- [x] Week 6 — JavaScript: urgency selection previews the BR-7 review window
- [x] Week 7 — Validation and business rules in the browser:
  - Referral date cannot be in the future (BR-9)
  - Receiving department preview for the selected service (BR-2)
  - Duplicate active referral blocked using patient ID + service together (BR-3)
  - Submit handler with error and success messages
- [x] Milestone 2 polish: whitespace-only and over-length reason blocked, earliest date limit, demo referral ID, form reset, and repeat submissions blocked
- [x] Week 8 — Local backend in `backend/`: validation (BR-1, BR-9), duplicate blocking (BR-3), routing (BR-2, BR-7), and 21 passing tests
- [x] Milestone 2 — Client-side system: form, responsive CSS, JavaScript behavior, validation, business rules, and boundary tests
- [x] Week 9 — Local Express server (`server/server.js`), `fetch()` to the local route, run instructions, 6 end-to-end tests
- [x] Week 10 — Lambda entry point (`index.js`) behind API Gateway, frontend on Amplify
- [x] Week 11 — DynamoDB: referrals saved with a confirmation number and retrieved with View Status
- [x] Milestone 4 — Deployed application, final test matrix, demonstration

## Not Implemented Yet
Login, and the status changes after Submitted (accept, reject, request information, schedule, complete), with their rules BR-4 to BR-6 and BR-8. The duplicate check scans the table; a production version would query by patient ID with an index.
