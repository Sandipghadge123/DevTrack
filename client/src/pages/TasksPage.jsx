import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Circle, Columns3, Eye, FilePlus2, ListChecks, ListTodo, Plus, Search, Trash2 } from 'lucide-react'
import api, { getErrorMessage } from '../api/client'
import { useToast } from '../components/useToast'
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates'
import TaskEditorModal from '../components/TaskEditorModal'
import TaskDetailsModal from '../components/TaskDetailsModal'
import TaskTemplateModal from '../components/TaskTemplateModal'
import { formatDate, statusLabel } from '../utils/format'
import { useAuth } from '../context/useAuth'

const taskStatuses = ['todo', 'in-progress', 'done']
const priorities = ['low', 'medium', 'high', 'urgent']
const statusNames = {
  todo: 'To Do',
  'in-progress': 'In Progress',
  done: 'Done',
}
function isOverdue(task) {
  if (!task.dueDate || task.status === 'done') return false
  const due = new Date(task.dueDate)
  if (Number.isNaN(due.getTime())) return false
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate())
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return dueDay < today
}

function taskProjectId(task) {
  return typeof task.project === 'object' ? task.project?._id : task.project
}

function workspaceIdForProject(project) {
  return typeof project?.workspace === 'object' ? project.workspace?._id : project?.workspace
}

function workspaceRole(workspace) {
  return workspace?.role || workspace?.myRole || workspace?.userRole || 'viewer'
}

function PriorityBadge({ priority }) {
  const safePriority = priorities.includes(priority) ? priority : 'medium'
  return <span className={`priority-badge priority-${safePriority}`}><i />{statusLabel(safePriority)}</span>
}

function BoardTaskCard({ task, project, onEdit, onDetails, onDelete, onStatusChange, onPriorityChange, onDragStart, permissions }) {
  const overdue = isOverdue(task)
  return (
    <article
      className={`kanban-card ${overdue ? 'kanban-card-overdue' : ''}`}
      draggable
      onDragStart={(event) => onDragStart(event, task)}
      aria-label={`${task.title}, ${statusNames[task.status]}, ${task.priority || 'medium'} priority`}
    >
      <div className="kanban-card-heading">
        <span className="kanban-project"><i />{project?.name || 'Unknown project'}</span>
        {permissions.canDelete && <button type="button" className="icon-button kanban-delete" aria-label={`Delete ${task.title}`} onClick={() => onDelete(task)}><Trash2 size={14} /></button>}
      </div>
      <h3>{task.title}</h3>
      {task.description && <p className="kanban-description">{task.description}</p>}
      {task.checklist?.length > 0 && (
        <div className="task-card-progress">
          <span>Checklist</span><strong>{task.checklistProgress || 0}%</strong>
          <div className="task-progress-track"><span style={{ width: `${task.checklistProgress || 0}%` }} /></div>
        </div>
      )}
      <div className="kanban-meta">
        <PriorityBadge priority={task.priority} />
        <span className={`status-pill task-status-${task.status}`}>{statusNames[task.status] || statusLabel(task.status)}</span>
      </div>
      <div className={`kanban-due ${overdue ? 'due-overdue' : ''}`}>
        {overdue && <AlertTriangle size={13} />}
        <span>{formatDate(task.dueDate, { month: 'short', day: 'numeric' })}</span>
        {overdue && <strong>Overdue</strong>}
      </div>
      <div className="kanban-controls">
        {permissions.canUpdate && <label>
          <span className="sr-only">Task status</span>
          <select aria-label={`Change status for ${task.title}`} value={task.status} onChange={(event) => onStatusChange(task, event.target.value)}>
            {taskStatuses.map((status) => <option value={status} key={status}>{statusNames[status]}</option>)}
          </select>
        </label>}
        {permissions.canUpdate && <label>
          <span className="sr-only">Task priority</span>
          <select aria-label={`Change priority for ${task.title}`} value={priorities.includes(task.priority) ? task.priority : 'medium'} onChange={(event) => onPriorityChange(task, event.target.value)}>
            {priorities.map((priority) => <option value={priority} key={priority}>{statusLabel(priority)} priority</option>)}
          </select>
        </label>}
        <button type="button" className="kanban-edit" onClick={() => onDetails(task)}>Details</button>
        {permissions.canUpdate && <button type="button" className="kanban-edit" onClick={() => onEdit(task)}>Edit</button>}
      </div>
    </article>
  )
}
export default function TasksPage() {
  const { showToast } = useToast()
  const { user } = useAuth()
  const [tasks, setTasks] = useState([])
  const [projects, setProjects] = useState([])
  const [workspaces, setWorkspaces] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sortOrder, setSortOrder] = useState('createdAt:desc')
  const [viewMode, setViewMode] = useState(() => window.localStorage.getItem('devtrack_task_view') || 'list')
  const [draggedTaskId, setDraggedTaskId] = useState('')
  const [dropTarget, setDropTarget] = useState('')
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [detailsTask, setDetailsTask] = useState(null)
  const [templateModalOpen, setTemplateModalOpen] = useState(false)

  function permissionsForProject(project) {
    const workspaceId = workspaceIdForProject(project)
    if (!workspaceId) return { canCreate: true, canUpdate: true, canDelete: true }
    const workspace = workspaces.find((item) => item._id === workspaceId)
    const role = workspace?.owner === user?._id || workspace?.owner?._id === user?._id
      ? 'owner'
      : workspaceRole(workspace)
    return {
      canCreate: ['owner', 'admin', 'member'].includes(role),
      canUpdate: ['owner', 'admin', 'member'].includes(role),
      canDelete: ['owner', 'admin'].includes(role),
    }
  }

  const selectedProject = projects.find((project) => project._id === projectFilter)
  const selectedPermissions = selectedProject ? permissionsForProject(selectedProject) : null
  const canCreateAny = selectedPermissions
    ? selectedPermissions.canCreate
    : projects.some((project) => permissionsForProject(project).canCreate)

  const loadTasks = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [sort, order] = sortOrder.split(':')
      const searchQuery = search.trim()
      const params = {
        ...(projectFilter && { projectId: projectFilter }),
        ...(searchQuery && { search: searchQuery }),
        ...(statusFilter && { status: statusFilter }),
        ...(priorityFilter && { priority: priorityFilter }),
        ...(dateFrom && { from: dateFrom }),
        ...(dateTo && { to: dateTo }),
        sort,
        order,
      }
      const [taskResponse, projectResponse, workspaceResponse] = await Promise.all([
        api.get('/tasks', { params }),
        api.get('/projects'),
        api.get('/workspaces'),
      ])
      setTasks(taskResponse.data.data.tasks)
      setProjects(projectResponse.data.data.projects)
      setWorkspaces(workspaceResponse.data.data.workspaces)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Tasks could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo, priorityFilter, projectFilter, search, sortOrder, statusFilter])

  useEffect(() => {
    const timer = window.setTimeout(loadTasks, 250)
    return () => window.clearTimeout(timer)
  }, [loadTasks])

  useEffect(() => {
    const handleSearch = (event) => setSearch(event.detail || '')
    window.addEventListener('devtrack:global-search', handleSearch)
    return () => window.removeEventListener('devtrack:global-search', handleSearch)
  }, [])

  const visibleTasks = useMemo(() => tasks.filter((task) => {
    const query = search.trim().toLowerCase()
    const project = projects.find((item) => item._id === taskProjectId(task))
    const searchable = `${task.title} ${task.description || ''} ${project?.name || ''}`.toLowerCase()
    return searchable.includes(query)
      && (!statusFilter || task.status === statusFilter)
      && (!priorityFilter || (task.priority || 'medium') === priorityFilter)
  }), [priorityFilter, projects, search, statusFilter, tasks])
  const counts = useMemo(() => ({
    all: tasks.length,
    todo: tasks.filter((task) => task.status === 'todo').length,
    inProgress: tasks.filter((task) => task.status === 'in-progress').length,
    done: tasks.filter((task) => task.status === 'done').length,
  }), [tasks])

  function changeView(nextView) {
    setViewMode(nextView)
    window.localStorage.setItem('devtrack_task_view', nextView)
  }

  function openCreate() {
    setEditing(null)
    setModalOpen(true)
  }

  function openEdit(task) {
    setEditing(task)
    setModalOpen(true)
  }

  function openDetails(task) {
    setDetailsTask(task)
  }

  async function updateTask(task, patch, message) {
    if (Object.entries(patch).every(([key, value]) => task[key] === value)) return
    try {
      await api.patch(`/tasks/${task._id}`, patch)
      showToast(message)
      await loadTasks()
    } catch (requestError) {
      showToast(getErrorMessage(requestError, 'The task could not be updated.'), 'error')
    }
  }

  function handleDrop(event, nextStatus) {
    event.preventDefault()
    setDropTarget('')
    const taskId = event.dataTransfer.getData('text/plain') || draggedTaskId
    const task = tasks.find((item) => item._id === taskId)
    setDraggedTaskId('')
    const project = projects.find((item) => item._id === taskProjectId(task))
    if (task && task.status !== nextStatus && permissionsForProject(project).canUpdate) {
      updateTask(task, { status: nextStatus }, `Moved to ${statusNames[nextStatus]}.`)
    }
  }

  function handleDragStart(event, task) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', task._id)
    setDraggedTaskId(task._id)
  }

  async function deleteTask(task) {
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return
    try {
      await api.delete(`/tasks/${task._id}`)
      showToast('Task deleted.')
      await loadTasks()
    } catch (requestError) {
      showToast(getErrorMessage(requestError, 'The task could not be deleted.'), 'error')
    }
  }

  function renderTaskList() {
    return (
      <section className="task-list-panel">
        <div className="task-list-heading"><span>TASK</span><span>PROJECT</span><span>STATUS</span><span>PRIORITY</span><span>DUE DATE</span><span /></div>
        <div className="task-list">
          {visibleTasks.map((task) => {
            const project = projects.find((item) => item._id === taskProjectId(task))
            const permissions = permissionsForProject(project)
            const overdue = isOverdue(task)
            return (
              <article className={`task-row ${task.status === 'done' ? 'task-row-done' : ''} ${overdue ? 'task-row-overdue' : ''}`} key={task._id}>
                <div className="task-title-cell"><span className={`task-status-mark task-status-mark-${task.status}`}>{task.status === 'done' ? <CheckCircle2 size={16} /> : <Circle size={16} />}</span><div><strong>{task.title}</strong>{task.description && <span>{task.description}</span>}{task.checklist?.length > 0 && <span className="task-row-progress">{task.checklistProgress || 0}% checklist complete</span>}</div></div>
                <span className="task-project-name"><i />{project?.name || 'Unknown project'}</span>
                {permissions.canUpdate ? <label className="table-select-label"><span className="sr-only">Status for {task.title}</span><select className={`table-select task-status-${task.status}`} aria-label={`Change status for ${task.title}`} value={task.status} onChange={(event) => updateTask(task, { status: event.target.value }, 'Task status updated.')}>{taskStatuses.map((status) => <option key={status} value={status}>{statusNames[status]}</option>)}</select></label> : <span className={`status-pill task-status-${task.status}`}>{statusNames[task.status]}</span>}
                {permissions.canUpdate ? <label className="table-select-label"><span className="sr-only">Priority for {task.title}</span><select className={`table-select priority-select priority-${task.priority || 'medium'}`} aria-label={`Change priority for ${task.title}`} value={priorities.includes(task.priority) ? task.priority : 'medium'} onChange={(event) => updateTask(task, { priority: event.target.value }, 'Task priority updated.')}>{priorities.map((priority) => <option key={priority} value={priority}>{statusLabel(priority)}</option>)}</select></label> : <span>{statusLabel(task.priority || 'medium')}</span>}
                <time className={`task-due-date ${overdue ? 'due-overdue' : ''}`}>{overdue && <AlertTriangle size={12} />}{formatDate(task.dueDate, { month: 'short', day: 'numeric', year: 'numeric' })}</time>
                <div className="task-actions"><button type="button" className="icon-button" aria-label={`View details for ${task.title}`} onClick={() => openDetails(task)}><Eye size={16} /></button>{permissions.canUpdate && <button type="button" className="icon-button" aria-label={`Edit ${task.title}`} onClick={() => openEdit(task)}><ListTodo size={16} /></button>}{permissions.canDelete && <button type="button" className="icon-button task-delete" aria-label={`Delete ${task.title}`} onClick={() => deleteTask(task)}><Trash2 size={15} /></button>}</div>
              </article>
            )
          })}
        </div>
      </section>
    )
  }
  function renderBoard() {
    return (
      <div className="kanban-board">
        {taskStatuses.map((status) => {
          const columnTasks = visibleTasks.filter((task) => task.status === status)
          return (
            <section
              className={`kanban-column ${dropTarget === status ? 'kanban-column-drop' : ''}`}
              key={status}
              onDragOver={(event) => {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setDropTarget(status)
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setDropTarget('')
              }}
              onDrop={(event) => handleDrop(event, status)}
              aria-label={`${statusNames[status]} tasks`}
            >
              <div className="kanban-column-heading">
                <span className={`column-status-dot column-dot-${status}`} />
                <h2>{statusNames[status]}</h2><span className="kanban-count">{columnTasks.length}</span>
              </div>
              <div className="kanban-column-content">
                {columnTasks.map((task) => (
                  <BoardTaskCard
                    key={task._id}
                    task={task}
                    project={projects.find((item) => item._id === taskProjectId(task))}
                    onEdit={openEdit}
                    onDetails={openDetails}
                    onDelete={deleteTask}
                    onStatusChange={(currentTask, nextStatus) => updateTask(currentTask, { status: nextStatus }, `Moved to ${statusNames[nextStatus]}.`)}
                    onPriorityChange={(currentTask, priority) => updateTask(currentTask, { priority }, 'Task priority updated.')}
                    onDragStart={handleDragStart}
                    permissions={permissionsForProject(projects.find((item) => item._id === taskProjectId(task)))}
                  />
                ))}
                {!columnTasks.length && <div className="kanban-column-empty">{search || statusFilter || priorityFilter || projectFilter ? 'No matching tasks' : 'Drop a task here'}</div>}
              </div>
            </section>
          )
        })}
      </div>
    )
  }

  return (
    <div className="resource-page task-management-page">
      <div className="task-summary-strip">
        <span><b>{counts.all}</b> total</span><span><b>{counts.todo}</b> to do</span><span><b>{counts.inProgress}</b> in progress</span><span><b>{counts.done}</b> completed</span>
        <div className="task-view-toggle" role="group" aria-label="Task layout">
          <button type="button" className={viewMode === 'list' ? 'view-toggle-active' : ''} aria-pressed={viewMode === 'list'} onClick={() => changeView('list')}><ListChecks size={15} />List</button>
          <button type="button" className={viewMode === 'board' ? 'view-toggle-active' : ''} aria-pressed={viewMode === 'board'} onClick={() => changeView('board')}><Columns3 size={15} />Board</button>
        </div>
        {canCreateAny && <button type="button" className="button button-outline" onClick={() => setTemplateModalOpen(true)} disabled={!projects.length}><FilePlus2 size={15} />From template</button>}
        {canCreateAny && <button type="button" className="button button-primary" onClick={openCreate} disabled={!projects.length}><Plus size={16} />New task</button>}
      </div>
      <div className="filter-toolbar task-filters">
        <label className="filter-search"><Search size={16} /><input placeholder="Search tasks…" value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></label>
        <select className="filter-select" aria-label="Filter tasks by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">All statuses</option>{taskStatuses.map((item) => <option key={item} value={item}>{statusNames[item]}</option>)}</select>
        <select className="filter-select" aria-label="Filter tasks by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option value="">All priorities</option>{priorities.map((item) => <option key={item} value={item}>{statusLabel(item)}</option>)}</select>
        <select className="filter-select" aria-label="Filter tasks by project" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}><option value="">All projects</option>{projects.map((project) => <option key={project._id} value={project._id}>{project.name}</option>)}</select>
        <label className="task-date-filter"><span>Due from</span><input type="date" aria-label="Due date from" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
        <label className="task-date-filter"><span>Due to</span><input type="date" aria-label="Due date to" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
        <select className="filter-select" aria-label="Sort tasks" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
          <option value="createdAt:desc">Newest first</option><option value="createdAt:asc">Oldest first</option>
          <option value="priority:desc">Priority: urgent first</option><option value="priority:asc">Priority: low first</option>
          <option value="dueDate:asc">Deadline: soonest</option><option value="dueDate:desc">Deadline: latest</option>
        </select>
      </div>

      {loading ? <LoadingState label="Loading tasks…" /> : error ? <ErrorState message={error} onRetry={loadTasks} /> : viewMode === 'board' ? renderBoard() : visibleTasks.length ? renderTaskList() : (
        <div className="resource-empty-panel"><EmptyState icon={ListChecks} title={search || statusFilter || priorityFilter || projectFilter ? 'No matching tasks' : projects.length ? 'A clear list is a great start' : 'Create a project first'} description={search || statusFilter || priorityFilter || projectFilter ? 'Try changing your search or filters.' : projects.length ? 'Add your first task and turn your project into a plan.' : 'Tasks belong to projects. Create one to start organizing your work.'} action={canCreateAny && projects.length && !search && !statusFilter && !priorityFilter && !projectFilter && <button type="button" className="button button-primary" onClick={openCreate}><Plus size={15} />Create a task</button>} /></div>
      )}

      {modalOpen && (
        <TaskEditorModal
          key={editing?._id || 'new-task'}
          task={editing}
          projects={projects}
          tasks={tasks}
          onClose={() => setModalOpen(false)}
          onSaved={loadTasks}
        />
      )}
      {detailsTask && (
        <TaskDetailsModal
          task={detailsTask}
          onClose={() => setDetailsTask(null)}
          onEdit={(task) => {
            setDetailsTask(null)
            openEdit(task)
          }}
          onUpdated={loadTasks}
          canUpdate={permissionsForProject(projects.find((item) => item._id === taskProjectId(detailsTask))).canUpdate}
          canDelete={permissionsForProject(projects.find((item) => item._id === taskProjectId(detailsTask))).canDelete}
        />
      )}
      {templateModalOpen && (
        <TaskTemplateModal
          projects={projects}
          onClose={() => setTemplateModalOpen(false)}
          onCreated={loadTasks}
        />
      )}
    </div>
  )
}
