import { useCallback, useEffect, useMemo, useState } from 'react'
import { FolderKanban, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import api, { getErrorMessage } from '../api/client'
import { useToast } from '../components/useToast'
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates'
import Modal from '../components/Modal'
import { dateInputValue, formatDate, statusLabel } from '../utils/format'

const statuses = ['planning', 'active', 'completed', 'on-hold']
const blankForm = { name: '', description: '', status: 'planning', dueDate: '' }
const PERSONAL = 'personal'

function workspaceRole(workspace) {
  return workspace?.role || workspace?.myRole || workspace?.userRole || 'viewer'
}

export default function ProjectsPage() {
  const { showToast } = useToast()
  const [projects, setProjects] = useState([])
  const [workspaces, setWorkspaces] = useState([])
  const [selectedWorkspace, setSelectedWorkspace] = useState(PERSONAL)
  const [loading, setLoading] = useState(true)
  const [workspaceLoading, setWorkspaceLoading] = useState(true)
  const [error, setError] = useState('')
  const [workspaceError, setWorkspaceError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(blankForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const activeWorkspace = useMemo(
    () => workspaces.find((item) => item._id === selectedWorkspace),
    [workspaces, selectedWorkspace],
  )
  const role = selectedWorkspace === PERSONAL ? 'owner' : workspaceRole(activeWorkspace)
  const canCreate = selectedWorkspace === PERSONAL || ['owner', 'admin', 'member'].includes(role)
  const canUpdate = canCreate
  const canDelete = selectedWorkspace === PERSONAL || ['owner', 'admin'].includes(role)

  const loadWorkspaces = useCallback(async () => {
    setWorkspaceLoading(true)
    setWorkspaceError('')
    try {
      const { data } = await api.get('/workspaces')
      setWorkspaces(Array.isArray(data?.data?.workspaces) ? data.data.workspaces : [])
    } catch (requestError) {
      setWorkspaceError(getErrorMessage(requestError, 'Workspaces could not be loaded.'))
    } finally {
      setWorkspaceLoading(false)
    }
  }, [])

  const loadProjects = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = {
        ...(search && { search }),
        ...(status && { status }),
        ...(selectedWorkspace !== PERSONAL && { workspaceId: selectedWorkspace }),
      }
      const { data } = await api.get('/projects', { params })
      const items = Array.isArray(data?.data?.projects) ? data.data.projects : []
      // No workspaceId means the backend returns accessible projects of all kinds.
      // Keep this tab strictly personal by filtering the returned records.
      setProjects(selectedWorkspace === PERSONAL ? items.filter((item) => !item.workspace) : items)
    } catch (requestError) {
      setProjects([])
      setError(getErrorMessage(requestError, 'Projects could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [search, status, selectedWorkspace])

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadWorkspaces() }, 0)
    return () => window.clearTimeout(timer)
  }, [loadWorkspaces])

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadProjects() }, 180)
    return () => window.clearTimeout(timer)
  }, [loadProjects])

  useEffect(() => {
    const handleSearch = (event) => setSearch(event.detail || '')
    window.addEventListener('devtrack:global-search', handleSearch)
    return () => window.removeEventListener('devtrack:global-search', handleSearch)
  }, [])

  const counts = useMemo(() => ({
    all: projects.length,
    active: projects.filter((project) => project.status === 'active').length,
    completed: projects.filter((project) => project.status === 'completed').length,
  }), [projects])

  function openCreate() {
    if (!canCreate || workspaceLoading || workspaceError) return
    setEditing(null)
    setForm({ ...blankForm })
    setFormError('')
    setModalOpen(true)
  }

  function openEdit(project) {
    if (!canUpdate) return
    setEditing(project)
    setForm({
      name: project.name || '',
      description: project.description || '',
      status: project.status || 'planning',
      dueDate: dateInputValue(project.dueDate),
    })
    setFormError('')
    setModalOpen(true)
  }

  async function saveProject(event) {
    event.preventDefault()
    if (editing ? !canUpdate : !canCreate) return
    setSaving(true)
    setFormError('')
    const payload = {
      ...form,
      name: form.name.trim(),
      description: form.description.trim(),
      dueDate: form.dueDate || null,
    }
    try {
      if (editing) {
        await api.patch(`/projects/${editing._id}`, payload)
        showToast('Project updated.')
      } else {
        await api.post('/projects', {
          ...payload,
          ...(selectedWorkspace !== PERSONAL && { workspaceId: selectedWorkspace }),
        })
        showToast('Project created.')
      }
      setModalOpen(false)
      await loadProjects()
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'The project could not be saved.'))
    } finally {
      setSaving(false)
    }
  }

  async function deleteProject(project) {
    if (!canDelete) return
    if (!window.confirm(`Delete “${project.name}”? This cannot be undone.`)) return
    try {
      await api.delete(`/projects/${project._id}`)
      showToast('Project deleted.')
      await loadProjects()
    } catch (requestError) {
      showToast(getErrorMessage(requestError, 'The project could not be deleted.'), 'error')
    }
  }

  return (
    <div className="resource-page">
      <div className="resource-toolbar">
        <div className="resource-tabs">
          <span className="resource-tab-active">All projects <i>{counts.all}</i></span>
          <span className="resource-tab-stat">{counts.active} active</span>
          <span className="resource-tab-stat">{counts.completed} completed</span>
        </div>
        {canCreate && !workspaceLoading && !workspaceError && (
          <button type="button" className="button button-primary" onClick={openCreate}>
            <Plus size={16} />New project
          </button>
        )}
      </div>

      <div className="filter-toolbar" style={{ flexWrap: 'wrap' }}>
        <label className="filter-search">
          <Search size={16} />
          <input placeholder="Search projects…" value={search} onChange={(event) => setSearch(event.target.value)} />
          <kbd>⌘ K</kbd>
        </label>
        <select className="filter-select" aria-label="Filter projects by status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          {statuses.map((item) => <option value={item} key={item}>{statusLabel(item)}</option>)}
        </select>
        <select
          className="filter-select"
          aria-label="Choose project workspace"
          value={selectedWorkspace}
          disabled={workspaceLoading}
          onChange={(event) => {
            setSelectedWorkspace(event.target.value)
            setModalOpen(false)
          }}
        >
          <option value={PERSONAL}>My personal projects</option>
          {workspaces.map((item) => <option value={item._id} key={item._id}>{item.name}</option>)}
        </select>
      </div>

      {workspaceError && (
        <div className="form-alert" role="alert">
          {workspaceError} <button type="button" onClick={loadWorkspaces}>Retry</button>
        </div>
      )}
      {!workspaceLoading && !workspaceError && selectedWorkspace !== PERSONAL && (
        <p className="project-description" style={{ marginBottom: 16 }}>
          {activeWorkspace?.name || 'Workspace'} · Your role: {role}
          {role === 'viewer' ? ' · Read-only access' : ''}
        </p>
      )}

      {loading ? <LoadingState label="Loading projects…" /> : error ? <ErrorState message={error} onRetry={loadProjects} /> : projects.length ? (
        <div className="project-grid">
          {projects.map((project, index) => (
            <article className="project-card" key={project._id}>
              <div className="project-card-top">
                <span className={`project-monogram monogram-${index % 4}`}>{project.name?.charAt(0)?.toUpperCase() || 'P'}</span>
                {canUpdate && (
                  <button type="button" className="icon-button project-menu-button" aria-label={`Edit ${project.name}`} onClick={() => openEdit(project)}>
                    <MoreHorizontal size={19} />
                  </button>
                )}
              </div>
              <div className="project-card-title">
                <h2>{project.name}</h2>
                <span className={`status-pill status-${project.status}`}>{statusLabel(project.status)}</span>
              </div>
              <p className="project-description">{project.description || 'A little space for your next big thing.'}</p>
              <div className="project-card-meta">
                <span><span className="meta-dot" />Due {formatDate(project.dueDate)}</span>
                <span>{formatDate(project.updatedAt, { month: 'short', day: 'numeric' })}</span>
              </div>
              {(canUpdate || canDelete) && (
                <div className="project-card-actions">
                  {canUpdate && <button type="button" onClick={() => openEdit(project)}><Pencil size={14} />Edit</button>}
                  {canDelete && <button type="button" onClick={() => deleteProject(project)}><Trash2 size={14} />Delete</button>}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="resource-empty-panel">
          <EmptyState
            icon={FolderKanban}
            title={search || status ? 'No matching projects' : 'No projects yet'}
            description={search || status ? 'Try adjusting your search or status filter.' : canCreate ? 'Create a project to give your ideas a clear place to grow.' : 'You have read-only access to this workspace.'}
            action={!search && !status && canCreate && !workspaceLoading && !workspaceError && (
              <button type="button" className="button button-primary" onClick={openCreate}><Plus size={15} />Create a project</button>
            )}
          />
        </div>
      )}

      {modalOpen && (
        <Modal title={editing ? 'Edit project' : 'Create a project'} description="Give your work a name and a clear next step." onClose={() => setModalOpen(false)}>
          <form className="resource-form" onSubmit={saveProject}>
            {formError && <div className="form-alert" role="alert">{formError}</div>}
            <label htmlFor="project-name">Project name</label>
            <input id="project-name" className="form-control" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={120} required autoFocus />
            <label htmlFor="project-description">Description <span>Optional</span></label>
            <textarea id="project-description" className="form-control form-textarea" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={5000} rows={3} />
            <div className="form-row">
              <div>
                <label htmlFor="project-status">Status</label>
                <select id="project-status" className="form-control" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  {statuses.map((item) => <option key={item} value={item}>{statusLabel(item)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="project-due">Due date <span>Optional</span></label>
                <input id="project-due" type="date" className="form-control" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} />
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="button button-outline" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create project'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
