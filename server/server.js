"use strict";

// MIS 3371 - Team 20 - Patient Referral Management System
// Week 9: local client-server layer.
//
// A small Express server that does two jobs on http://localhost:3000:
//   1. Serves the referral form (the files in app/).
//   2. Exposes the SAME API routes the AWS version uses:
//        POST /api/expenses               save a referral
//        GET  /api/expenses/{referralId}  look one up
//
// This file has NO copy of the business rules. Every rule (BR-1, BR-2, BR-3,
// BR-7, BR-9) runs inside processReferral in backend/backend.js, the same
// function the AWS Lambda (index.js) calls.
//
// Saved referrals are kept in memory, so they last until the server stops.
// The deployed AWS version saves to DynamoDB instead.
//
// Run:  npm install   (first time only)
//       npm start
// Then open http://localhost:3000

const path = require("node:path");
const express = require("express");
const { processReferral } = require("../backend/backend");

const PORT = process.env.PORT || 3000;
const app = express();

// Fictional referrals that were already active before the system existed.
// Same sample data as app/app.js, backend/test-backend.js and index.js.
const SAMPLE_ACTIVE_REFERRALS = [
  { referralId: "REF-2026-004821", patientId: "PAT-88213", requestedService: "cardiology" },
  { referralId: "REF-2026-004905", patientId: "PAT-10452", requestedService: "orthopedics" }
];

// Local stand-in for the DynamoDB table: referralId -> saved referral.
const savedReferrals = new Map();

// Statuses that end a referral. Anything else still counts as active (BR-3).
const CLOSED_STATUSES = ["Rejected", "Completed", "Cancelled"];

function activeReferrals() {
  const saved = Array.from(savedReferrals.values())
    .filter(function (r) { return !CLOSED_STATUSES.includes(r.status); });
  return SAMPLE_ACTIVE_REFERRALS.concat(saved);
}

// 1. Read JSON request bodies (at most 10 KB).
app.use(express.json({ limit: "10kb" }));

// 2. Serve the form, so the page and the API share one address (no CORS needed).
app.use(express.static(path.join(__dirname, "..", "app")));

// 3. POST /api/expenses: validate with backend.js, then save.
app.post("/api/expenses", function (req, res) {
  // backend.js is the ONLY place the rules live.
  const result = processReferral(req.body, activeReferrals());

  if (!result.success) {
    console.log("[SERVER] Rejected (" + result.rule + "): " + result.message);
    return res.status(400).json(result); // Invalid referrals are never saved.
  }

  // Official values come from the server, never from the browser.
  const now = new Date().toISOString();
  const record = Object.assign({
    referralId: result.referralId,
    status: "Submitted",
    submittedAt: now,
    updatedAt: now,
    receivingDepartment: result.receivingDepartment,
    reviewWindowBusinessDays: result.reviewWindowBusinessDays,
    overdueFlag: false
  }, result.referral);

  savedReferrals.set(record.referralId, record);
  console.log("[SERVER] Saved referral: " + record.referralId);

  return res.status(200).json(Object.assign({}, result, {
    success: true,
    message: "Referral saved successfully. Your confirmation number is " + record.referralId + ".",
    referralId: record.referralId,
    status: record.status,
    submittedAt: record.submittedAt,
    persisted: true
  }));
});

// 4. GET /api/expenses/:referralId: retrieve one saved referral.
app.get("/api/expenses/:referralId", function (req, res) {
  const referral = savedReferrals.get(req.params.referralId.trim());
  if (!referral) {
    return res.status(404).json({ success: false, message: "Referral not found." });
  }
  return res.status(200).json({
    success: true,
    message: "Referral retrieved successfully.",
    referral: referral
  });
});

// 5. Any other method on the API route.
app.all("/api/expenses", function (req, res) {
  res.status(405).json({
    success: false,
    message: "Use POST /api/expenses or GET /api/expenses/{referralId}.",
    persisted: false
  });
});

// 6. Errors: a malformed JSON body or a body that is too large.
//    Same response shape as a rejected referral, never a crash.
app.use(function (error, req, res, next) {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Request body must contain valid JSON.",
      persisted: false
    });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request body is too large.",
      persisted: false
    });
  }
  console.error("[SERVER] Unexpected error:", error);
  return res.status(500).json({
    success: false,
    message: "The referral could not be processed.",
    persisted: false
  });
});

app.listen(PORT, function () {
  console.log("Referral server running at http://localhost:" + PORT);
});
