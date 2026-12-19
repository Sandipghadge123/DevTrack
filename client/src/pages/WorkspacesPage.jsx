
import { useCallback, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import {
  Building2,
  Plus,
  Users,
  Mail,
  Trash2,
  Check,
  X,
  RefreshCw,
  Pencil,
  Shield,
} from 'lucide-react'

import { workspaceApi } from '../api/workspaces'
import { getErrorMessage } from '../api/client'
import '../Workspaces.css'

const roles = ['admin', 'member', 'viewer']

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  'http://localhost:5000'

function getId(item) {
  return String(item?._id || item?.id || '')
}

function getData(response, key, fallback) {
  return response.data?.data?.[key] ?? fallback
}

export default function WorkspacesPage() {
  const [workspaces, setWorkspaces] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [workspace, setWorkspace] = useState(null)
  const [members, setMembers] = useState([])
  const [invitations, setInvitations] = useState([])
  const [myInvitations, setMyInvitations] = useState([])

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('member')
  const [inviteToken, setInviteToken] = useState('')

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [connected, setConnected] = useState(false)

  const selectedIdRef = useRef('')
  const refreshTimerRef = useRef(null)
  const requestVersionRef = useRef(0)
  const mountedRef = useRef(false)
  const refreshRef = useRef(null)

  const role = workspace?.role
  const canManage = role === 'owner' || role === 'admin'
  const isOwner = role === 'owner'

  function notify(text) {
    setMessage(text)
    setError('')
  }

  function fail(err) {
    setError(getErrorMessage(err))
    setMessage('')
  }

  const loadList = useCallback(async () => {
    const [workspaceResponse, inviteResponse] =
      await Promise.all([
        workspaceApi.list(),
        workspaceApi.myInvitations(),
      ])

    const list = getData(
      workspaceResponse,
      'workspaces',
      []
    )

    const receivedInvitations = getData(
      inviteResponse,
      'invitations',
      []
    )

    if (!mountedRef.current) return null

    setWorkspaces(list)
    setMyInvitations(receivedInvitations)

    const currentId = selectedIdRef.current

    const nextId = list.some(
      (item) => getId(item) === currentId
    )
      ? currentId
      : getId(list[0])

    if (nextId !== currentId) {
      selectedIdRef.current = nextId
      setSelectedId(nextId)
    }

    return nextId
  }, [])

  const loadSelected = useCallback(async (workspaceId) => {
    const id = workspaceId ?? selectedIdRef.current

    const version = ++requestVersionRef.current

    if (!id) {
      if (mountedRef.current) {
        setWorkspace(null)
        setMembers([])
        setInvitations([])
      }
      return
    }

    try {
      const [details, memberResponse] =
        await Promise.all([
          workspaceApi.get(id),
          workspaceApi.members(id),
        ])

      if (
        !mountedRef.current ||
        version !== requestVersionRef.current ||
        selectedIdRef.current !== id
      ) {
        return
      }

      const current = getData(
        details,
        'workspace',
        null
      )

      const memberList = getData(
        memberResponse,
        'members',
        []
      )

      let invitationList = []

      if (
        current?.role === 'owner' ||
        current?.role === 'admin'
      ) {
        const response =
          await workspaceApi.invitations(id)

        invitationList = getData(
          response,
          'invitations',
          []
        )
      }

      if (
        !mountedRef.current ||
        version !== requestVersionRef.current ||
        selectedIdRef.current !== id
      ) {
        return
      }

      setWorkspace(current)
      setMembers(memberList)
      setInvitations(invitationList)
    } catch (err) {
      if (
        !mountedRef.current ||
        version !== requestVersionRef.current ||
        selectedIdRef.current !== id
      ) {
        return
      }

      const status = err?.response?.status

      if (status === 403 || status === 404) {
        setWorkspace(null)
        setMembers([])
        setInvitations([])
      } else {
        console.error(
          '[DevTrack] Workspace loading failed:',
          err
        )
        setError(getErrorMessage(err))
      }
    }
  }, [])

  const refreshAll = useCallback(async () => {
    const nextId = await loadList()

    if (!mountedRef.current || nextId === null) {
      return
    }

    await loadSelected(nextId)
  }, [loadList, loadSelected])

useEffect(() => {
  refreshRef.current = refreshAll

  return () => {
    refreshRef.current = null
  }
}, [refreshAll])
  // ===================================================
  // INITIAL DATA LOADING
  // ===================================================

  useEffect(() => {
    mountedRef.current = true

    async function initialize() {
      setLoading(true)

      try {
        await refreshRef.current?.()
      } catch (err) {
        if (mountedRef.current) {
          setError(getErrorMessage(err))
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false)
        }
      }
    }

    void initialize()

    return () => {
      mountedRef.current = false
      requestVersionRef.current += 1
    }
  }, [])

  // ===================================================
  // SELECTED WORKSPACE CHANGE
  // ===================================================

useEffect(() => {
  selectedIdRef.current = selectedId

  // Invalidate older workspace requests.
  requestVersionRef.current += 1

  // Fetching asynchronously updates the workspace state.
  const timer = setTimeout(() => {
    void loadSelected(selectedId)
  }, 0)

  return () => {
    clearTimeout(timer)
    requestVersionRef.current += 1
  }
}, [selectedId, loadSelected])

  // ===================================================
  // SOCKET.IO REAL-TIME SYNCHRONIZATION
  // ===================================================

  useEffect(() => {
    const token = window.localStorage.getItem(
      'devtrack_token'
    )

    if (!token) return undefined

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    })

    let active = true

    function scheduleRefresh() {
      if (!active) return

      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current)
      }

      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null

        if (!active) return

        Promise.resolve(refreshRef.current?.())
          .catch((err) => {
            console.error(
              '[DevTrack Realtime] Refresh failed:',
              err
            )
          })
      }, 250)
    }

    function onConnect() {
      if (!active) return

      setConnected(true)

      console.info(
        '[DevTrack Realtime] Connected:',
        socket.id
      )

      scheduleRefresh()
    }

    function onDisconnect(reason) {
      if (!active) return

      setConnected(false)

      console.info(
        '[DevTrack Realtime] Disconnected:',
        reason
      )
    }

    function onConnectError(err) {
      if (!active) return

      setConnected(false)

      console.error(
        '[DevTrack Realtime] Connection error:',
        err.message
      )
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onConnectError)

    socket.on('workspaces:changed', scheduleRefresh)
    socket.on('invitations:changed', scheduleRefresh)

    socket.connect()

    return () => {
      active = false

      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = null
      }

      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)

      socket.off(
        'workspaces:changed',
        scheduleRefresh
      )

      socket.off(
        'invitations:changed',
        scheduleRefresh
      )

      socket.disconnect()
    }
  }, [])

  // ===================================================
  // ACTION RUNNER
  // ===================================================

  async function run(action, successText) {
    if (busy) return

    setBusy(true)
    setError('')

    try {
      await action()
      await refreshAll()
      notify(successText)
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  // ===================================================
  // WORKSPACE ACTIONS
  // ===================================================

  async function createWorkspace(event) {
    event.preventDefault()

    if (!name.trim()) return

    await run(async () => {
      const response = await workspaceApi.create({
        name: name.trim(),
        description: description.trim(),
      })

      const created = getData(
        response,
        'workspace',
        null
      )

      const newId = getId(created)

      if (newId) {
        selectedIdRef.current = newId
        setSelectedId(newId)
      }

      setName('')
      setDescription('')
      setEditing(false)
    }, 'Workspace created successfully.')
  }

  async function saveWorkspace(event) {
    event.preventDefault()

    const id = selectedIdRef.current

    await run(async () => {
      await workspaceApi.update(id, {
        name: name.trim(),
        description: description.trim(),
      })

      setEditing(false)
    }, 'Workspace updated successfully.')
  }

  async function deleteWorkspace() {
    if (
      !window.confirm(
        'Delete this workspace? This action cannot be undone.'
      )
    ) {
      return
    }

    const id = selectedIdRef.current

    await run(async () => {
      await workspaceApi.remove(id)

      selectedIdRef.current = ''
      setSelectedId('')
      setWorkspace(null)
      setMembers([])
      setInvitations([])
      setEditing(false)
      setInviteToken('')
    }, 'Workspace deleted.')
  }

  // ===================================================
  // INVITATION ACTIONS
  // ===================================================

  async function inviteMember(event) {
    event.preventDefault()

    const id = selectedIdRef.current

    await run(async () => {
      const response = await workspaceApi.invite(id, {
        email: inviteEmail.trim(),
        role: inviteRole,
      })

      setInviteToken(
        getData(response, 'token', '')
      )

      setInviteEmail('')
    }, 'Invitation created. Share the token securely.')
  }

  async function respondToInvitation(invitation, accept) {
    const token = window.prompt(
      'Paste the invitation token shared by the workspace admin:'
    )

    if (!token?.trim()) return

    await run(
      () =>
        accept
          ? workspaceApi.acceptInvitation(token.trim())
          : workspaceApi.rejectInvitation(token.trim()),
      accept
        ? 'Invitation accepted.'
        : 'Invitation rejected.'
    )
  }

  // ===================================================
  // MEMBER ACTIONS
  // ===================================================

  async function changeRole(member, newRole) {
    const id = selectedIdRef.current

    await run(
      () =>
        workspaceApi.updateMemberRole(
          id,
          getId(member),
          newRole
        ),
      'Member role updated.'
    )
  }

  async function removeMember(member) {
    if (!window.confirm('Remove this member?')) {
      return
    }

    const id = selectedIdRef.current

    await run(
      () =>
        workspaceApi.removeMember(
          id,
          getId(member)
        ),
      'Member removed.'
    )
  }

  // ===================================================
  // UI
  // ===================================================

  return (
    <div className="workspace-page">
      {message && (
        <p role="status" className="workspace-notice">
          {message}
        </p>
      )}

      {error && (
        <p role="alert" className="workspace-error">
          {error}
        </p>
      )}

      <div className="workspace-toolbar">
        <h2>
          <Building2 size={22} />
          Team Workspaces
        </h2>

        <div className="workspace-actions">
          <span
            title={
              connected
                ? 'Real-time connection active'
                : 'Real-time connection offline'
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: connected
                  ? '#22c55e'
                  : '#94a3b8',
              }}
            />

            {connected ? 'Live' : 'Offline'}
          </span>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(
                () => refreshAll(),
                'Workspaces refreshed.'
              )
            }
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <p>Loading workspaces...</p>
      ) : (
        <>
          {/* WORKSPACE SELECTOR */}

          <section className="workspace-section">
            <h3>Your Workspaces</h3>

            <div className="workspace-selector">
              {workspaces.map((item) => (
                <button
                  type="button"
                  key={getId(item)}
                  onClick={() =>
                    setSelectedId(getId(item))
                  }
                  className={
                    selectedId === getId(item)
                      ? 'workspace-selected'
                      : ''
                  }
                >
                  <Building2 size={17} />
                  {item.name}
                </button>
              ))}
            </div>

            {workspaces.length === 0 && (
              <p>
                No workspaces yet. Create your first one.
              </p>
            )}
          </section>

          {/* CREATE WORKSPACE */}

          <section className="workspace-section">
            <h3>
              <Plus size={18} />
              Create Workspace
            </h3>

            <form onSubmit={createWorkspace}>
              <input
                placeholder="Workspace name"
                value={name}
                onChange={(event) =>
                  setName(event.target.value)
                }
                required
                maxLength={100}
              />

              <input
                placeholder="Description (optional)"
                value={description}
                onChange={(event) =>
                  setDescription(event.target.value)
                }
              />

              <button type="submit" disabled={busy}>
                Create Workspace
              </button>
            </form>
          </section>

          {/* SELECTED WORKSPACE */}

          {workspace && (
            <>
              <section className="workspace-section">
                <div className="workspace-toolbar">
                  <div>
                    <h3>{workspace.name}</h3>

                    <p>{workspace.description}</p>

                    <p>
                      <Shield size={14} />
                      Your role: {role || 'member'}
                    </p>
                  </div>

                  <div className="workspace-actions">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => {
                          setName(workspace.name)
                          setDescription(
                            workspace.description || ''
                          )
                          setEditing(!editing)
                        }}
                      >
                        <Pencil size={15} />
                        Edit
                      </button>
                    )}

                    {isOwner && (
                      <button
                        type="button"
                        onClick={deleteWorkspace}
                        disabled={busy}
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {editing && canManage && (
                  <form onSubmit={saveWorkspace}>
                    <input
                      value={name}
                      onChange={(event) =>
                        setName(event.target.value)
                      }
                      required
                    />

                    <input
                      value={description}
                      onChange={(event) =>
                        setDescription(event.target.value)
                      }
                    />

                    <button
                      type="submit"
                      disabled={busy}
                    >
                      Save Changes
                    </button>
                  </form>
                )}
              </section>

              {/* TEAM MEMBERS */}

              <section className="workspace-section">
                <h3>
                  <Users size={18} />
                  Team Members
                </h3>

                <div className="workspace-members">
                  {members.map((member) => (
                    <div
                      key={getId(member)}
                      className="workspace-member"
                    >
                      <div>
                        <strong>
                          {member.user?.name ||
                            'Team member'}
                        </strong>

                        <p>{member.user?.email}</p>
                      </div>

                      <div className="workspace-actions">
                        {canManage &&
                        member.role !== 'owner' ? (
                          <select
                            value={member.role}
                            disabled={
                              busy ||
                              (role === 'admin' &&
                                member.role === 'admin')
                            }
                            onChange={(event) =>
                              changeRole(
                                member,
                                event.target.value
                              )
                            }
                          >
                            {roles
                              .filter(
                                (item) =>
                                  role === 'owner' ||
                                  item !== 'admin'
                              )
                              .map((item) => (
                                <option
                                  key={item}
                                  value={item}
                                >
                                  {item}
                                </option>
                              ))}
                          </select>
                        ) : (
                          <span>{member.role}</span>
                        )}

                        {canManage &&
                          member.role !== 'owner' &&
                          !(
                            role === 'admin' &&
                            member.role === 'admin'
                          ) && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                removeMember(member)
                              }
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* INVITE MEMBER */}

              {canManage && (
                <section className="workspace-section">
                  <h3>
                    <Mail size={18} />
                    Invite Team Member
                  </h3>

                  <form onSubmit={inviteMember}>
                    <input
                      type="email"
                      placeholder="Member email"
                      value={inviteEmail}
                      onChange={(event) =>
                        setInviteEmail(event.target.value)
                      }
                      required
                    />

                    <select
                      value={inviteRole}
                      onChange={(event) =>
                        setInviteRole(event.target.value)
                      }
                    >
                      {roles
                        .filter(
                          (item) =>
                            isOwner || item !== 'admin'
                        )
                        .map((item) => (
                          <option
                            key={item}
                            value={item}
                          >
                            {item}
                          </option>
                        ))}
                    </select>

                    <button
                      type="submit"
                      disabled={busy}
                    >
                      Send Invitation
                    </button>
                  </form>

                  {inviteToken && (
                    <div className="workspace-token">
                      <p>
                        Invitation token (shown once):
                      </p>

                      <code>{inviteToken}</code>

                      <button
                        type="button"
                        onClick={() =>
                          navigator.clipboard.writeText(
                            inviteToken
                          )
                        }
                      >
                        Copy Token
                      </button>
                    </div>
                  )}

                  <h4>Workspace Invitations</h4>

                  {invitations.map((invitation) => (
                    <div
                      className="workspace-member"
                      key={getId(invitation)}
                    >
                      <span>
                        {invitation.email}
                        {' — '}
                        {invitation.role}
                        {' '}
                        ({invitation.status})
                      </span>

                      {invitation.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () =>
                                workspaceApi.revokeInvitation(
                                  selectedIdRef.current,
                                  getId(invitation)
                                ),
                              'Invitation revoked.'
                            )
                          }
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </section>
              )}
            </>
          )}

          {/* MY INVITATIONS */}

          <section className="workspace-section">
            <h3>
              <Mail size={18} />
              My Invitations
            </h3>

            {myInvitations.length === 0 && (
              <p>No pending invitations.</p>
            )}

            {myInvitations.map((invitation) => (
              <div
                className="workspace-member"
                key={getId(invitation)}
              >
                <div>
                  <strong>
                    {invitation.workspace?.name ||
                      'Workspace'}
                  </strong>

                  <p>Role: {invitation.role}</p>
                </div>

                <div className="workspace-actions">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      respondToInvitation(
                        invitation,
                        true
                      )
                    }
                  >
                    <Check size={15} />
                    Accept
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      respondToInvitation(
                        invitation,
                        false
                      )
                    }
                  >
                    <X size={15} />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  )
}
