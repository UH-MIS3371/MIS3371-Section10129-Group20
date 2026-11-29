# Business Rules and System States

Each rule changes whether the transaction is allowed, where it goes, or what happens next.

## Business Rules

| ID | Rule | Type | Enforced Where |
|---|---|---|---|
| **BR-1** | A referral cannot be submitted without patient identifier, referring provider, referral date, reason for referral, requested service, and urgency, and each value must be usable: patient ID in the format `PAT-00000`, provider ID `DR-0000`, a real calendar date **on or after 2020-12-01**, and a reason of **1 to 500 characters** (spaces at the start and end are ignored, so a reason of only spaces counts as blank). | Validation | Browser (`required`, `pattern`, `min`, `maxlength`) for early feedback; application authoritative |
| **BR-2** | A referral is routed only to the receiving department that offers the requested service. | Routing rule | Browser previews the department; application routes |
| **BR-3** | A patient cannot have two active referrals (not Rejected, Completed, or Cancelled) for the same service. | Conditional business rule (patient + service together) | Browser checks sample data (Week 7); application checks the database |
| **BR-4** | When the receiving department requests more information, the referral becomes Incomplete and cannot be routed again until the provider adds the information and resubmits it. (A submission with blank required fields is blocked by validation under BR-1 and never becomes a referral.) | State / workflow rule | Application |
| **BR-5** | A referral cannot be rejected without a documented reason, and the reason is visible to the referring provider. | Conditional requirement | Application |
| **BR-6** | A referral cannot be marked Scheduled unless it is Accepted, and cannot be marked Completed unless it is Scheduled. | State-control rule | Application |
| **BR-7** | An Urgent referral left Under Review for more than 1 business day, or a Routine referral for more than 3 business days, is flagged as overdue for the referral coordinator. | Timing / escalation rule | Browser shows the review window; application sets `overdueFlag` |
| **BR-8** | Status changes are limited by role: referring providers submit, resubmit, and cancel their own referrals; receiving department staff accept, reject, or request information; scheduling staff mark Scheduled and Completed; referral coordinators may cancel any referral. A cancellation requires a reason and is not allowed after Completed. | Authorization rule | Application |
| **BR-9** | The referral date cannot be in the future. | Validation | Browser (`max` = today + JavaScript); application authoritative |

### Field Limits (one place for every value check)

These are the exact values the browser (`app/index.html`, `app/app.js`) and the application (`backend/backend.js`) both use.

| Field | Allowed values | Rule |
|---|---|---|
| `patientId` | `PAT-` + 5 digits, e.g. `PAT-88213` | BR-1 |
| `referringProviderId` | `DR-` + 4 digits, e.g. `DR-4410` | BR-1 |
| `referralDate` | A real date from **2020-12-01** (earliest allowed) through **today** | BR-1 (earliest), BR-9 (no future) |
| `referralReason` | **1 to 500 characters** after trimming spaces | BR-1 |
| `requestedService` | `cardiology`, `dermatology`, `orthopedics`, `physical-therapy` | BR-2 |
| `urgency` | `urgent` (1 business day review), `routine` (3 business days) | BR-7 |
| `referralId` | `REF-` + a UUID, created by the server, never by the browser, e.g. `REF-3f2a9c1e-7b4d-4e0a-9f12-6c8d5e4b3a21` | System-assigned |

Why these limits: 2020-12-01 blocks obviously mistyped old dates and gives a boundary to test on both sides (2020-12-01 passes, 2020-11-30 fails). 500 characters keeps the reason a short clinical summary; 500 passes and 501 fails.

### Validation vs. Business Rule

- **Validation** asks: is the value usable? Example: `referralDate = 2030-01-01` is invalid because it is in the future.
- **Business rule** asks: what should happen because of the value? Example: `PAT-88213` + Cardiology is a valid entry, but it is blocked because an active Cardiology referral already exists (BR-3).

Browser checks only help the user. The application tier must enforce every rule again, because browser code can be bypassed.

## System States

| State | Meaning | Set By |
|---|---|---|
| **Submitted** | Referral passed validation and received a referral ID. | System |
| **Incomplete** | The receiving department requested more information; returned to the provider. | Receiving Dept |
| **Under Review** | Routed to the receiving department and awaiting a decision. | System |
| **Accepted** | Receiving department approved the referral for scheduling. | Receiving Dept |
| **Rejected** | Receiving department declined the referral; reason recorded. (Final) | Receiving Dept |
| **Scheduled** | Patient has an appointment for the service. | Scheduling Staff |
| **Completed** | Patient received the service; referral closed. (Final) | Scheduling Staff |
| **Cancelled** | Withdrawn before completion; reason recorded. (Final) | Provider / Coordinator |

## State Transitions

| From | To | When |
|---|---|---|
| (new) | Submitted | Valid submission (BR-1, BR-3) |
| Incomplete | Submitted | Provider corrects and resubmits |
| Submitted | Under Review | System routes to department (BR-2) |
| Under Review | Accepted | Department accepts |
| Under Review | Rejected | Department rejects with reason (BR-5) |
| Under Review | Incomplete | Department requests more information (BR-4) |
| Accepted | Scheduled | Scheduling staff books the patient (BR-6) |
| Scheduled | Completed | Patient receives the service (BR-6) |
| Any non-final state | Cancelled | Provider or coordinator cancels with reason (BR-8) |
