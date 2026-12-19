import { useMemo, useState } from 'react'
import api, { getErrorMessage } from '../api/client'
import Modal from './Modal'
import { useToast } from './useToast'
import { dateInputValue, statusLabel } from '../utils/format'

const taskStatuses = ['todo', 'in-progress', 'done']
const priorities = ['low', 'medium', 'high', 'urgent']
const statusNames = { todo: 'To Do', 'in-progress': 'In Progress', done: 'Done' }

function projectIdOf(task) {
  return typeof task.project === 'object' ? task.project?._id : task.project
}

function taskIdOf(id) {
  return typeof id === 'object' ? id?._id : id
}

function makeForm(task, projects, initialDate) {
  return {
    title: task?.title || '',
    description: task?.description || '',
    status: task?.status || 'todo',
    priority: priorities.includes(task?.priority) ? task.priority : 'medium',
    startDate: dateInputValue(task?.startDate || initialDate),
    dueDate: dateInputValue(task?.dueDate || initialDate),
    projectId: projectIdOf(task || {}) || projects[0]?._id || '',
    dependencies: (task?.dependencies || []).map(taskIdOf),
    estimatedMinutes: task?.estimatedMinutes ?? '',
    recurrenceEnabled: Boolean(task?.recurrence?.enabled),
    recurrenceFrequency: task?.recurrence?.frequency || 'weekly',
  }
}

export default function TaskEditorModal({ task, initialDate = '', projects, tasks, onClose, onSaved }) {
  const { showToast } = useToast()
  const [form, setForm] = useState(() => makeForm(task, projects, initialDate))
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const dependencyOptions = useMemo(() => tasks.filter((candidate) => (
    candidate._id !== task?._id && projectIdOf(candidate) === form.projectId
  )), [form.projectId, task?._id, tasks])

  function changeProject(projectId) {
    setForm((current) => ({
      ...current,
      projectId,
      dependencies: current.dependencies.filter((dependencyId) => (
        tasks.some((candidate) => candidate._id === dependencyId && projectIdOf(candidate) === projectId)
      )),
    }))
  }

  async function saveTask(event) {
    event.preventDefault()
    if (!form.projectId) {
      setFormError('Choose a project for this task.')
      return
    }

    setSaving(true)
    setFormError('')
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      status: form.status,
      priority: form.priority,
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
      dependencies: form.dependencies,
      projectId: form.projectId,
      estimatedMinutes: form.estimatedMinutes === '' ? null : Number(form.estimatedMinutes),
      recurrence: {
        enabled: form.recurrenceEnabled,
        frequency: form.recurrenceEnabled ? form.recurrenceFrequency : null,
      },
    }

    try {
      if (task) {
        await api.patch(`/tasks/${task._id}`, payload)
        showToast('Task updated.')
      } else {
        await api.post('/tasks', payload)
        showToast('Task created.')
      }
      onClose()
      await onSaved()
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'The task could not be saved.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={task ? 'Edit task' : 'Create a task'} description="Break the work into one clear next step." onClose={onClose}>
      <form className="resource-form" onSubmit={saveTask}>
        {formError && <div className="form-alert" role="alert">{formError}</div>}
        <label htmlFor="task-title">Task title</label>
        <input id="task-title" className="form-control" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={160} required autoFocus />
        <label htmlFor="task-description">Description <span>Optional</span></label>
        <textarea id="task-description" className="form-control form-textarea" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={5000} rows={3} />
        <div className="form-row">
          <div>
            <label htmlFor="task-project">Project</label>
            <select id="task-project" className="form-control" value={form.projectId} onChange={(event) => changeProject(event.target.value)} required>
              <option value="" disabled>Select a project</option>
              {projects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="task-status">Status</label>
            <select id="task-status" className="form-control" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              {taskStatuses.map((status) => <option value={status} key={status}>{statusNames[status]}</option>)}
            </select>
          </div>
        </div>
        <div className="form-row">
          <div>
            <label htmlFor="task-priority">Priority</label>
            <select id="task-priority" className="form-control" value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
              {priorities.map((priority) => <option value={priority} key={priority}>{statusLabel(priority)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="task-start">Start date <span>Optional</span></label>
            <input id="task-start" type="date" className="form-control" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
          </div>
        </div>
        <label htmlFor="task-due">Due date <span>Optional</span></label>
        <input id="task-due" type="date" className="form-control" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} />
        <label htmlFor="task-estimate">Estimated effort <span>Minutes</span></label>
        <input id="task-estimate" type="number" className="form-control" min="0" max="100000" step="1" value={form.estimatedMinutes} onChange={(event) => setForm({ ...form, estimatedMinutes: event.target.value })} />
        <label className="task-recurrence-toggle">
          <input type="checkbox" checked={form.recurrenceEnabled} onChange={(event) => setForm({ ...form, recurrenceEnabled: event.target.checked })} />
          Repeat this task when completed
        </label>
        {form.recurrenceEnabled && (
          <>
            <label htmlFor="task-recurrence">Repeat frequency</label>
            <select id="task-recurrence" className="form-control" value={form.recurrenceFrequency} onChange={(event) => setForm({ ...form, recurrenceFrequency: event.target.value })}>
              <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
            </select>
          </>
        )}
        <label htmlFor="task-dependencies">Depends on <span>Optional; select one or more tasks</span></label>
        <select
          id="task-dependencies"
          className="form-control dependency-select"
          multiple
          value={form.dependencies}
          onChange={(event) => setForm({
            ...form,
            dependencies: Array.from(event.target.selectedOptions, (option) => option.value),
          })}
        >
          {dependencyOptions.map((option) => <option key={option._id} value={option._id}>{option.title} ({statusNames[option.status] || option.status})</option>)}
        </select>
        {!dependencyOptions.length && <span className="form-helper">Add another task in this project to create a dependency.</span>}
        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : task ? 'Save changes' : 'Create task'}</button>
        </div>
      </form>
    </Modal>
  )
}
