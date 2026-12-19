import test from "node:test";
import assert from "node:assert/strict";
import { actionAllowed } from "../src/utils/taskAccess.js";

test("workspace task RBAC owner and admin permissions", () => {
  for (const role of ["owner", "admin"]) {
    assert.equal(actionAllowed(role, "read"), true);
    assert.equal(actionAllowed(role, "create"), true);
    assert.equal(actionAllowed(role, "update"), true);
    assert.equal(actionAllowed(role, "delete"), true);
  }
});

test("workspace member can read create and update but cannot delete", () => {
  assert.equal(actionAllowed("member", "read"), true);
  assert.equal(actionAllowed("member", "create"), true);
  assert.equal(actionAllowed("member", "update"), true);
  assert.equal(actionAllowed("member", "delete"), false);
});

test("workspace viewer has read-only task permissions", () => {
  assert.equal(actionAllowed("viewer", "read"), true);
  assert.equal(actionAllowed("viewer", "create"), false);
  assert.equal(actionAllowed("viewer", "update"), false);
  assert.equal(actionAllowed("viewer", "delete"), false);
});

test("unknown workspace roles are denied", () => {
  for (const action of ["read", "create", "update", "delete"]) {
    assert.equal(actionAllowed("outsider", action), false);
  }
});

test("attachment read and mutation permissions follow workspace task RBAC", () => {
  for (const role of ["owner", "admin", "member"]) {
    assert.equal(actionAllowed(role, "read"), true);
  }
  assert.equal(actionAllowed("viewer", "read"), true);
  assert.equal(actionAllowed("viewer", "update"), false);
  assert.equal(actionAllowed("member", "update"), true);
  assert.equal(actionAllowed("member", "delete"), false);
});
