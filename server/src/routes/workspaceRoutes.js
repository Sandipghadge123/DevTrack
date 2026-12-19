import { Router } from "express";
import {
  acceptInvitation,
  createInvitation,
  createWorkspace,
  deleteWorkspace,
  getWorkspace,
  listMembers,
  listMyInvitations,
  listWorkspaceInvitations,
  listWorkspaces,
  rejectInvitation,
  removeMember,
  revokeInvitation,
  updateMemberRole,
  updateWorkspace,
} from "../controllers/workspaceController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireWorkspacePermission } from "../middleware/workspaceAccess.js";
import {
  validateInvitationCreate,
  validateInvitationToken,
  validateMemberRoleUpdate,
  validateObjectIdParam,
  validateWorkspaceCreate,
  validateWorkspaceUpdate,
} from "../validators/workspaceValidators.js";

const router = Router();

router.use(requireAuth);
router.get("/invitations", listMyInvitations);
router.post("/invitations/accept", validateInvitationToken, acceptInvitation);
router.post("/invitations/reject", validateInvitationToken, rejectInvitation);

router.route("/")
  .get(listWorkspaces)
  .post(validateWorkspaceCreate, createWorkspace);
router.get(
  "/:workspaceId",
  validateObjectIdParam("workspaceId"),
  requireWorkspacePermission("readWorkspace"),
  getWorkspace,
);
router.patch(
  "/:workspaceId",
  validateObjectIdParam("workspaceId"),
  requireWorkspacePermission("updateWorkspace"),
  validateWorkspaceUpdate,
  updateWorkspace,
);
router.delete(
  "/:workspaceId",
  validateObjectIdParam("workspaceId"),
  requireWorkspacePermission("deleteWorkspace"),
  deleteWorkspace,
);

router.get(
  "/:workspaceId/members",
  validateObjectIdParam("workspaceId"),
  requireWorkspacePermission("readMembers"),
  listMembers,
);
router.patch(
  "/:workspaceId/members/:memberId",
  validateObjectIdParam("workspaceId"),
  validateObjectIdParam("memberId"),
  requireWorkspacePermission("manageMembers"),
  validateMemberRoleUpdate,
  updateMemberRole,
);
router.delete(
  "/:workspaceId/members/:memberId",
  validateObjectIdParam("workspaceId"),
  validateObjectIdParam("memberId"),
  requireWorkspacePermission("manageMembers"),
  removeMember,
);

router.get(
  "/:workspaceId/invitations",
  validateObjectIdParam("workspaceId"),
  requireWorkspacePermission("readInvitations"),
  listWorkspaceInvitations,
);
router.post(
  "/:workspaceId/invitations",
  validateObjectIdParam("workspaceId"),
  requireWorkspacePermission("manageInvitations"),
  validateInvitationCreate,
  createInvitation,
);
router.delete(
  "/:workspaceId/invitations/:invitationId",
  validateObjectIdParam("workspaceId"),
  validateObjectIdParam("invitationId"),
  requireWorkspacePermission("manageInvitations"),
  revokeInvitation,
);

export default router;
