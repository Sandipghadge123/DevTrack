
import api from './client'

export const workspaceApi = {
  list: () => api.get('/workspaces'),

  get: (workspaceId) =>
    api.get(`/workspaces/${workspaceId}`),

  create: (data) =>
    api.post('/workspaces', data),

  update: (workspaceId, data) =>
    api.patch(`/workspaces/${workspaceId}`, data),

  remove: (workspaceId) =>
    api.delete(`/workspaces/${workspaceId}`),

  members: (workspaceId) =>
    api.get(`/workspaces/${workspaceId}/members`),

  updateMemberRole: (workspaceId, memberId, role) =>
    api.patch(
      `/workspaces/${workspaceId}/members/${memberId}`,
      { role },
    ),

  removeMember: (workspaceId, memberId) =>
    api.delete(
      `/workspaces/${workspaceId}/members/${memberId}`,
    ),

  invitations: (workspaceId) =>
    api.get(`/workspaces/${workspaceId}/invitations`),

  myInvitations: () =>
    api.get('/workspaces/invitations'),

  invite: (workspaceId, data) =>
    api.post(`/workspaces/${workspaceId}/invitations`, data),

  revokeInvitation: (workspaceId, invitationId) =>
    api.delete(
      `/workspaces/${workspaceId}/invitations/${invitationId}`,
    ),

  acceptInvitation: (token) =>
    api.post('/workspaces/invitations/accept', { token }),

  rejectInvitation: (token) =>
    api.post('/workspaces/invitations/reject', { token }),
}
