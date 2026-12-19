import { useCallback, useEffect, useState } from 'react'
import { FilePlus2 } from 'lucide-react'
import api, { getErrorMessage } from '../api/client'
import { EmptyState, ErrorState, LoadingState } from './PageStates'
import Modal from './Modal'
import { useToast } from './useToast'

export default function TaskTemplateModal({ projects, onClose, onCreated }) {
  const { showToast } = useToast()
  const [templates, setTemplates] = useState([])
  const [templateId, setTemplateId] = useState('')
  const [projectId, setProjectId] = useState(projects[0]?._id || '')
  const [startDate, setStartDate] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const loadTemplates = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.get('/task-templates')
      const items = response.data.data.templates
      setTemplates(items)
      setTemplateId((current) => current || items[0]?._id || '')
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Templates could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(loadTemplates, 0)
    return () => window.clearTimeout(timer)
  }, [loadTemplates])

  async function createFromTemplate(event) {
    event.preventDefault()
    if (!templateId || !projectId) return
    setSaving(true)
    setError('')
    try {
      await api.post(`/task-templates/${templateId}/tasks`, {
        projectId,
        ...(startDate && { startDate }),
        ...(dueDate && { dueDate }),
      })
      showToast('Task created from template.')
      await onCreated()
      onClose()
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'The task could not be created.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Create from a template" description="Start with a saved task pattern." onClose={onClose}>
      {loading ? <LoadingState label="Loading task templates…" /> : error && !templates.length ? (
        <ErrorState message={error} onRetry={loadTemplates} />
      ) : !templates.length ? (
        <div className="task-template-empty">
          <EmptyState icon={FilePlus2} title="No task templates yet" description="Save a task as a template from its details to reuse it here." />
          <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Close</button></div>
        </div>
      ) : (
        <form className="resource-form" onSubmit={createFromTemplate}>
          {error && <div className="form-alert" role="alert">{error}</div>}
          <label htmlFor="task-template">Task template</label>
          <select id="task-template" className="form-control" value={templateId} onChange={(event) => setTemplateId(event.target.value)} required>
            {templates.map((template) => <option value={template._id} key={template._id}>{template.name}</option>)}
          </select>
          <label htmlFor="template-project">Project</label>
          <select id="template-project" className="form-control" value={projectId} onChange={(event) => setProjectId(event.target.value)} required>
            {projects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
          </select>
          <div className="form-row">
            <div>
              <label htmlFor="template-start">Start date <span>Optional</span></label>
              <input id="template-start" type="date" className="form-control" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </div>
            <div>
              <label htmlFor="template-due">Due date <span>Optional</span></label>
              <input id="template-due" type="date" className="form-control" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="button button-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={saving || !projectId}>{saving ? 'Creating…' : 'Create task'}</button>
          </div>
        </form>
      )}
    </Modal>
  )
}
