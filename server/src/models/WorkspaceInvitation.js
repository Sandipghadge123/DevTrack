import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";

const workspaceInvitationSchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ["admin", "member", "viewer"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected", "expired", "revoked"],
      default: "pending",
    },
    tokenHash: {
      type: String,
      required: true,
      select: false,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true },
);

workspaceInvitationSchema.index({ tokenHash: 1 }, { unique: true });
workspaceInvitationSchema.index({ workspace: 1, status: 1, createdAt: -1 });
workspaceInvitationSchema.index(
  { email: 1, expiresAt: 1 },
  { partialFilterExpression: { status: "pending" } },
);

workspaceInvitationSchema.statics.generateToken = function generateToken() {
  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  return { token, tokenHash };
};

const WorkspaceInvitation = mongoose.model("WorkspaceInvitation", workspaceInvitationSchema);

export default WorkspaceInvitation;
