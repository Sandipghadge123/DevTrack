import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, ChevronDown, Send, Sparkles, X } from 'lucide-react'
import api, { getErrorMessage } from '../api/client'
import { useAuth } from '../context/useAuth'
import './AiCopilot.css'

function responseParagraphs(text = '') {
  return text.split(/\n{2,}/).flatMap((paragraph) => paragraph.trim() ? [paragraph] : [])
}

function AiText({ text }) {
  return (
    <div className="ai-response-text">
      {responseParagraphs(text).map((paragraph, index) => (
        <p key={index}>{paragraph.split('\n').map((line, lineIndex) => <span key={lineIndex}>{line}{lineIndex < paragraph.split('\n').length - 1 && <br />}</span>)}</p>
      ))}
    </div>
  )
}

function workspaceId(project) {
  return typeof project?.workspace === 'object' ? project.workspace?._id : project?.workspace
}

export default function AiCopilot() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [projects, setProjects] = useState([])
  const [workspaces, setWorkspaces] = useState([])
  const [projectId, setProjectId] = useState('')
  const [messages, setMessages] = useState([])
  const [message, setMessage] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [facts, setFacts] = useState(null)
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [provider, setProvider] = useState(null)
  const messagesEndRef = useRef(null)

  useEffect(() => {
    if (!open) return
    Promise.all([api.get('/projects'), api.get('/workspaces'), api.get('/ai/status')])
      .then(([projectsResponse, workspacesResponse, statusResponse]) => {
        const available = projectsResponse.data.data.projects || []
        setProjects(available)
        setWorkspaces(workspacesResponse.data.data.workspaces || [])
        setProjectId((current) => current || available[0]?._id || '')
        setProvider(statusResponse.data.data)
      })
      .catch((requestError) => setError(getErrorMessage(requestError, 'AI status could not be loaded.')))
  }, [open])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages, suggestions, draft])

  const selectedProject = useMemo(
    () => projects.find((project) => project._id === projectId),
    [projects, projectId],
  )
  const canCreate = useMemo(() => {
    if (!selectedProject) return false
    const id = workspaceId(selectedProject)
    if (!id) return String(selectedProject.owner?._id || selectedProject.owner) === String(user?._id)
    const workspace = workspaces.find((item) => item._id === id)
    const ownerId = typeof workspace?.owner === 'object' ? workspace.owner?._id : workspace?.owner
    const role = ownerId === user?._id ? 'owner' : (workspace?.role || workspace?.myRole || workspace?.userRole || 'viewer')
    return ['owner', 'admin', 'member'].includes(role)
  }, [selectedProject, user, workspaces])

  async function sendChat(event) {
    event.preventDefault()
    const text = message.trim()
    if (!text || !projectId) return
    setBusy(true)
    setError('')
    setMessages((current) => [...current, { role: 'user', text }])
    setMessage('')
    try {
      const { data } = await api.post('/ai/chat', { projectId, message: text })
      setMessages((current) => [...current, { role: 'assistant', text: data.data.text, demo: data.data.demo }])
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'AI request failed'))
    } finally {
      setBusy(false)
    }
  }

  async function loadSuggestions() {
    if (!projectId) return
    setBusy(true)
    setError('')
    setSuggestions([])
    setFacts(null)
    try {
      const { data } = await api.post('/ai/suggestions', { projectId })
      setSuggestions(Array.isArray(data.data.suggestions) ? data.data.suggestions : [])
      setFacts(data.data.facts || null)
      setMessages((current) => [...current, {
        role: 'assistant',
        text: data.data.suggestions?.length ? 'Here are project-specific suggestions based on authorized project data.' : data.data.text,
        demo: data.data.demo,
      }])
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Suggestions could not be loaded'))
    } finally {
      setBusy(false)
    }
  }

  function prepareDraft(suggestion) {
    if (!canCreate) return
    setDraft({
      title: suggestion.title,
      description: suggestion.description || '',
      priority: suggestion.priority || 'medium',
      subtasks: suggestion.subtasks || [],
      checklist: suggestion.checklist || [],
    })
  }

  async function confirmCreate(event) {
    event.preventDefault()
    if (!draft || !canCreate) return
    setBusy(true)
    setError('')
    try {
      await api.post('/ai/confirm-create', { projectId, confirmed: true, task: draft })
      setMessages((current) => [...current, { role: 'assistant', text: `Created "${draft.title}" with ${draft.subtasks.length} subtasks and ${draft.checklist.length} checklist items.` }])
      setDraft(null)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Task could not be created'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {!open && <button type="button" className="ai-copilot-launch" onClick={() => setOpen(true)} aria-label="Open AI Assistant"><Sparkles size={20} /><span>AI Assistant</span></button>}
      {open && (
        <aside className="ai-copilot" aria-label="DevTrack AI Assistant">
          <header className="ai-copilot-header">
            <div><Sparkles size={18} /><strong>AI Assistant</strong></div>
            <button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label="Close AI Assistant"><X size={18} /></button>
          </header>
          {provider?.demo && <div className="ai-demo-banner">Demo mode — simulated responses, not live AI.</div>}
          <label className="ai-project-select">Project
            <select value={projectId} onChange={(event) => { setProjectId(event.target.value); setSuggestions([]); setFacts(null); setDraft(null) }}>
              <option value="">Select project</option>
              {projects.map((project) => <option key={project._id} value={project._id}>{project.name}</option>)}
            </select>
          </label>

          <div className="ai-scroll">
            {!messages.length && !suggestions.length && (
              <p className="ai-empty">Ask about {selectedProject?.name || 'a project'}, request a summary, or generate task suggestions.</p>
            )}
            {messages.map((item, index) => (
              <div className={`ai-message ai-message-${item.role}`} key={`${item.role}-${index}`}>
                {item.demo && <small>Demo response</small>}
                {item.role === 'assistant' ? <AiText text={item.text} /> : <span>{item.text}</span>}
              </div>
            ))}

            {facts && (
              <div className="ai-facts">
                <strong>Authorized project facts</strong>
                <span>{facts.taskCount} tasks · {facts.openTaskCount} open · {facts.completedTaskCount} completed</span>
              </div>
            )}
            {suggestions.length > 0 && (
              <div className="ai-suggestions">
                <div className="ai-suggestions-heading">
                  <strong>Suggested tasks</strong>
                  {provider?.demo && <span>Simulated suggestions</span>}
                </div>
                {suggestions.map((suggestion, index) => (
                  <details className="ai-suggestion-card" key={`${suggestion.title}-${index}`}>
                    <summary>
                      <span><strong>{suggestion.title}</strong><small className={`ai-priority ai-priority-${suggestion.priority || 'medium'}`}>{suggestion.priority || 'medium'} priority</small></span>
                      <ChevronDown size={16} />
                    </summary>
                    <div className="ai-suggestion-preview">
                      <p>{suggestion.description}</p>
                      {suggestion.subtasks?.length > 0 && <div><strong>Subtasks</strong><ul>{suggestion.subtasks.map((item) => <li key={item}>{item}</li>)}</ul></div>}
                      {suggestion.checklist?.length > 0 && <div><strong>Checklist</strong><ul>{suggestion.checklist.map((item) => <li key={item}>{item}</li>)}</ul></div>}
                      {canCreate
                        ? <button type="button" className="button button-primary" onClick={() => prepareDraft(suggestion)}>Create Task</button>
                        : <small className="ai-readonly">Viewer or read-only users cannot create tasks.</small>}
                    </div>
                  </details>
                ))}
              </div>
            )}
            {draft && (
              <form className="ai-confirm" onSubmit={confirmCreate}>
                <strong>Confirm task creation</strong>
                <label>Title<input value={draft.title} maxLength={160} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
                <label>Description<textarea value={draft.description} maxLength={5000} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
                <label>Priority<select value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
                <small>{draft.subtasks.length} subtasks · {draft.checklist.length} checklist items</small>
                <div><button type="button" className="button button-outline" onClick={() => setDraft(null)}>Cancel</button><button type="submit" className="button button-primary" disabled={busy}>Confirm Create</button></div>
              </form>
            )}
            {error && <div className="ai-error" role="alert">{error}</div>}
            <div ref={messagesEndRef} />
          </div>

          <div className="ai-composer">
            <button type="button" className="ai-suggest-button" onClick={loadSuggestions} disabled={busy || !projectId}><Bot size={15} />Suggest tasks</button>
            <form className="ai-compose" onSubmit={sendChat}>
              <input value={message} onChange={(event) => setMessage(event.target.value)} maxLength={4000} placeholder="Ask about this project…" />
              <button type="submit" disabled={busy || !message.trim() || !projectId} aria-label="Send"><Send size={17} /></button>
            </form>
          </div>
        </aside>
      )}
    </>
  )
}
