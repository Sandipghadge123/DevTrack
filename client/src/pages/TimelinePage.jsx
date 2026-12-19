import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CalendarRange, Check, Clock3, Plus, Trash2 } from 'lucide-react'
import api, { getErrorMessage } from '../api/client'
import { EmptyState, ErrorState, LoadingState } from '../components/PageStates'
import TaskDetailsModal from '../components/TaskDetailsModal'
import TaskEditorModal from '../components/TaskEditorModal'
import { dateInputValue, formatDate, statusLabel } from '../utils/format'
import { useToast } from '../components/useToast'
import { useAuth } from '../context/useAuth'

const taskStatuses = ['todo', 'in-progress', 'done']
const statusNames = { todo: 'To Do', 'in-progress': 'In Progress', done: 'Done' }
const priorities = ['low', 'medium', 'high', 'urgent']
const dayMs = 24 * 60 * 60 * 1000

function projectIdOf(task) {
  return typeof task.project === 'object' ? task.project?._id : task.project
}

function dateKey(value) {
  if (typeof value !== 'string') return ''
  return value.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || ''
}

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function dayNumber(key) {
  return Date.parse(`${key}T00:00:00.000Z`)
}

function differenceInDays(start, end) {
  return Math.round((dayNumber(end) - dayNumber(start)) / dayMs)
}

function labelDate(key, options = { month: 'short', day: 'numeric' }) {
  if (!key) return 'Unscheduled'
  return new Intl.DateTimeFormat(undefined, options).format(new Date(`${key}T12:00:00`))
}

function projectCompletion(tasks) {
  if (!tasks.length) return 0
  return Math.round((tasks.filter((task) => task.status === 'done').length / tasks.length) * 100)
}

function taskBar(task, rangeStart, rangeDays) {
  const start = dateKey(task.startDate) || dateKey(task.dueDate)
  const end = dateKey(task.dueDate) || start
  if (!start) return null

  const left = Math.max(0, differenceInDays(rangeStart, start))
  const right = Math.min(rangeDays, differenceInDays(rangeStart, end) + 1)
  const width = Math.max(1, right - left)
  return {
    left: `${(left / rangeDays) * 100}%`,
    width: `${(width / rangeDays) * 100}%`,
    start,
    end,
  }
}

function initialSchedule(project) {
  return {
    startDate: dateInputValue(project?.startDate),
    dueDate: dateInputValue(project?.dueDate),
    milestones: (project?.milestones || []).map((milestone) => ({
      name: milestone.name || '',
      date: dateInputValue(milestone.date),
      completed: Boolean(milestone.completed),
    })),
  }
}

export default function TimelinePage() {
  const { showToast } = useToast()
  const { user } = useAuth()
  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [workspaces, setWorkspaces] = useState([])
  const [projectFilter, setProjectFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [scheduleDraft, setScheduleDraft] = useState({ projectId: '', value: initialSchedule(null) })
  const [scheduleError, setScheduleError] = useState('')
  const [savingSchedule, setSavingSchedule] = useState(false)
  const [editingTask, setEditingTask] = useState(null)
  const [detailsTask, setDetailsTask] = useState(null)

  const loadTimeline = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [projectResponse, taskResponse, workspaceResponse] = await Promise.all([
        api.get('/projects'),
        api.get('/tasks', { params: projectFilter ? { projectId: projectFilter } : {} }),
        api.get('/workspaces'),
      ])
      setProjects(projectResponse.data.data.projects)
      setTasks(taskResponse.data.data.tasks)
      setWorkspaces(workspaceResponse.data.data.workspaces)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'The project timeline could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [projectFilter])

  useEffect(() => {
    const timer = window.setTimeout(loadTimeline, 0)
    return () => window.clearTimeout(timer)
  }, [loadTimeline])

  const selectedProjectId = projectFilter || projects[0]?._id || ''
  const selectedProject = projects.find((project) => project._id === selectedProjectId)
  const projectTasks = useMemo(() => tasks.filter((task) => projectIdOf(task) === selectedProjectId), [selectedProjectId, tasks])
  const completedCount = projectTasks.filter((task) => task.status === 'done').length
  const completion = projectCompletion(projectTasks)
  const today = localDateKey(new Date())
  const schedule = scheduleDraft.projectId === selectedProjectId
    ? scheduleDraft.value
    : initialSchedule(selectedProject)

  function permissionsForProject(project) {
    const workspaceId = typeof project?.workspace === 'object' ? project.workspace?._id : project?.workspace
    if (!workspaceId) return { canUpdate: true }
    const workspace = workspaces.find((item) => item._id === workspaceId)
    const workspaceOwner = typeof workspace?.owner === 'object' ? workspace.owner?._id : workspace?.owner
    const role = workspaceOwner === user?._id ? 'owner' : (workspace?.role || workspace?.myRole || workspace?.userRole || 'viewer')
    return { canUpdate: ['owner', 'admin', 'member'].includes(role) }
  }
  const detailsProject = projects.find((project) => project._id === (typeof detailsTask?.project === 'object' ? detailsTask.project?._id : detailsTask?.project))
  const detailsCanUpdate = detailsProject ? permissionsForProject(detailsProject).canUpdate : true

  const range = useMemo(() => {
    const dates = [
      selectedProject?.startDate,
      selectedProject?.dueDate,
      ...selectedProject?.milestones?.map((milestone) => milestone.date) || [],
      ...projectTasks.flatMap((task) => [task.startDate, task.dueDate]),
    ].map(dateKey).filter(Boolean).sort()
    const fallback = today
    const start = dates[0] || fallback
    const end = dates.at(-1) || fallback
    const rangeStart = new Date(dayNumber(start) - 3 * dayMs).toISOString().slice(0, 10)
    const rangeEnd = new Date(dayNumber(end) + 3 * dayMs).toISOString().slice(0, 10)
    const span = differenceInDays(rangeStart, rangeEnd) + 1
    const ticks = []
    for (let offset = 0; offset < span; offset += 7) {
      ticks.push({
        date: new Date(dayNumber(rangeStart) + offset * dayMs).toISOString().slice(0, 10),
        offset,
      })
    }
    return { start: rangeStart, span, ticks }
  }, [projectTasks, selectedProject, today])

  const dateConflicts = useMemo(() => {
    const taskById = new Map(projectTasks.map((task) => [task._id, task]))
    return new Set(projectTasks.filter((task) => {
      const start = dateKey(task.startDate)
      return start && (task.dependencies || []).some((dependencyId) => {
        const dependency = taskById.get(typeof dependencyId === 'object' ? dependencyId?._id : dependencyId)
        const dependencyDue = dateKey(dependency?.dueDate)
        return dependencyDue && start <= dependencyDue
      })
    }).map((task) => task._id))
  }, [projectTasks])

  async function saveSchedule(event) {
    event.preventDefault()
    if (!selectedProject) return

    setSavingSchedule(true)
    setScheduleError('')
    try {
      const payload = {
        startDate: schedule.startDate || null,
        dueDate: schedule.dueDate || null,
        milestones: schedule.milestones.map((milestone) => ({
          name: milestone.name.trim(),
          date: milestone.date,
          completed: milestone.completed,
        })),
      }
      const { data } = await api.patch(`/projects/${selectedProject._id}`, payload)
      setProjects((current) => current.map((project) => project._id === data.data.project._id ? data.data.project : project))
      showToast('Project schedule saved.')
    } catch (requestError) {
      setScheduleError(getErrorMessage(requestError, 'The project schedule could not be saved.'))
    } finally {
      setSavingSchedule(false)
    }
  }

  function changeSchedule(update) {
    setScheduleDraft((current) => {
      const currentValue = current.projectId === selectedProjectId
        ? current.value
        : initialSchedule(selectedProject)
      return {
        projectId: selectedProjectId,
        value: typeof update === 'function' ? update(currentValue) : { ...currentValue, ...update },
      }
    })
  }

  function updateMilestone(index, patch) {
    changeSchedule((current) => ({
      ...current,
      milestones: current.milestones.map((milestone, milestoneIndex) => (
        milestoneIndex === index ? { ...milestone, ...patch } : milestone
      )),
    }))
  }

  if (loading) return <LoadingState label="Loading project timeline…" />
  if (error) return <ErrorState message={error} onRetry={loadTimeline} />
  if (!projects.length) {
    return (
      <div className="resource-empty-panel">
        <EmptyState icon={CalendarRange} title="Create a project to plan its timeline" description="Project dates, milestones, and task schedules will appear together here." />
      </div>
    )
  }

  const rangeEnd = new Date(dayNumber(range.start) + (range.span - 1) * dayMs).toISOString().slice(0, 10)
  const milestones = selectedProject?.milestones || []

  return (
    <div className="timeline-page">
      <div className="timeline-toolbar">
        <label className="timeline-project-select">
          <span>Project timeline</span>
          <select className="filter-select" aria-label="Select project timeline" value={selectedProjectId} onChange={(event) => setProjectFilter(event.target.value)}>
            {projects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
          </select>
        </label>
        {selectedProject && (
          <div className="timeline-progress-summary" aria-label={`${completion}% project completion`}>
            <div><strong>{completion}%</strong><span>{completedCount} of {projectTasks.length} tasks complete</span></div>
            <div className="timeline-progress-track"><span style={{ width: `${completion}%` }} /></div>
          </div>
        )}
      </div>

      {selectedProject && (
        <section className="timeline-schedule-panel">
          <div className="timeline-section-heading">
            <div><h2>Project dates & milestones</h2><p>Set the schedule and track important checkpoints.</p></div>
          </div>
          <form className="timeline-schedule-form" onSubmit={saveSchedule}>
            {scheduleError && <div className="form-alert" role="alert">{scheduleError}</div>}
            <div className="form-row">
              <div><label htmlFor="project-start-date">Start date</label><input id="project-start-date" className="form-control" type="date" value={schedule.startDate} onChange={(event) => changeSchedule({ startDate: event.target.value })} /></div>
              <div><label htmlFor="project-due-date">Due date</label><input id="project-due-date" className="form-control" type="date" value={schedule.dueDate} onChange={(event) => changeSchedule({ dueDate: event.target.value })} /></div>
            </div>
            <div className="timeline-milestone-heading">
              <strong>Milestones</strong>
              <button type="button" className="button button-outline" onClick={() => changeSchedule((current) => ({ ...current, milestones: [...current.milestones, { name: '', date: '', completed: false }] }))}><Plus size={13} />Add milestone</button>
            </div>
            {schedule.milestones.map((milestone, index) => (
              <div className="timeline-milestone-edit" key={`${index}-${milestone.name}`}>
                <input className="form-control" aria-label={`Milestone ${index + 1} name`} placeholder="Milestone name" maxLength={120} required value={milestone.name} onChange={(event) => updateMilestone(index, { name: event.target.value })} />
                <input className="form-control" aria-label={`Milestone ${index + 1} date`} type="date" required value={milestone.date} onChange={(event) => updateMilestone(index, { date: event.target.value })} />
                <label className="milestone-complete-label"><input type="checkbox" checked={milestone.completed} onChange={(event) => updateMilestone(index, { completed: event.target.checked })} /><span>Done</span></label>
                <button type="button" className="icon-button milestone-remove" aria-label={`Remove milestone ${milestone.name || index + 1}`} onClick={() => changeSchedule((current) => ({ ...current, milestones: current.milestones.filter((_, itemIndex) => itemIndex !== index) }))}><Trash2 size={15} /></button>
              </div>
            ))}
            <div className="timeline-save-row"><button type="submit" className="button button-primary" disabled={savingSchedule}>{savingSchedule ? 'Saving…' : 'Save schedule'}</button></div>
          </form>
        </section>
      )}

      <section className="timeline-chart-panel">
        <div className="timeline-section-heading">
          <div><h2>{selectedProject?.name || 'Project timeline'}</h2><p>{formatDate(selectedProject?.startDate, { month: 'short', day: 'numeric', year: 'numeric' })} – {formatDate(selectedProject?.dueDate, { month: 'short', day: 'numeric', year: 'numeric' })}</p></div>
          <span className="timeline-task-count">{projectTasks.length} {projectTasks.length === 1 ? 'task' : 'tasks'}</span>
        </div>
        {!projectTasks.length && !milestones.length ? (
          <div className="timeline-chart-empty"><EmptyState icon={Clock3} title="Nothing scheduled yet" description="Add task start and due dates, or create a project milestone, to build this timeline." /></div>
        ) : (
          <div className="gantt-scroll" role="region" aria-label="Scrollable project Gantt timeline" tabIndex={0}>
            <div className="gantt-grid">
              <div className="gantt-axis-label">TASK / MILESTONE</div>
              <div className="gantt-axis" aria-label={`Timeline from ${range.start} to ${rangeEnd}`}>
                {range.ticks.map((tick) => <span className="gantt-tick" key={tick.date} style={{ left: `${(tick.offset / range.span) * 100}%` }}>{labelDate(tick.date)}</span>)}
              </div>
              {projectTasks.map((task) => {
                const bar = taskBar(task, range.start, range.span)
                const overdue = task.status !== 'done' && dateKey(task.dueDate) && dateKey(task.dueDate) < today
                const priority = priorities.includes(task.priority) ? task.priority : 'medium'
                const dependencies = (task.dependencies || []).map((id) => typeof id === 'object' ? id?._id : id)
                const dependencyTasks = dependencies.map((id) => projectTasks.find((item) => item._id === id)).filter(Boolean)
                return (
                  <div className={`gantt-row ${overdue ? 'gantt-row-overdue' : ''} ${dateConflicts.has(task._id) ? 'gantt-row-conflict' : ''}`} key={task._id}>
                    <div className="gantt-task-label">
                      <button type="button" className="gantt-task-title" onClick={() => setDetailsTask(task)}>{task.title}</button>
                      <span>{statusNames[task.status] || statusLabel(task.status)} · {statusLabel(priority)} priority</span>
                      {dependencyTasks.length > 0 && <span className="gantt-dependency">↳ Depends on {dependencyTasks.map((item) => item.title).join(', ')}</span>}
                      {dateConflicts.has(task._id) && <span className="gantt-conflict-note"><AlertTriangle size={11} />Schedule overlaps a dependency</span>}
                    </div>
                    <div className="gantt-track" aria-label={`${task.title}: ${bar ? `${labelDate(bar.start)} to ${labelDate(bar.end)}` : 'unscheduled'}`}>
                      {range.ticks.map((tick) => <i className="gantt-gridline" key={tick.date} style={{ left: `${(tick.offset / range.span) * 100}%` }} />)}
                      {bar ? (
                        <button
                          type="button"
                          className={`gantt-task-bar gantt-bar-${task.status} gantt-priority-${priority} ${overdue ? 'gantt-bar-overdue' : ''}`}
                          style={{ left: bar.left, width: bar.width }}
                          onClick={() => setDetailsTask(task)}
                          aria-label={`View details for ${task.title}; ${labelDate(bar.start)} to ${labelDate(bar.end)}${overdue ? '; overdue' : ''}`}
                          title={`${labelDate(bar.start)} – ${labelDate(bar.end)}`}
                        >{task.title}</button>
                      ) : <span className="gantt-unscheduled">Unscheduled</span>}
                    </div>
                  </div>
                )
              })}
              {milestones.map((milestone) => {
                const key = dateKey(milestone.date)
                const offset = Math.max(0, Math.min(range.span - 1, differenceInDays(range.start, key)))
                return (
                  <div className="gantt-row gantt-milestone-row" key={milestone._id || `${milestone.name}-${key}`}>
                    <div className="gantt-task-label"><strong>{milestone.name}</strong><span>{milestone.completed ? 'Completed milestone' : 'Milestone'} · {labelDate(key)}</span></div>
                    <div className="gantt-track" aria-label={`${milestone.name}, ${labelDate(key)}`}>
                      {range.ticks.map((tick) => <i className="gantt-gridline" key={tick.date} style={{ left: `${(tick.offset / range.span) * 100}%` }} />)}
                      <span className={`gantt-milestone-marker ${milestone.completed ? 'gantt-milestone-done' : ''}`} style={{ left: `${(offset / range.span) * 100}%` }} title={`${milestone.name}: ${labelDate(key)}`} aria-label={`${milestone.name} milestone`} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
        {projectTasks.length > 0 && (
          <div className="timeline-legend">
            {taskStatuses.map((status) => <span key={status}><i className={`legend-status-${status}`} />{statusNames[status]}</span>)}
            <span><i className="legend-milestone"><Check size={9} /></i>Milestone</span>
            <span className="timeline-overdue-key"><i />Overdue</span>
            <span className="timeline-overdue-key"><i />Overdue</span>
          </div>
        )}
      </section>

      {editingTask && (
        <TaskEditorModal
          key={editingTask._id}
          task={editingTask}
          projects={projects}
          tasks={tasks}
          onClose={() => setEditingTask(null)}
          onSaved={loadTimeline}
        />
      )}
      {detailsTask && (
        <TaskDetailsModal
          task={detailsTask}
          onClose={() => setDetailsTask(null)}
          onEdit={(task) => {
            setDetailsTask(null)
            setEditingTask(task)
          }}
          onUpdated={loadTimeline}
          canUpdate={detailsCanUpdate}
        />
      )}
    </div>
  )
}
