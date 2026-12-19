
import test from "node:test";
import assert from "node:assert/strict";

import {
  canWorkspaceRolePerform,
  requireWorkspacePermission,
} from "../src/middleware/workspaceAccess.js";

import {
  validateWorkspaceCreate,
  validateWorkspaceUpdate,
  validateMemberRoleUpdate,
  validateInvitationCreate,
  validateInvitationToken,
  validateObjectIdParam,
} from "../src/validators/workspaceValidators.js";

function runValidator(validator, body = {}, params = {}) {
  const req = { body, params };
  let responseStatus = null;
  let responseBody = null;
  let nextCalled = false;

  const res = {
    status(code) {
      responseStatus = code;
      return this;
    },
    json(data) {
      responseBody = data;
      return this;
    },
  };

  validator(req, res, () => {
    nextCalled = true;
  });

  return { req, responseStatus, responseBody, nextCalled };
}

test("owner has full workspace permissions", () => {
  for (const permission of [
    "readWorkspace",
    "updateWorkspace",
    "deleteWorkspace",
    "readMembers",
    "manageMembers",
    "readInvitations",
    "manageInvitations",
    "readTasks",
    "writeTasks",
  ]) {
    assert.equal(canWorkspaceRolePerform(permission, "owner"), true);
  }
});

test("viewer can read but cannot modify workspace", () => {
  assert.equal(canWorkspaceRolePerform("readWorkspace", "viewer"), true);
  assert.equal(canWorkspaceRolePerform("readMembers", "viewer"), true);
  assert.equal(canWorkspaceRolePerform("readTasks", "viewer"), true);

  assert.equal(canWorkspaceRolePerform("updateWorkspace", "viewer"), false);
  assert.equal(canWorkspaceRolePerform("deleteWorkspace", "viewer"), false);
  assert.equal(canWorkspaceRolePerform("manageMembers", "viewer"), false);
  assert.equal(canWorkspaceRolePerform("writeTasks", "viewer"), false);
});

test("member can write tasks but cannot manage members", () => {
  assert.equal(canWorkspaceRolePerform("writeTasks", "member"), true);
  assert.equal(canWorkspaceRolePerform("manageMembers", "member"), false);
  assert.equal(canWorkspaceRolePerform("manageInvitations", "member"), false);
});

test("admin can manage members but cannot delete workspace", () => {
  assert.equal(canWorkspaceRolePerform("manageMembers", "admin"), true);
  assert.equal(canWorkspaceRolePerform("manageInvitations", "admin"), true);
  assert.equal(canWorkspaceRolePerform("deleteWorkspace", "admin"), false);
});

test("unknown roles and permissions are denied", () => {
  assert.equal(canWorkspaceRolePerform("deleteWorkspace", "viewer"), false);
  assert.equal(canWorkspaceRolePerform("unknown", "owner"), false);
  assert.equal(canWorkspaceRolePerform("readWorkspace", "hacker"), false);
  assert.throws(
    () => requireWorkspacePermission("unknown"),
    TypeError,
  );
});

test("workspace creation accepts valid name", () => {
  const result = runValidator(validateWorkspaceCreate, {
    name: "  DevTrack Team  ",
    description: "  Project workspace  ",
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.req.validatedWorkspace.name, "DevTrack Team");
  assert.equal(result.req.validatedWorkspace.description, "Project workspace");
});

test("workspace creation rejects invalid names", () => {
  for (const name of ["", "   ", "a".repeat(121), 123]) {
    const result = runValidator(validateWorkspaceCreate, { name });
    assert.equal(result.responseStatus, 400);
    assert.equal(result.nextCalled, false);
  }
});

test("workspace creation rejects unsupported fields", () => {
  const result = runValidator(validateWorkspaceCreate, {
    name: "Team",
    owner: "attacker",
  });
  assert.equal(result.responseStatus, 400);
});

test("workspace update requires valid fields", () => {
  assert.equal(
    runValidator(validateWorkspaceUpdate, {}).responseStatus,
    400,
  );

  const result = runValidator(validateWorkspaceUpdate, {
    name: "Updated Team",
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.req.validatedWorkspace.name, "Updated Team");
});

test("member role validation rejects owner assignment", () => {
  assert.equal(
    runValidator(validateMemberRoleUpdate, { role: "owner" }).responseStatus,
    400,
  );

  const result = runValidator(validateMemberRoleUpdate, {
    role: "viewer",
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.req.validatedMemberRole, "viewer");
});

test("invitation validation normalizes email", () => {
  const result = runValidator(validateInvitationCreate, {
    email: "  TEST@EXAMPLE.COM  ",
    role: "member",
  });

  assert.equal(result.nextCalled, true);
  assert.equal(
    result.req.validatedInvitation.email,
    "test@example.com",
  );
});

test("invitation tokens must contain 64 hexadecimal characters", () => {
  const validToken = "a".repeat(64);

  const valid = runValidator(validateInvitationToken, {
    token: validToken,
  });

  assert.equal(valid.nextCalled, true);

  for (const token of ["invalid", "z".repeat(64), "a".repeat(63)]) {
    assert.equal(
      runValidator(validateInvitationToken, { token }).responseStatus,
      400,
    );
  }
});

test("workspace IDs must be valid MongoDB ObjectIds", () => {
  const valid = runValidator(
    validateObjectIdParam("workspaceId"),
    {},
    { workspaceId: "507f1f77bcf86cd799439011" },
  );

  assert.equal(valid.nextCalled, true);

  const invalid = runValidator(
    validateObjectIdParam("workspaceId"),
    {},
    { workspaceId: "not-an-id" },
  );

  assert.equal(invalid.responseStatus, 400);
});
