import test from "node:test";
import assert from "node:assert/strict";
import {
  PROFILE_STATUS_META,
  LEDGER_STATUS_META,
  getProfileStatusMeta,
  getLedgerVerificationStatus,
  getLedgerStatusMeta,
  isLedgerPending,
  getRejectedNote,
} from "./verification.js";

test("profile status meta - known statuses and unverified fallback", () => {
  assert.equal(getProfileStatusMeta("verified").label, "Verified");
  assert.equal(getProfileStatusMeta("needs_correction").tone, "danger");
  assert.equal(getProfileStatusMeta("unverified"), PROFILE_STATUS_META.unverified);
  assert.equal(getProfileStatusMeta("mystery"), PROFILE_STATUS_META.unverified);
});

test("ledger verification status - revoked rejected rows map to rejected", () => {
  assert.equal(
    getLedgerVerificationStatus({ status: "revoked", verification: { status: "rejected" } }),
    "rejected"
  );
  assert.equal(getLedgerVerificationStatus({ verification: { status: "verified" } }), "verified");
  assert.equal(getLedgerVerificationStatus({}), "pending");
});

test("ledger status meta - labels never include proctor identity", () => {
  assert.equal(getLedgerStatusMeta("verified").label, "Verified by Proctor");
  assert.equal(getLedgerStatusMeta({ status: "revoked", verification: { status: "rejected" } }).label, "Rejected by Proctor");
  assert.equal(getLedgerStatusMeta("pending"), LEDGER_STATUS_META.pending);
});

test("isLedgerPending - false once revoked, true for pending credited rows", () => {
  assert.equal(isLedgerPending({ status: "credited", verification: { status: "pending" } }), true);
  assert.equal(isLedgerPending({ status: "revoked", verification: { status: "rejected" } }), false);
  assert.equal(isLedgerPending({ status: "credited", verification: { status: "verified" } }), false);
});

test("getRejectedNote - returns trimmed note only for rejected rows", () => {
  assert.equal(
    getRejectedNote({ status: "revoked", verification: { status: "rejected", note: "  Evidence missing  " } }),
    "Evidence missing"
  );
  assert.equal(getRejectedNote({ status: "revoked", verification: { status: "rejected", note: "   " } }), null);
  assert.equal(getRejectedNote({ status: "credited", verification: { status: "verified", note: "ok" } }), null);
});
