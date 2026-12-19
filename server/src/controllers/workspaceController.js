
import { createHash } from "node:crypto";

import User from "../models/User.js";
import Workspace from "../models/Workspace.js";
import WorkspaceInvitation from "../models/WorkspaceInvitation.js";
import WorkspaceMember from "../models/WorkspaceMember.js";

import {
  notifyWorkspaceChanged,
  notifyInvitationRecipient,
} from "../realtime/socket.js";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Realtime notification failures must not break API operations.
function sendRealtime(task) {
  try {
    Promise.resolve()
      .then(task)
      .catch((error) => {
        console.error("[Workspace Realtime]", error);
      });
  } catch (error) {
    console.error("[Workspace Realtime]", error);
  }
}

function notifyWorkspace(workspaceId, extraUserIds = []) {
  sendRealtime(() =>
    notifyWorkspaceChanged(workspaceId, extraUserIds)
  );
}

function notifyRecipient(email) {
  sendRealtime(() => notifyInvitationRecipient(email));
}

function notifyWorkspaceAndRecipient(workspaceId, email) {
  notifyWorkspace(workspaceId);
  notifyRecipient(email);
}

function idString(id) {
  return String(id?._id ?? id);
}

function workspaceResponse(workspace, role) {
  return {
    ...workspace.toObject(),
    role,
  };
}

function invitationResponse(invitation) {
  const invitedBy = invitation.invitedBy;
  const workspace = invitation.workspace;

  return {
    id: String(invitation._id),

    workspace:
      workspace &&
      typeof workspace === "object" &&
      workspace.name
        ? {
            id: idString(workspace),
            name: workspace.name,
          }
        : idString(workspace),

    email: invitation.email,

    invitedBy:
      invitedBy &&
      typeof invitedBy === "object" &&
      invitedBy.name
        ? {
            id: idString(invitedBy),
            name: invitedBy.name,
            email: invitedBy.email,
          }
        : idString(invitedBy),

    role: invitation.role,
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
    updatedAt: invitation.updatedAt,
  };
}

function memberResponse(member) {
  const user = member.user;

  return {
    id: String(member._id),

    user:
      user &&
      typeof user === "object" &&
      user.name
        ? {
            id: idString(user),
            name: user.name,
            email: user.email,
          }
        : idString(user),

    role: member.role,
    joinedAt: member.joinedAt,
  };
}

function permissionDenied(res) {
  return res.status(403).json({
    status: "error",
    message: "You do not have permission to manage this member",
  });
}

// ======================================================
// WORKSPACE LIST
// ======================================================

export async function listWorkspaces(req, res) {
  const memberships = await WorkspaceMember.find({
    user: req.user._id,
  })
    .select("workspace role")
    .lean();

  const roleByWorkspaceId = new Map(
    memberships.map((member) => [
      String(member.workspace),
      member.role,
    ])
  );

  const workspaces = await Workspace.find({
    $or: [
      { owner: req.user._id },
      {
        _id: {
          $in: memberships.map((member) => member.workspace),
        },
      },
    ],
  }).sort({ createdAt: -1 });

  return res.status(200).json({
    status: "success",
    data: {
      workspaces: workspaces.map((workspace) =>
        workspaceResponse(
          workspace,
          String(workspace.owner) === String(req.user._id)
            ? "owner"
            : roleByWorkspaceId.get(String(workspace._id))
        )
      ),
    },
  });
}

// ======================================================
// CREATE WORKSPACE
// ======================================================

export async function createWorkspace(req, res) {
  const workspace = new Workspace({
    ...req.validatedWorkspace,
    owner: req.user._id,
  });

  await workspace.save();

  try {
    await WorkspaceMember.create({
      workspace: workspace._id,
      user: req.user._id,
      role: "owner",
    });
  } catch (error) {
    await workspace.deleteOne();
    throw error;
  }

  notifyWorkspace(workspace._id);

  return res.status(201).json({
    status: "success",
    data: {
      workspace: workspaceResponse(workspace, "owner"),
    },
  });
}

// ======================================================
// GET WORKSPACE
// ======================================================

export function getWorkspace(req, res) {
  return res.status(200).json({
    status: "success",
    data: {
      workspace: workspaceResponse(
        req.workspace,
        req.workspaceRole
      ),
    },
  });
}

// ======================================================
// UPDATE WORKSPACE
// ======================================================

export async function updateWorkspace(req, res) {
  req.workspace.set(req.validatedWorkspace);

  await req.workspace.save();

  notifyWorkspace(req.workspace._id);

  return res.status(200).json({
    status: "success",
    data: {
      workspace: workspaceResponse(
        req.workspace,
        req.workspaceRole
      ),
    },
  });
}

// ======================================================
// DELETE WORKSPACE
// ======================================================

export async function deleteWorkspace(req, res) {
  const workspaceId = req.workspace._id;

  // Capture users before deleting memberships.
  const [members, invitations] = await Promise.all([
    WorkspaceMember.find({
      workspace: workspaceId,
    })
      .select("user")
      .lean(),

    WorkspaceInvitation.find({
      workspace: workspaceId,
    })
      .select("email")
      .lean(),
  ]);

  const workspace = await Workspace.findOneAndDelete({
    _id: workspaceId,
    owner: req.user._id,
  });

  if (!workspace) {
    return res.status(404).json({
      status: "error",
      message: "Workspace not found",
    });
  }

  await Promise.all([
    WorkspaceMember.deleteMany({
      workspace: workspaceId,
    }),

    WorkspaceInvitation.deleteMany({
      workspace: workspaceId,
    }),
  ]);

  const affectedUserIds = [
    workspace.owner,
    ...members.map((member) => member.user),
  ];

  // Deleted workspaces cannot be queried for members,
  // so explicitly include previously affected users.
  notifyWorkspace(workspaceId, affectedUserIds);

  const recipientEmails = new Set(
    invitations.map((invitation) =>
      invitation.email.trim().toLowerCase()
    )
  );

  for (const email of recipientEmails) {
    notifyRecipient(email);
  }

  return res.status(200).json({
    status: "success",
    message: "Workspace deleted",
  });
}

// ======================================================
// LIST MEMBERS
// ======================================================

export async function listMembers(req, res) {
  const members = await WorkspaceMember.find({
    workspace: req.workspace._id,
  })
    .populate("user", "name email")
    .sort({ joinedAt: 1 });

  return res.status(200).json({
    status: "success",
    data: {
      members: members.map(memberResponse),
    },
  });
}

// ======================================================
// UPDATE MEMBER ROLE
// ======================================================

export async function updateMemberRole(req, res) {
  const member = await WorkspaceMember.findOne({
    _id: req.params.memberId,
    workspace: req.workspace._id,
  });

  if (!member) {
    return res.status(404).json({
      status: "error",
      message: "Workspace member not found",
    });
  }

  if (
    member.role === "owner" ||
    String(member.user) === String(req.workspace.owner)
  ) {
    return res.status(409).json({
      status: "error",
      message: "The workspace owner cannot be demoted",
    });
  }

  if (
    req.workspaceRole === "admin" &&
    (
      member.role === "admin" ||
      req.validatedMemberRole === "admin"
    )
  ) {
    return permissionDenied(res);
  }

  member.role = req.validatedMemberRole;

  await member.save();

  notifyWorkspace(req.workspace._id);

  return res.status(200).json({
    status: "success",
    data: {
      member: memberResponse(member),
    },
  });
}

// ======================================================
// REMOVE MEMBER
// ======================================================

export async function removeMember(req, res) {
  const member = await WorkspaceMember.findOne({
    _id: req.params.memberId,
    workspace: req.workspace._id,
  });

  if (!member) {
    return res.status(404).json({
      status: "error",
      message: "Workspace member not found",
    });
  }

  if (
    member.role === "owner" ||
    String(member.user) === String(req.workspace.owner)
  ) {
    return res.status(409).json({
      status: "error",
      message: "The workspace owner cannot be removed",
    });
  }

  if (
    req.workspaceRole === "admin" &&
    member.role === "admin"
  ) {
    return permissionDenied(res);
  }

  const removedUserId = member.user;

  await member.deleteOne();

  // Include removed user because they are no longer
  // present in the workspace membership collection.
  notifyWorkspace(req.workspace._id, [removedUserId]);

  return res.status(200).json({
    status: "success",
    message: "Workspace member removed",
  });
}

// ======================================================
// CREATE INVITATION
// ======================================================

export async function createInvitation(req, res) {
  const { role } = req.validatedInvitation;

  const email = req.validatedInvitation.email
    .trim()
    .toLowerCase();

  if (
    role === "admin" &&
    req.workspaceRole !== "owner"
  ) {
    return permissionDenied(res);
  }

  const recipient = await User.findOne({
    email,
  }).select("_id");

  if (
    recipient &&
    await WorkspaceMember.exists({
      workspace: req.workspace._id,
      user: recipient._id,
    })
  ) {
    return res.status(409).json({
      status: "error",
      message: "This user is already a workspace member",
    });
  }

  const now = new Date();

  await WorkspaceInvitation.updateMany(
    {
      workspace: req.workspace._id,
      email,
      status: "pending",
      expiresAt: { $lte: now },
    },
    {
      $set: { status: "expired" },
    }
  );

  const existingInvitation =
    await WorkspaceInvitation.exists({
      workspace: req.workspace._id,
      email,
      status: "pending",
      expiresAt: { $gt: now },
    });

  if (existingInvitation) {
    return res.status(409).json({
      status: "error",
      message: "A pending invitation already exists for this email",
    });
  }

  const { token, tokenHash } =
    WorkspaceInvitation.generateToken();

  const invitation = await WorkspaceInvitation.create({
    workspace: req.workspace._id,
    email,
    invitedBy: req.user._id,
    role,
    tokenHash,
    expiresAt: new Date(
      now.getTime() + INVITATION_TTL_MS
    ),
  });

  notifyWorkspaceAndRecipient(
    req.workspace._id,
    email
  );

  return res.status(201).json({
    status: "success",
    data: {
      invitation: invitationResponse(invitation),
      token,
    },
  });
}

// ======================================================
// LIST WORKSPACE INVITATIONS
// ======================================================

export async function listWorkspaceInvitations(req, res) {
  const now = new Date();

  await WorkspaceInvitation.updateMany(
    {
      workspace: req.workspace._id,
      status: "pending",
      expiresAt: { $lte: now },
    },
    {
      $set: { status: "expired" },
    }
  );

  const invitations = await WorkspaceInvitation.find({
    workspace: req.workspace._id,
  })
    .populate("invitedBy", "name email")
    .sort({ createdAt: -1 });

  return res.status(200).json({
    status: "success",
    data: {
      invitations: invitations.map(invitationResponse),
    },
  });
}

// ======================================================
// LIST MY INVITATIONS
// ======================================================

export async function listMyInvitations(req, res) {
  const email = req.user.email.trim().toLowerCase();
  const now = new Date();

  await WorkspaceInvitation.updateMany(
    {
      email,
      status: "pending",
      expiresAt: { $lte: now },
    },
    {
      $set: { status: "expired" },
    }
  );

  const invitations = await WorkspaceInvitation.find({
    email,
    status: "pending",
    expiresAt: { $gt: now },
  })
    .populate("workspace", "name")
    .sort({ createdAt: -1 });

  return res.status(200).json({
    status: "success",
    data: {
      invitations: invitations.map(invitationResponse),
    },
  });
}

// ======================================================
// REVOKE INVITATION
// ======================================================

export async function revokeInvitation(req, res) {
  const invitation = await WorkspaceInvitation.findOne({
    _id: req.params.invitationId,
    workspace: req.workspace._id,
  });

  if (!invitation) {
    return res.status(404).json({
      status: "error",
      message: "Invitation not found",
    });
  }

  if (
    invitation.role === "admin" &&
    req.workspaceRole !== "owner"
  ) {
    return permissionDenied(res);
  }

  if (invitation.status !== "pending") {
    return res.status(409).json({
      status: "error",
      message: "Invitation is no longer pending",
    });
  }

  if (invitation.expiresAt <= new Date()) {
    invitation.status = "expired";
    await invitation.save();

    notifyWorkspaceAndRecipient(
      req.workspace._id,
      invitation.email
    );

    return res.status(410).json({
      status: "error",
      message: "Invitation has expired",
    });
  }

  invitation.status = "revoked";

  await invitation.save();

  notifyWorkspaceAndRecipient(
    req.workspace._id,
    invitation.email
  );

  return res.status(200).json({
    status: "success",
    data: {
      invitation: invitationResponse(invitation),
    },
  });
}

// ======================================================
// FIND PENDING INVITATION
// ======================================================

async function findPendingInvitation(req, res) {
  const tokenHash = createHash("sha256")
    .update(req.validatedInvitationToken)
    .digest("hex");

  const email = req.user.email.trim().toLowerCase();

  const invitation = await WorkspaceInvitation.findOne({
    tokenHash,
    email,
  });

  if (!invitation) {
    res.status(404).json({
      status: "error",
      message: "Invitation not found",
    });

    return null;
  }

  if (invitation.status !== "pending") {
    res.status(409).json({
      status: "error",
      message: "Invitation is no longer pending",
    });

    return null;
  }

  if (invitation.expiresAt <= new Date()) {
    await WorkspaceInvitation.updateOne(
      {
        _id: invitation._id,
        status: "pending",
        expiresAt: { $lte: new Date() },
      },
      {
        $set: { status: "expired" },
      }
    );

    notifyWorkspaceAndRecipient(
      invitation.workspace,
      invitation.email
    );

    res.status(410).json({
      status: "error",
      message: "Invitation has expired",
    });

    return null;
  }

  return invitation;
}

// ======================================================
// ACCEPT INVITATION
// ======================================================

export async function acceptInvitation(req, res) {
  const invitation = await findPendingInvitation(req, res);

  if (!invitation) return;

  const now = new Date();

  // Atomically claim a valid pending invitation.
  const claimedInvitation =
    await WorkspaceInvitation.findOneAndUpdate(
      {
        _id: invitation._id,
        status: "pending",
        expiresAt: { $gt: now },
      },
      {
        $set: { status: "accepted" },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

  if (!claimedInvitation) {
    return res.status(409).json({
      status: "error",
      message: "Invitation is no longer available",
    });
  }

  try {
    const workspace = await Workspace.findById(
      invitation.workspace
    );

    if (!workspace) {
      await WorkspaceInvitation.updateOne(
        {
          _id: invitation._id,
          status: "accepted",
        },
        {
          $set: { status: "revoked" },
        }
      );

      notifyRecipient(invitation.email);

      return res.status(404).json({
        status: "error",
        message: "Workspace no longer exists",
      });
    }

    const existingMember = await WorkspaceMember.findOne({
      workspace: invitation.workspace,
      user: req.user._id,
    });

    if (existingMember) {
      notifyWorkspaceAndRecipient(
        invitation.workspace,
        invitation.email
      );

      return res.status(409).json({
        status: "error",
        message: "You are already a workspace member",
      });
    }

    const member = await WorkspaceMember.create({
      workspace: invitation.workspace,
      user: req.user._id,
      role: invitation.role,
    });

    // Notify owner, admins, members, and invited user.
    notifyWorkspace(
      invitation.workspace,
      [req.user._id]
    );

    notifyRecipient(invitation.email);

    return res.status(200).json({
      status: "success",
      data: {
        invitation: invitationResponse(claimedInvitation),

        workspace: {
          id: String(workspace._id),
          name: workspace.name,
        },

        member: memberResponse(member),
      },
    });
  } catch (error) {
    // Restore invitation only if membership was not created.
    const membershipExists =
      await WorkspaceMember.exists({
        workspace: invitation.workspace,
        user: req.user._id,
      });

    if (!membershipExists) {
      await WorkspaceInvitation.updateOne(
        {
          _id: invitation._id,
          status: "accepted",
        },
        {
          $set: { status: "pending" },
        }
      );
    }

    if (error?.code === 11000) {
      return res.status(409).json({
        status: "error",
        message: "You are already a workspace member",
      });
    }

    throw error;
  }
}

// ======================================================
// REJECT INVITATION
// ======================================================

export async function rejectInvitation(req, res) {
  const invitation = await findPendingInvitation(req, res);

  if (!invitation) return;

  const rejectedInvitation =
    await WorkspaceInvitation.findOneAndUpdate(
      {
        _id: invitation._id,
        status: "pending",
        expiresAt: { $gt: new Date() },
      },
      {
        $set: { status: "rejected" },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

  if (!rejectedInvitation) {
    return res.status(409).json({
      status: "error",
      message: "Invitation is no longer pending",
    });
  }

  notifyWorkspaceAndRecipient(
    invitation.workspace,
    invitation.email
  );

  return res.status(200).json({
    status: "success",
    data: {
      invitation: invitationResponse(rejectedInvitation),
    },
  });
}
