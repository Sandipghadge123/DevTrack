
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import mongoose from "mongoose";

import app from "../src/app.js";
import Workspace from "../src/models/Workspace.js";
import WorkspaceMember from "../src/models/WorkspaceMember.js";
import WorkspaceInvitation from "../src/models/WorkspaceInvitation.js";
import User from "../src/models/User.js";

process.env.JWT_SECRET ||=
  "devtrack-test-secret-that-is-at-least-32-characters";

const TEST_URI = process.env.TEST_MONGODB_URI;

async function api(
  server,
  path,
  { method = "GET", token, body } = {},
) {
  const url = `http://127.0.0.1:${server.address().port}${path}`;

  const response = await fetch(url, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined
        ? {}
        : { "Content-Type": "application/json" }),
    },
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body) }),
  });

  return {
    status: response.status,
    body: await response.json(),
  };
}

function expectStatus(response, expected) {
  assert.equal(
    response.status,
    expected,
    JSON.stringify(response.body),
  );
}

async function register(server, label) {
  const email =
    `devtrack-workspace-${label}-${randomUUID()}@example.test`;

  const password = "StrongPassword123!";

  const response = await api(server, "/api/auth/register", {
    method: "POST",
    body: {
      name: label,
      email,
      password,
    },
  });

  expectStatus(response, 201);

  let token =
    response.body?.data?.token ??
    response.body?.token;

  if (!token) {
    const login = await api(server, "/api/auth/login", {
      method: "POST",
      body: { email, password },
    });

    expectStatus(login, 200);

    token =
      login.body?.data?.token ??
      login.body?.token;
  }

  assert.ok(token, "Authentication token missing");

  return { email, token };
}

test(
  "Workspace API: CRUD, invitations and RBAC",
  { skip: !TEST_URI && "Set TEST_MONGODB_URI first" },
  async (t) => {
    assert.match(
      new URL(TEST_URI).pathname,
      /\/devtrack_test$/,
      "Use only the devtrack_test database",
    );

    await mongoose.connect(TEST_URI);

    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");

    let workspaceId;
    const emails = [];

    try {
      const owner = await register(server, "Owner");
      emails.push(owner.email);

      const admin = await register(server, "Admin");
      emails.push(admin.email);

      const viewer = await register(server, "Viewer");
      emails.push(viewer.email);

      const outsider = await register(server, "Outsider");
      emails.push(outsider.email);

      await t.test(
        "Owner creates workspace and outsider cannot read",
        async () => {
          const created = await api(
            server,
            "/api/workspaces",
            {
              method: "POST",
              token: owner.token,
              body: {
                name: "Workspace Integration Test",
              },
            },
          );

          expectStatus(created, 201);

          workspaceId =
            created.body.data.workspace._id ??
            created.body.data.workspace.id;

          assert.ok(workspaceId);

          const ownerRead = await api(
            server,
            `/api/workspaces/${workspaceId}`,
            { token: owner.token },
          );

          expectStatus(ownerRead, 200);

          const outsiderRead = await api(
            server,
            `/api/workspaces/${workspaceId}`,
            { token: outsider.token },
          );

          expectStatus(outsiderRead, 404);
        },
      );

      async function inviteAndAccept(user, role) {
        const invitation = await api(
          server,
          `/api/workspaces/${workspaceId}/invitations`,
          {
            method: "POST",
            token: owner.token,
            body: {
              email: user.email,
              role,
            },
          },
        );

        expectStatus(invitation, 201);

        const invitationToken =
          invitation.body.data.token;

        assert.ok(invitationToken);

        const accepted = await api(
          server,
          "/api/workspaces/invitations/accept",
          {
            method: "POST",
            token: user.token,
            body: {
              token: invitationToken,
            },
          },
        );

        expectStatus(accepted, 200);

        return accepted;
      }

      await t.test(
        "Admin and viewer accept invitations",
        async () => {
          await inviteAndAccept(admin, "admin");
          await inviteAndAccept(viewer, "viewer");

          const members = await api(
            server,
            `/api/workspaces/${workspaceId}/members`,
            { token: owner.token },
          );

          expectStatus(members, 200);

          assert.equal(
            members.body.data.members.length,
            3,
          );
        },
      );

      await t.test(
        "Viewer has read-only permissions",
        async () => {
          const read = await api(
            server,
            `/api/workspaces/${workspaceId}`,
            { token: viewer.token },
          );

          expectStatus(read, 200);

          const update = await api(
            server,
            `/api/workspaces/${workspaceId}`,
            {
              method: "PATCH",
              token: viewer.token,
              body: { name: "Forbidden Update" },
            },
          );

          expectStatus(update, 403);

          const invitations = await api(
            server,
            `/api/workspaces/${workspaceId}/invitations`,
            { token: viewer.token },
          );

          expectStatus(invitations, 403);
        },
      );

      await t.test(
        "Admin can update but cannot delete workspace",
        async () => {
          const update = await api(
            server,
            `/api/workspaces/${workspaceId}`,
            {
              method: "PATCH",
              token: admin.token,
              body: {
                name: "Updated by Admin",
              },
            },
          );

          expectStatus(update, 200);

          const deletion = await api(
            server,
            `/api/workspaces/${workspaceId}`,
            {
              method: "DELETE",
              token: admin.token,
            },
          );

          expectStatus(deletion, 403);
        },
      );

      await t.test(
        "Rejected invitation cannot be accepted",
        async () => {
          const invitation = await api(
            server,
            `/api/workspaces/${workspaceId}/invitations`,
            {
              method: "POST",
              token: owner.token,
              body: {
                email: outsider.email,
                role: "member",
              },
            },
          );

          expectStatus(invitation, 201);

          const invitationToken =
            invitation.body.data.token;

          const rejected = await api(
            server,
            "/api/workspaces/invitations/reject",
            {
              method: "POST",
              token: outsider.token,
              body: { token: invitationToken },
            },
          );

          expectStatus(rejected, 200);

          const replay = await api(
            server,
            "/api/workspaces/invitations/accept",
            {
              method: "POST",
              token: outsider.token,
              body: { token: invitationToken },
            },
          );

          expectStatus(replay, 409);

          const access = await api(
            server,
            `/api/workspaces/${workspaceId}`,
            { token: outsider.token },
          );

          expectStatus(access, 404);
        },
      );

      await t.test(
        "Only owner can delete workspace",
        async () => {
          const deleted = await api(
            server,
            `/api/workspaces/${workspaceId}`,
            {
              method: "DELETE",
              token: owner.token,
            },
          );

          expectStatus(deleted, 200);

          const read = await api(
            server,
            `/api/workspaces/${workspaceId}`,
            { token: owner.token },
          );

          expectStatus(read, 404);
        },
      );
    } finally {
      // Delete only records created by this test.
      if (workspaceId) {
        await WorkspaceInvitation.deleteMany({
          workspace: workspaceId,
        });

        await WorkspaceMember.deleteMany({
          workspace: workspaceId,
        });

        await Workspace.deleteOne({
          _id: workspaceId,
        });
      }

      if (emails.length) {
        await User.deleteMany({
          email: { $in: emails },
        });
      }

      await new Promise((resolve, reject) => {
        server.close((error) =>
          error ? reject(error) : resolve(),
        );
      });

      await mongoose.disconnect();
    }
  },
);
