import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import mongoose from "mongoose";
import Workspace from "../src/models/Workspace.js";
import WorkspaceInvitation from "../src/models/WorkspaceInvitation.js";
import WorkspaceMember from "../src/models/WorkspaceMember.js";

const ownerId = new mongoose.Types.ObjectId();

test("Workspace validates required fields, limits, trimming, and timestamps", async () => {
  const workspace = new Workspace({
    name: "  Engineering  ",
    description: "  Shared engineering work  ",
    owner: ownerId,
  });

  await workspace.validate();
  assert.equal(workspace.name, "Engineering");
  assert.equal(workspace.description, "Shared engineering work");
  assert.equal(Workspace.schema.options.timestamps, true);
  assert.equal(Workspace.schema.path("owner").options.ref, "User");
  assert.deepEqual(Workspace.schema.indexes().map(([fields]) => fields), [
    { owner: 1, createdAt: -1 },
    { owner: 1, name: 1 },
  ]);

  await assert.rejects(new Workspace({ name: " " }).validate(), (error) => {
    assert.ok(error.errors.name);
    assert.ok(error.errors.owner);
    return true;
  });

  await assert.rejects(new Workspace({
    name: "x".repeat(121),
    description: "x".repeat(1001),
    owner: ownerId,
  }).validate(), (error) => {
    assert.ok(error.errors.name);
    assert.ok(error.errors.description);
    return true;
  });
});

test("WorkspaceMember enforces references, role values, and workspace-user uniqueness", async () => {
  const member = new WorkspaceMember({
    workspace: new mongoose.Types.ObjectId(),
    user: ownerId,
    role: "viewer",
  });

  await member.validate();
  assert.ok(member.joinedAt instanceof Date);
  assert.equal(WorkspaceMember.schema.path("workspace").options.ref, "Workspace");
  assert.equal(WorkspaceMember.schema.path("user").options.ref, "User");
  assert.ok(WorkspaceMember.schema.indexes().some(([fields, options]) =>
    fields.workspace === 1 && fields.user === 1 && options.unique === true));
  await assert.rejects(new WorkspaceMember({
    workspace: new mongoose.Types.ObjectId(),
    user: ownerId,
    role: "invalid",
  }).validate(), (error) => {
    assert.ok(error.errors.role);
    return true;
  });
});

test("WorkspaceInvitation normalizes email and keeps only hashed random tokens", async () => {
  const { token, tokenHash } = WorkspaceInvitation.generateToken();
  const invitation = new WorkspaceInvitation({
    workspace: new mongoose.Types.ObjectId(),
    email: "  MEMBER@Example.com ",
    invitedBy: ownerId,
    role: "member",
    tokenHash,
    expiresAt: new Date(Date.now() + 60_000),
  });

  await invitation.validate();
  assert.equal(invitation.email, "member@example.com");
  assert.equal(invitation.status, "pending");
  assert.equal(tokenHash, createHash("sha256").update(token).digest("hex"));
  assert.equal(tokenHash.length, 64);
  assert.notEqual(tokenHash, token);
  assert.equal(WorkspaceInvitation.schema.path("token"), undefined);
  assert.equal(WorkspaceInvitation.schema.path("tokenHash").options.select, false);

  const indexes = WorkspaceInvitation.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.tokenHash === 1 && options.unique === true));
  assert.ok(indexes.some(([fields, options]) =>
    fields.workspace === 1 && fields.status === 1 && fields.createdAt === -1));
  assert.ok(indexes.some(([fields, options]) =>
    fields.email === 1 &&
    fields.expiresAt === 1 &&
    options.partialFilterExpression.status === "pending"));
  assert.equal(
    indexes.some(([fields, options]) =>
      fields.workspace === 1 && fields.email === 1 && options.unique === true),
    false,
  );
});
