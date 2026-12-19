
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import User from "../models/User.js";
import Workspace from "../models/Workspace.js";
import WorkspaceMember from "../models/WorkspaceMember.js";
import { getRequiredEnv } from "../config/env.js";

/**
 * DevTrack Real-Time Service
 *
 * Features:
 * - JWT-authenticated connections
 * - Private user rooms
 * - Workspace change notifications
 * - Invitation notifications
 * - Multi-device synchronization
 * - Reconnection support
 * - Safe error handling
 */

const EVENTS = Object.freeze({
  CONNECTED: "realtime:connected",
  WORKSPACE_CHANGED: "workspaces:changed",
  INVITATION_CHANGED: "invitations:changed",
});

const DEFAULT_ORIGIN = "http://localhost:5173";

let io = null;

function userRoom(userId) {
  return `user:${String(userId)}`;
}

function normalizeEmail(email) {
  if (typeof email !== "string") return null;

  const normalized = email.trim().toLowerCase();

  return normalized || null;
}

function isValidObjectId(value) {
  return mongoose.isValidObjectId(value);
}

function createEventPayload(type, workspaceId = null) {
  return {
    type,
    workspaceId: workspaceId ? String(workspaceId) : null,
    timestamp: new Date().toISOString(),
  };
}

function emitToUsers(userIds, event, payload) {
  if (!io) return false;

  const rooms = new Set();

  for (const userId of userIds) {
    if (userId && isValidObjectId(userId)) {
      rooms.add(userRoom(userId));
    }
  }

  if (rooms.size === 0) return false;

  io.to([...rooms]).emit(event, payload);

  return true;
}

async function authenticateSocket(socket, next) {
  try {
    const token = socket.handshake.auth?.token;

    if (
      typeof token !== "string" ||
      token.length === 0 ||
      token.length > 4096
    ) {
      return next(new Error("Authentication required"));
    }

    const payload = jwt.verify(
      token,
      getRequiredEnv("JWT_SECRET", { minLength: 32 }),
      {
        algorithms: ["HS256"],
      }
    );

    if (
      !payload ||
      typeof payload === "string" ||
      typeof payload.sub !== "string" ||
      !isValidObjectId(payload.sub)
    ) {
      return next(new Error("Invalid authentication token"));
    }

    const user = await User.findById(payload.sub)
      .select("_id")
      .lean();

    if (!user) {
      return next(new Error("User account not found"));
    }

    socket.data.userId = String(user._id);

    return next();
  } catch (error) {
    if (
      error instanceof jwt.TokenExpiredError ||
      error instanceof jwt.JsonWebTokenError
    ) {
      return next(new Error("Invalid or expired token"));
    }

    console.error(
      "[Realtime] Authentication failed:",
      error.message
    );

    return next(new Error("Authentication failed"));
  }
}

export function initializeRealtime(httpServer) {
  if (!httpServer) {
    throw new Error(
      "HTTP server is required to initialize Socket.IO"
    );
  }

  if (io) {
    return io;
  }

  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_ORIGIN || DEFAULT_ORIGIN,
      methods: ["GET", "POST"],
    },

    transports: ["websocket", "polling"],

    pingInterval: 25000,
    pingTimeout: 20000,

    maxHttpBufferSize: 100000,

    serveClient: false,

    connectionStateRecovery: {
      maxDisconnectionDuration: 120000,
      skipMiddlewares: false,
    },
  });

  io.use(authenticateSocket);

  io.on("connection", (socket) => {
    const userId = socket.data.userId;

    socket.join(userRoom(userId));

    socket.emit(
      EVENTS.CONNECTED,
      createEventPayload("connected")
    );

    console.info(
      `[Realtime] Connected: ${socket.id}`
    );

    socket.on("disconnect", (reason) => {
      console.info(
        `[Realtime] Disconnected: ${socket.id} (${reason})`
      );
    });

    socket.on("error", (error) => {
      console.error(
        `[Realtime] Socket error: ${error.message}`
      );
    });
  });

  console.info("[Realtime] Socket.IO initialized");

  return io;
}

/**
 * Notify all current workspace members and explicitly
 * supplied former members.
 *
 * The frontend should re-fetch protected workspace APIs
 * when this event arrives.
 */
export async function notifyWorkspaceChanged(
  workspaceId,
  extraUserIds = []
) {
  if (!io) return false;

  if (!isValidObjectId(workspaceId)) {
    throw new Error("Invalid workspace ID");
  }

  const [workspace, members] = await Promise.all([
    Workspace.findById(workspaceId)
      .select("owner")
      .lean(),

    WorkspaceMember.find({
      workspace: workspaceId,
    })
      .select("user")
      .lean(),
  ]);

  const recipients = new Set();

  if (workspace?.owner) {
    recipients.add(String(workspace.owner));
  }

  for (const member of members) {
    recipients.add(String(member.user));
  }

  for (const userId of extraUserIds) {
    if (isValidObjectId(userId)) {
      recipients.add(String(userId));
    }
  }

  const payload = createEventPayload(
    "workspace_updated",
    workspaceId
  );

  return emitToUsers(
    recipients,
    EVENTS.WORKSPACE_CHANGED,
    payload
  );
}

/**
 * Notify a registered user that their invitation
 * list may have changed.
 *
 * No invitation token or private data is broadcast.
 */
export async function notifyInvitationRecipient(email) {
  if (!io) return false;

  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail) return false;

  const user = await User.findOne({
    email: normalizedEmail,
  })
    .select("_id")
    .lean();

  if (!user) return false;

  const payload = createEventPayload(
    "invitation_updated"
  );

  return emitToUsers(
    [user._id],
    EVENTS.INVITATION_CHANGED,
    payload
  );
}

/**
 * Gracefully close Socket.IO.
 * Useful during shutdown and integration tests.
 */
export async function closeRealtime() {
  if (!io) return;

  const instance = io;

  io = null;

  await new Promise((resolve) => {
    instance.close(() => resolve());
  });

  console.info("[Realtime] Socket.IO closed");
}

export { EVENTS as REALTIME_EVENTS };
