import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Clock3,
  Download,
  FileText,
  ListChecks,
  ListTodo,
  MessageSquare,
  Paperclip,
  Plus,
  Trash2,
} from 'lucide-react'
import api, { getErrorMessage } from '../api/client'
import { useAuth } from '../context/useAuth'
import { EmptyState, LoadingState } from './PageStates'
import Modal from './Modal'
import { useToast } from './useToast'
import { formatDate, statusLabel } from '../utils/format'

const sections = [
  { id: 'details', label: 'Details', icon: FileText },
  { id: 'subtasks', label: 'Subtasks', icon: ListChecks },
  { id: 'checklist', label: 'Checklist', icon: ListTodo },
  { id: 'comments', label: 'Comments', icon: MessageSquare },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'attachments', label: 'Attachments', icon: Paperclip },
  { id: 'time', label: 'Time', icon: Clock3 },
]

function durationLabel(value) {
  const seconds = Math.max(0, Number(value) || 0)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = seconds % 60
  if (hours) return `${hours}h ${minutes}m`
  if (minutes) return `${minutes}m ${remainingSeconds}s`
  return `${remainingSeconds}s`
}

function readableSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function TaskDetailsModal({ task, onClose, onEdit, onUpdated, canUpdate = true }) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [section, setSection] = useState('details')
  const [taskDetails, setTaskDetails] = useState(task)
  const [subtasks, setSubtasks] = useState([])
  const [comments, setComments] = useState([])
  const [activity, setActivity] = useState([])
  const [attachments, setAttachments] = useState([])
  const [timeEntries, setTimeEntries] = useState([])
  const [totalSeconds, setTotalSeconds] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [subtaskTitle, setSubtaskTitle] = useState('')
  const [checklistTitle, setChecklistTitle] = useState('')
  const [commentBody, setCommentBody] = useState('')
  const [editingComment, setEditingComment] = useState('')
  const [editCommentBody, setEditCommentBody] = useState('')
  const [attachmentBusy, setAttachmentBusy] = useState(false)
  const [manualStart, setManualStart] = useState('')
  const [manualEnd, setManualEnd] = useState('')
  const [manualDescription, setManualDescription] = useState('')
  const [templateName, setTemplateName] = useState(`${task.title.slice(0, 88)} template`)
  const [showTemplateForm, setShowTemplateForm] = useState(false)
  const [now, setNow] = useState(0)

  const loadDetails = useCallback(async () => {
    setLoading(true)
    setError('')
    let mainLoaded = false
    try {
      const taskResponse = await api.get(`/tasks/${task._id}`)
      setTaskDetails(taskResponse.data.data.task)
      mainLoaded = true
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Task details could not be loaded.'))
    }
    if (mainLoaded) {
      const requests = [
        ['subtasks', () => api.get(`/tasks/${task._id}/subtasks`)],
        ['comments', () => api.get(`/tasks/${task._id}/comments`)],
        ['activity', () => api.get(`/tasks/${task._id}/activity`)],
        ['attachments', () => api.get(`/tasks/${task._id}/attachments`)],
        ['time', () => api.get(`/tasks/${task._id}/time`)],
      ]
      const failures = []
      await Promise.all(requests.map(async ([name, request]) => {
        try {
          const response = await request()
          if (name === 'subtasks') setSubtasks(response.data.data.subtasks)
          if (name === 'comments') setComments(response.data.data.comments)
          if (name === 'activity') setActivity(response.data.data.activity)
          if (name === 'attachments') setAttachments(response.data.data.attachments)
          if (name === 'time') {
            setTimeEntries(response.data.data.entries)
            setTotalSeconds(response.data.data.totalSeconds)
          }
        } catch (requestError) {
          failures.push(`${name}: ${getErrorMessage(requestError, 'Section could not be loaded.')}`)
        }
      }))
      if (failures.length) setError(failures.join(' | '))
    }
    setLoading(false)
  }, [task._id])

  useEffect(() => {
    const timer = window.setTimeout(loadDetails, 0)
    return () => window.clearTimeout(timer)
  }, [loadDetails])

  const activeTimer = useMemo(() => timeEntries.find((entry) => entry.active), [timeEntries])
  useEffect(() => {
    if (!activeTimer) return undefined
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [activeTimer])

  async function perform(action, message) {
    setError('')
    try {
      await action()
      showToast(message)
      await loadDetails()
      await onUpdated()
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'The task could not be updated.'))
    }
  }

  async function changeStatus(status) {
    await perform(() => api.patch(`/tasks/${task._id}`, { status }), 'Task status updated.')
  }

  async function addSubtask(event) {
    event.preventDefault()
    const title = subtaskTitle.trim()
    if (!title) return
    await perform(() => api.post(`/tasks/${task._id}/subtasks`, { title }), 'Subtask added.')
    setSubtaskTitle('')
  }

  async function updateSubtask(subtask, status) {
    await perform(
      () => api.patch(`/tasks/${task._id}/subtasks/${subtask._id}`, { status }),
      status === 'done' ? 'Subtask completed.' : 'Subtask updated.',
    )
  }

  async function deleteSubtask(subtask) {
    await perform(() => api.delete(`/tasks/${task._id}/subtasks/${subtask._id}`), 'Subtask removed.')
  }

  async function addChecklistItem(event) {
    event.preventDefault()
    const title = checklistTitle.trim()
    if (!title) return
    await perform(() => api.post(`/tasks/${task._id}/checklist`, { title }), 'Checklist item added.')
    setChecklistTitle('')
  }

  async function updateChecklistItem(item, patch) {
    await perform(
      () => api.patch(`/tasks/${task._id}/checklist/${item._id}`, patch),
      patch.completed ? 'Checklist item completed.' : 'Checklist item updated.',
    )
  }

  async function deleteChecklistItem(item) {
    await perform(() => api.delete(`/tasks/${task._id}/checklist/${item._id}`), 'Checklist item removed.')
  }

  async function addComment(event) {
    event.preventDefault()
    const body = commentBody.trim()
    if (!body) return
    await perform(() => api.post(`/tasks/${task._id}/comments`, { body }), 'Comment added.')
    setCommentBody('')
  }

  async function saveComment(comment) {
    const body = editCommentBody.trim()
    if (!body) return
    await perform(
      () => api.patch(`/tasks/${task._id}/comments/${comment._id}`, { body }),
      'Comment updated.',
    )
    setEditingComment('')
    setEditCommentBody('')
  }

  async function deleteComment(comment) {
    if (!window.confirm('Delete this comment?')) return
    await perform(() => api.delete(`/tasks/${task._id}/comments/${comment._id}`), 'Comment deleted.')
  }

  async function uploadAttachment(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setAttachmentBusy(true)
    setError('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      await api.post(`/tasks/${task._id}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      showToast('Attachment uploaded.')
      await loadDetails()
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'The attachment could not be uploaded.'))
    } finally {
      setAttachmentBusy(false)
      event.target.value = ''
    }
  }

  async function downloadAttachment(attachment) {
    try {
      const response = await api.get(`/tasks/${task._id}/attachments/${attachment._id}`, {
        responseType: 'blob',
      })
      const objectUrl = window.URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = attachment.originalName
      link.click()
      window.URL.revokeObjectURL(objectUrl)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'The attachment could not be downloaded.'))
    }
  }

  async function deleteAttachment(attachment) {
    if (!window.confirm(`Delete “${attachment.originalName}”?`)) return
    await perform(
      () => api.delete(`/tasks/${task._id}/attachments/${attachment._id}`),
      'Attachment deleted.',
    )
  }

  async function startTimer() {
    await perform(() => api.post(`/tasks/${task._id}/time/start`, {}), 'Timer started.')
  }

  async function stopTimer() {
    await perform(
      () => api.post(`/tasks/${task._id}/time/${activeTimer._id}/stop`, {}),
      'Timer stopped.',
    )
  }

  async function addManualTime(event) {
    event.preventDefault()
    if (!manualStart || !manualEnd) return
    await perform(() => api.post(`/tasks/${task._id}/time/manual`, {
      startedAt: new Date(manualStart).toISOString(),
      endedAt: new Date(manualEnd).toISOString(),
      description: manualDescription.trim(),
    }), 'Manual time entry added.')
    setManualDescription('')
  }

  async function saveAsTemplate(event) {
    event.preventDefault()
    const name = templateName.trim()
    if (!name) return
    await perform(() => api.post('/task-templates', {
      name,
      title: taskDetails.title,
      description: taskDetails.description,
      priority: taskDetails.priority,
      estimatedMinutes: taskDetails.estimatedMinutes,
      recurrence: taskDetails.recurrence,
    }), 'Task template saved.')
    setShowTemplateForm(false)
  }

  const checklist = taskDetails.checklist || []
  const activeElapsed = activeTimer
    ? Math.max(0, Math.floor((now - new Date(activeTimer.startedAt).getTime()) / 1000))
    : 0

  return (
    <Modal
      title={taskDetails.title}
      description="Task details, collaboration and tracking."
      onClose={onClose}
      className="task-detail-modal"
    >
      <nav className="task-detail-tabs" role="tablist" aria-label="Task detail sections">
        {sections.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            role="tab"
            id={`task-tab-${id}`}
            aria-selected={section === id}
            aria-controls={`task-panel-${id}`}
            className={section === id ? 'task-detail-tab task-detail-tab-active' : 'task-detail-tab'}
            key={id}
            onClick={() => setSection(id)}
          >
            <Icon size={14} /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="task-detail-body" role="tabpanel" id={`task-panel-${section}`} aria-labelledby={`task-tab-${section}`}>
        {error && <div className="form-alert" role="alert">{error} <button type="button" className="task-retry-link" onClick={loadDetails}>Retry</button></div>}
        {loading ? <LoadingState label="Loading task details…" /> : (
          <>
            {section === 'details' && (
              <section className="task-detail-section">
                <div className="task-detail-toolbar">
                  {canUpdate && <label>
                    <span>Status</span>
                    <select className="form-control" value={taskDetails.status} onChange={(event) => changeStatus(event.target.value)}>
                      <option value="todo">To Do</option><option value="in-progress">In Progress</option><option value="done">Done</option>
                    </select>
                  </label>}
                  {canUpdate && <button type="button" className="button button-outline" onClick={() => onEdit(taskDetails)}>Edit task</button>}
                </div>
                {taskDetails.description && <p className="task-detail-description">{taskDetails.description}</p>}
                <dl className="task-detail-facts">
                  <div><dt>Priority</dt><dd>{statusLabel(taskDetails.priority || 'medium')}</dd></div>
                  <div><dt>Due date</dt><dd>{formatDate(taskDetails.dueDate)}</dd></div>
                  <div><dt>Estimated effort</dt><dd>{taskDetails.estimatedMinutes == null ? 'Not set' : `${taskDetails.estimatedMinutes} min`}</dd></div>
                  <div><dt>Recurrence</dt><dd>{taskDetails.recurrence?.enabled ? `Repeats ${taskDetails.recurrence.frequency} on completion` : 'Does not repeat'}</dd></div>
                  <div><dt>Checklist progress</dt><dd>{taskDetails.checklistProgress || 0}% ({checklist.filter((item) => item.completed).length}/{checklist.length})</dd></div>
                </dl>
                <div className="task-progress-track" aria-label={`Checklist ${taskDetails.checklistProgress || 0}% complete`}>
                  <span style={{ width: `${taskDetails.checklistProgress || 0}%` }} />
                </div>
                {canUpdate && <button type="button" className="button button-outline task-template-action" onClick={() => setShowTemplateForm((visible) => !visible)}>
                  Save as template
                </button>}
                {canUpdate && showTemplateForm && (
                  <form className="task-template-save" onSubmit={saveAsTemplate}>
                    <label htmlFor="task-template-name">Template name</label>
                    <input id="task-template-name" className="form-control" value={templateName} maxLength={100} onChange={(event) => setTemplateName(event.target.value)} required />
                    <button type="submit" className="button button-primary">Save template</button>
                  </form>
                )}
              </section>
            )}

            {section === 'checklist' && (
              <section className="task-detail-section">
                <h3>Checklist <span>{taskDetails.checklistProgress || 0}% complete</span></h3>
                {checklist.map((item) => (
                  <div className="task-detail-item" key={item._id}>
                    <label className="task-detail-check">
                      <input type="checkbox" checked={item.completed} disabled={!canUpdate} onChange={(event) => updateChecklistItem(item, { completed: event.target.checked })} />
                      <span className={item.completed ? 'task-detail-item-complete' : ''}>{item.title}</span>
                    </label>
                    {canUpdate && <button type="button" className="icon-button" aria-label={`Remove checklist item ${item.title}`} onClick={() => deleteChecklistItem(item)}><Trash2 size={14} /></button>}
                  </div>
                ))}
                {!checklist.length && <p className="task-detail-muted">No checklist items yet.</p>}
                {canUpdate && <form className="task-detail-inline-form" onSubmit={addChecklistItem}>
                  <input className="form-control" value={checklistTitle} onChange={(event) => setChecklistTitle(event.target.value)} maxLength={160} placeholder="Add a checklist item" aria-label="New checklist item" required />
                  <button className="button button-primary" type="submit"><Plus size={14} />Add</button>
                </form>}
              </section>
            )}

            {section === 'subtasks' && (
              <section className="task-detail-section">
                {subtasks.map((subtask) => (
                  <div className="task-detail-item" key={subtask._id}>
                    <span className={subtask.status === 'done' ? 'task-detail-item-complete' : ''}>{subtask.title}</span>
                    <div className="task-detail-item-actions">
                      {canUpdate ? <select className="filter-select" aria-label={`Status for subtask ${subtask.title}`} value={subtask.status} onChange={(event) => updateSubtask(subtask, event.target.value)}>
                        <option value="todo">To Do</option><option value="in-progress">In Progress</option><option value="done">Done</option>
                      </select> : <span>{statusLabel(subtask.status)}</span>}
                      {canUpdate && <button type="button" className="icon-button" aria-label={`Remove subtask ${subtask.title}`} onClick={() => deleteSubtask(subtask)}><Trash2 size={14} /></button>}
                    </div>
                  </div>
                ))}
                {!subtasks.length && <p className="task-detail-muted">No subtasks yet.</p>}
                {canUpdate && <form className="task-detail-inline-form" onSubmit={addSubtask}>
                  <input className="form-control" value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} maxLength={160} placeholder="Add a subtask" aria-label="New subtask" required />
                  <button className="button button-primary" type="submit"><Plus size={14} />Add</button>
                </form>}
              </section>
            )}

            {section === 'comments' && (
              <section className="task-detail-section">
                {comments.length ? comments.map((comment) => {
                  const ownComment = comment.author?._id === user?._id
                  const isEditing = editingComment === comment._id
                  return (
                    <article className="task-comment" key={comment._id}>
                      <div className="task-comment-heading"><strong>{comment.author?.name || 'Member'}</strong><time>{formatDate(comment.createdAt, { month: 'short', day: 'numeric', year: 'numeric' })}</time></div>
                      {isEditing ? (
                        <form className="task-comment-edit" onSubmit={(event) => { event.preventDefault(); saveComment(comment) }}>
                          <textarea className="form-control form-textarea" value={editCommentBody} onChange={(event) => setEditCommentBody(event.target.value)} maxLength={4000} required />
                          <button type="submit" className="button button-primary">Save</button>
                          <button type="button" className="button button-outline" onClick={() => setEditingComment('')}>Cancel</button>
                        </form>
                      ) : <p>{comment.body}</p>}
                      {canUpdate && ownComment && !isEditing && (
                        <div className="task-comment-actions">
                          <button type="button" onClick={() => { setEditingComment(comment._id); setEditCommentBody(comment.body) }}>Edit</button>
                          <button type="button" onClick={() => deleteComment(comment)}>Delete</button>
                        </div>
                      )}
                    </article>
                  )
                }) : <EmptyState icon={MessageSquare} title="No comments yet" description="Add a comment to keep task decisions in one place." />}
                {canUpdate && <form className="task-detail-comment-form" onSubmit={addComment}>
                  <label htmlFor="task-comment-body">Add a comment</label>
                  <textarea id="task-comment-body" className="form-control form-textarea" value={commentBody} onChange={(event) => setCommentBody(event.target.value)} maxLength={4000} rows={3} required />
                  <button className="button button-primary" type="submit">Post comment</button>
                </form>}
              </section>
            )}

            {section === 'activity' && (
              <section className="task-detail-section">
                {activity.length ? <ol className="task-activity-list">
                  {activity.map((item) => (
                    <li key={item._id}>
                      <span className="task-activity-dot" />
                      <div><strong>{item.summary}</strong><span>{item.actor?.name || 'Member'}</span><time>{formatDate(item.createdAt, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</time></div>
                    </li>
                  ))}
                </ol> : <EmptyState icon={Activity} title="No activity yet" description="Changes and collaboration on this task will appear here." />}
              </section>
            )}

            {section === 'attachments' && (
              <section className="task-detail-section">
                {canUpdate && <label className="task-upload-control">
                  <span>{attachmentBusy ? 'Uploading…' : 'Upload a file (PDF, PNG, JPG or TXT; max 5 MB)'}</span>
                  <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,application/pdf,image/png,image/jpeg,text/plain" disabled={attachmentBusy} onChange={uploadAttachment} />
                </label>}
                {attachments.map((attachment) => (
                  <div className="task-detail-item" key={attachment._id}>
                    <span><strong>{attachment.originalName}</strong><small>{readableSize(attachment.size)}</small></span>
                    <div className="task-detail-item-actions">
                      <button type="button" className="icon-button" aria-label={`Download ${attachment.originalName}`} onClick={() => downloadAttachment(attachment)}><Download size={14} /></button>
                      {canUpdate && <button type="button" className="icon-button" aria-label={`Delete ${attachment.originalName}`} onClick={() => deleteAttachment(attachment)}><Trash2 size={14} /></button>}
                    </div>
                  </div>
                ))}
                {!attachments.length && <EmptyState icon={Paperclip} title="No attachments" description="Upload a private file to keep it with this task." />}
              </section>
            )}

            {section === 'time' && (
              <section className="task-detail-section">
                <div className="task-time-summary">
                  <div><span>Time tracked</span><strong>{durationLabel(totalSeconds)}</strong></div>
                  <div><span>Estimated effort</span><strong>{taskDetails.estimatedMinutes == null ? 'Not set' : durationLabel(taskDetails.estimatedMinutes * 60)}</strong></div>
                </div>
                {canUpdate && <div className="task-time-controls">
                  {activeTimer ? (
                    <button type="button" className="button button-danger" onClick={stopTimer}><Clock3 size={15} />Stop timer · {durationLabel(activeElapsed)}</button>
                  ) : <button type="button" className="button button-primary" onClick={startTimer}><Clock3 size={15} />Start timer</button>}
                </div>}
                {timeEntries.map((entry) => (
                  <div className="task-detail-item" key={entry._id}>
                    <span><strong>{entry.description || (entry.source === 'timer' ? 'Task timer' : 'Manual time')}</strong><small>{formatDate(entry.startedAt, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}{entry.active ? ' · Running' : ''}</small></span>
                    <strong>{durationLabel(entry.active ? entry.elapsedSeconds : entry.durationSeconds)}</strong>
                  </div>
                ))}
                {canUpdate && <form className="task-manual-time-form" onSubmit={addManualTime}>
                  <h3>Add a manual time entry</h3>
                  <label htmlFor="manual-start">Started</label>
                  <input id="manual-start" type="datetime-local" className="form-control" value={manualStart} onChange={(event) => setManualStart(event.target.value)} required />
                  <label htmlFor="manual-end">Ended</label>
                  <input id="manual-end" type="datetime-local" className="form-control" value={manualEnd} onChange={(event) => setManualEnd(event.target.value)} required />
                  <label htmlFor="manual-description">Description <span>Optional</span></label>
                  <input id="manual-description" className="form-control" value={manualDescription} onChange={(event) => setManualDescription(event.target.value)} maxLength={500} />
                  <button type="submit" className="button button-outline">Add time</button>
                </form>}
              </section>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
