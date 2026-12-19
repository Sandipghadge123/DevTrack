import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import api, { getErrorMessage } from '../api/client'
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates'
import TaskDetailsModal from '../components/TaskDetailsModal'
import TaskEditorModal from '../components/TaskEditorModal'
import { statusLabel } from '../utils/format'
import { useAuth } from '../context/useAuth'

const statuses = ['todo', 'in-progress', 'done']
const statusNames = { todo: 'To Do', 'in-progress': 'In Progress', done: 'Done' }
const priorities = ['low', 'medium', 'high', 'urgent']
const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function dateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function eventDateKey(value) {
  if (typeof value !== 'string') return ''
  const match = value.match(/^\d{4}-\d{2}-\d{2}/)
  return match?.[0] || ''
}

function viewDates(cursor, mode) {
  const start = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), 12)
  if (mode === 'week') {
    start.setDate(start.getDate() - start.getDay())
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start)
      date.setDate(start.getDate() + index)
      return date
    })
  }

  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12)
  monthStart.setDate(monthStart.getDate() - monthStart.getDay())
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(monthStart)
    date.setDate(monthStart.getDate() + index)
    return date
  })
}

function sameProject(task, projectId) {
  const id = typeof task.project === 'object' ? task.project?._id : task.project
  return !projectId || id === projectId
}

function isOverdue(task, today) {
  const due = eventDateKey(task.dueDate)
  return Boolean(due && due < today && task.status !== 'done')
}

export default function CalendarPage() {
  const { user } = useAuth()
  const [tasks, setTasks] = useState([])
  const [projects, setProjects] = useState([])
  const [workspaces, setWorkspaces] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mode, setMode] = useState('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()))
  const [projectFilter, setProjectFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [editing, setEditing] = useState(null)
  const [detailsTask, setDetailsTask] = useState(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorDate, setEditorDate] = useState('')

  const dates = useMemo(() => viewDates(cursor, mode), [cursor, mode])
  const loadCalendar = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [taskResponse, projectResponse, workspaceResponse] = await Promise.all([
        api.get('/tasks', { params: projectFilter ? { projectId: projectFilter } : {} }),
        api.get('/projects'),
        api.get('/workspaces'),
      ])
      setTasks(taskResponse.data.data.tasks)
      setProjects(projectResponse.data.data.projects)
      setWorkspaces(workspaceResponse.data.data.workspaces)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Calendar events could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [projectFilter])

  useEffect(() => {
    const timer = window.setTimeout(loadCalendar, 0)
    return () => window.clearTimeout(timer)
  }, [loadCalendar])

  const firstDay = dateKey(dates[0])
  const lastDay = dateKey(dates.at(-1))
  const today = dateKey(new Date())
  function permissionsForProject(project) {
    const workspaceId = typeof project?.workspace === 'object' ? project.workspace?._id : project?.workspace
    if (!workspaceId) return { canCreate: true, canUpdate: true }
    const workspace = workspaces.find((item) => item._id === workspaceId)
    const workspaceOwner = typeof workspace?.owner === 'object' ? workspace.owner?._id : workspace?.owner
    const role = workspaceOwner === user?._id ? 'owner' : (workspace?.role || workspace?.myRole || workspace?.userRole || 'viewer')
    return {
      canCreate: ['owner', 'admin', 'member'].includes(role),
      canUpdate: ['owner', 'admin', 'member'].includes(role),
    }
  }
  const selectedProject = projects.find((project) => project._id === projectFilter)
  const canCreate = selectedProject
    ? permissionsForProject(selectedProject).canCreate
    : projects.some((project) => permissionsForProject(project).canCreate)
  const detailsProject = projects.find((project) => project._id === (typeof detailsTask?.project === 'object' ? detailsTask.project?._id : detailsTask?.project))
  const detailsCanUpdate = detailsProject ? permissionsForProject(detailsProject).canUpdate : true
  const visibleTasks = useMemo(() => tasks.filter((task) => {
    const due = eventDateKey(task.dueDate)
    return due >= firstDay && due <= lastDay
      && sameProject(task, projectFilter)
      && (!statusFilter || task.status === statusFilter)
  }), [firstDay, lastDay, projectFilter, statusFilter, tasks])
  const eventsByDate = useMemo(() => {
    const events = new Map()
    for (const task of visibleTasks) {
      const key = eventDateKey(task.dueDate)
      if (!events.has(key)) events.set(key, [])
      events.get(key).push(task)
    }
    return events
  }, [visibleTasks])

  function movePeriod(direction) {
    setCursor((current) => {
      const next = new Date(current)
      if (mode === 'month') next.setMonth(next.getMonth() + direction)
      else next.setDate(next.getDate() + direction * 7)
      return next
    })
  }

  function openCreate(date = selectedDate) {
    setEditing(null)
    setEditorDate(date)
    setSelectedDate(date)
    setEditorOpen(true)
  }

  function openEdit(task) {
    setEditing(task)
    setEditorDate('')
    setEditorOpen(true)
  }

  function openDetails(task) {
    setDetailsTask(task)
  }

  const heading = mode === 'month'
    ? new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(cursor)
    : `${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(dates[0])} – ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(dates.at(-1))}`

  return (
    <div className="calendar-page">
      <div className="calendar-toolbar">
        <div className="calendar-period-controls">
          <button type="button" className="icon-button" aria-label="Previous period" onClick={() => movePeriod(-1)}><ChevronLeft size={18} /></button>
          <button type="button" className="button button-outline calendar-today" onClick={() => {
            const now = new Date()
            setCursor(now)
            setSelectedDate(dateKey(now))
          }}>Today</button>
          <button type="button" className="icon-button" aria-label="Next period" onClick={() => movePeriod(1)}><ChevronRight size={18} /></button>
          <h2>{heading}</h2>
        </div>
        <div className="calendar-toolbar-actions">
          <div className="task-view-toggle" role="group" aria-label="Calendar view">
            <button type="button" className={mode === 'month' ? 'view-toggle-active' : ''} aria-pressed={mode === 'month'} onClick={() => setMode('month')}>Month</button>
            <button type="button" className={mode === 'week' ? 'view-toggle-active' : ''} aria-pressed={mode === 'week'} onClick={() => setMode('week')}>Week</button>
          </div>
          {canCreate && <button type="button" className="button button-primary" onClick={() => openCreate()} disabled={!projects.length}><Plus size={15} />New task</button>}
        </div>
      </div>

      <div className="filter-toolbar calendar-filters">
        <select className="filter-select" aria-label="Filter calendar by project" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
          <option value="">All projects</option>
          {projects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
        </select>
        <select className="filter-select" aria-label="Filter calendar by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="">All statuses</option>
          {statuses.map((status) => <option value={status} key={status}>{statusNames[status]}</option>)}
        </select>
        <span className="calendar-event-count">{visibleTasks.length} {visibleTasks.length === 1 ? 'task' : 'tasks'} due</span>
      </div>

      {loading ? <LoadingState label="Loading calendar…" /> : error ? <ErrorState message={error} onRetry={loadCalendar} /> : (
        <>
          <div className={`calendar-grid calendar-${mode}`} role="grid" aria-label={`${mode} task calendar`}>
            {weekDays.map((day) => <div className="calendar-weekday" role="columnheader" key={day}>{day}</div>)}
            {dates.map((date) => {
              const key = dateKey(date)
              const dayTasks = eventsByDate.get(key) || []
              return (
                <section
                  className={`calendar-day ${mode === 'month' && date.getMonth() !== cursor.getMonth() ? 'calendar-day-outside' : ''} ${key === today ? 'calendar-day-today' : ''}`}
                  role="gridcell"
                  aria-label={`${new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(date)}${dayTasks.length ? `, ${dayTasks.length} tasks due` : ''}`}
                  key={key}
                >
                  <div className="calendar-day-heading">
                    <time dateTime={key}>{mode === 'week' ? new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' }).format(date) : date.getDate()}</time>
                    {canCreate && <button type="button" className="calendar-add" aria-label={`Create task due ${key}`} onClick={() => openCreate(key)} disabled={!projects.length}><Plus size={13} /></button>}
                  </div>
                  <div className="calendar-events">
                    {dayTasks.map((task) => {
                      const priority = priorities.includes(task.priority) ? task.priority : 'medium'
                      const overdue = isOverdue(task, today)
                      const project = projects.find((item) => item._id === (typeof task.project === 'object' ? task.project?._id : task.project))
                      return (
                        <button
                          type="button"
                          className={`calendar-event calendar-event-${task.status} calendar-priority-${priority} ${overdue ? 'calendar-event-overdue' : ''}`}
                          aria-label={`View details for ${task.title}; ${statusNames[task.status] || statusLabel(task.status)}; ${statusLabel(priority)} priority${overdue ? '; overdue' : ''}`}
                          key={task._id}
                          onClick={() => openDetails(task)}
                        >
                          <span className="calendar-event-title">{task.title}</span>
                          <span className="calendar-event-project">{project?.name || 'Project'}</span>
                          {overdue && <span className="calendar-overdue-label">Overdue</span>}
                        </button>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>
          {!visibleTasks.length && (
            <div className="calendar-empty">
              <EmptyState
                icon={CalendarDays}
                title="No tasks due in this period"
                description="Tasks with due dates will appear here. You can also create one for a selected day."
                action={canCreate ? <button type="button" className="button button-primary" onClick={() => openCreate(selectedDate)} disabled={!projects.length}><Plus size={14} />Add a task</button> : null}
              />
            </div>
          )}
        </>
      )}

      {editorOpen && (
        <TaskEditorModal
          key={editing?._id || `new-task-${editorDate}`}
          task={editing}
          initialDate={editorDate}
          projects={projects}
          tasks={tasks}
          onClose={() => setEditorOpen(false)}
          onSaved={loadCalendar}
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
          onUpdated={loadCalendar}
          canUpdate={detailsCanUpdate}
        />
      )}
    </div>
  )
}
