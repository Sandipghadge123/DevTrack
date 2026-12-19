import { AlertCircle, RefreshCw } from 'lucide-react'

export function LoadingState({ label = 'Loading your workspace…' }) {
  return <div className="state-card"><span className="spinner" /><span>{label}</span></div>
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state-card state-error">
      <AlertCircle size={20} />
      <span>{message}</span>
      {onRetry && <button type="button" className="button button-outline" onClick={onRetry}><RefreshCw size={14} />Try again</button>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon size={22} /></span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  )
}
