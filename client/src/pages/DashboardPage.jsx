import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCheck,
  CircleCheck,
  FolderKanban,
  ListTodo,
  Plus,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import api, { getErrorMessage } from '../api/client'
import { useAuth } from '../context/useAuth'
import { ErrorState, LoadingState } from '../components/PageStates'
import { formatDate, statusLabel } from '../utils/format'

const DashboardCharts = lazy(() => import('../components/analytics/DashboardCharts'))

function AnalyticsEmpty({ children }) {
  return <div className="analytics-chart-empty"><CircleCheck size={21} /><span>{children}</span></div>
}

const ranges = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '12m', label: 'Last 12 months' },
]
function taskProjectId(task) {
  return typeof task.project === 'object' ? task.project?._id : task.project
}

function formatActivity(activity) {
  return `${activity.type === 'task' ? 'Task' : 'Project'} ${activity.action}`
}

export default function DashboardPage() {
  const { user } = useAuth()
  const [range, setRange] = useState('30d')
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadOverview = useCallback(async (signal) => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/analytics/overview', { params: { range }, signal })
      if (!signal?.aborted) setAnalytics(data.data)
    } catch (requestError) {
      if (requestError.code !== 'ERR_CANCELED' && !signal?.aborted) {
        setError(getErrorMessage(requestError, 'Your analytics could not be loaded.'))
      }
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [range])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => loadOverview(controller.signal), 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadOverview])

  const metrics = analytics?.metrics
  const projects = analytics?.projectProgress || []
  const upcoming = analytics?.upcomingDeadlines || []
  const activities = analytics?.recentActivity || []
  const hasWork = Boolean(metrics?.totalTasks || metrics?.totalProjects)

  return (
    <div className="dashboard-page analytics-dashboard">
      <section className="welcome-banner">
        <div className="welcome-copy">
          <span className="welcome-kicker"><Sparkles size={13} /> YOUR WORKSPACE</span>
          <h2>Good things happen<br />when work flows, {user?.name?.split(' ')[0] || 'there'}.</h2>
          <p>Bring your next idea to life, one focused step at a time.</p>
          <Link className="welcome-link" to="/projects">Explore your projects <ArrowRight size={15} /></Link>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-ring art-ring-one" /><div className="art-ring art-ring-two" />
          <div className="art-card art-card-back"><span className="art-card-dot" /><span className="art-line" /><span className="art-line short" /></div>
          <div className="art-card art-card-front"><span className="art-check"><CheckCheck size={17} /></span><span className="art-line" /><span className="art-line medium" /><span className="art-progress"><i /></span></div>
          <span className="art-star">✳</span>
        </div>
      </section>

      <div className="analytics-title-row">
        <div className="section-title-row"><div><h2>Performance overview</h2><p>Real project and task activity for the selected period.</p></div><span className="live-indicator"><i />LIVE DATA</span></div>
        <label className="range-picker"><CalendarDays size={15} /><span className="sr-only">Analytics date range</span><select value={range} onChange={(event) => setRange(event.target.value)} aria-label="Filter analytics by date range">{ranges.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      </div>

      {loading ? <LoadingState label="Aggregating your project analytics…" /> : error ? (
        <ErrorState message={error} onRetry={() => loadOverview()} />
      ) : !hasWork ? (
        <div className="analytics-empty-state">
          <span className="empty-icon"><FolderKanban size={22} /></span>
          <h2>Your progress starts with a project</h2>
          <p>Create a project and add tasks to see real productivity insights here.</p>
          <Link to="/projects" className="button button-primary"><Plus size={15} />Create a project</Link>
        </div>
      ) : (
        <>
          <section className="stats-grid analytics-stats">
            <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-violet"><FolderKanban size={18} /></span><span className="stat-overline">PROJECTS</span></div><strong>{metrics.totalProjects}</strong><span className="stat-foot">In your workspace</span></article>
            <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-blue"><ListTodo size={18} /></span><span className="stat-overline">TOTAL TASKS</span></div><strong>{metrics.totalTasks}</strong><span className="stat-foot">Created in {ranges.find((item) => item.value === range)?.label.toLowerCase()}</span></article>
            <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-green"><CircleCheck size={18} /></span><span className="stat-overline">COMPLETED</span></div><strong>{metrics.completedTasks}</strong><span className="stat-foot"><span className="stat-positive">{metrics.completionPercentage}%</span> completion rate</span></article>
            <article className="stat-card analytics-overdue-stat"><div className="stat-top"><span className="stat-icon stat-amber"><AlertTriangle size={18} /></span><span className="stat-overline">OVERDUE</span></div><strong>{metrics.overdueTasks}</strong><span className="stat-foot">{metrics.pendingTasks} pending tasks in range</span></article>
          </section>

          <Suspense fallback={<LoadingState label="Loading analytics charts…" />}>
            <DashboardCharts
              statusDistribution={analytics.statusDistribution}
              priorityDistribution={analytics.priorityDistribution}
              weeklyProductivity={analytics.weeklyProductivity}
              monthlyProductivity={analytics.monthlyProductivity}
            />
          </Suspense>

          <section className="analytics-lower-grid">
            <article className="analytics-panel project-progress-panel">
              <div className="analytics-panel-heading"><div><h2>Project progress</h2><p>Completion across all your projects</p></div><Link to="/projects" className="text-link">Projects <ArrowRight size={13} /></Link></div>
              {projects.length ? (
                <div className="project-progress-list">
                  {projects.map((project, index) => (
                    <div className="project-progress-row" key={project._id}>
                      <span className={`project-monogram monogram-${index % 4}`}>{project.name?.charAt(0)?.toUpperCase() || 'P'}</span>
                      <div className="project-progress-main"><div className="project-progress-title"><strong>{project.name}</strong><span>{project.completedTasks}/{project.totalTasks} tasks</span></div><div className="analytics-progress-bar"><span style={{ width: `${project.completionPercentage}%` }} /></div></div>
                      <strong className="project-progress-percent">{project.completionPercentage}%</strong>
                    </div>
                  ))}
                </div>
              ) : <AnalyticsEmpty>No projects to report yet.</AnalyticsEmpty>}
            </article>
            <article className="analytics-panel deadlines-panel">
              <div className="analytics-panel-heading"><div><h2>Upcoming deadlines</h2><p>Open tasks with due dates ahead</p></div><Link to="/tasks" className="text-link">Tasks <ArrowRight size={13} /></Link></div>
              {upcoming.length ? (
                <div className="analytics-deadline-list">
                  {upcoming.map((task) => {
                    const project = projects.find((item) => item._id === taskProjectId(task))
                    return <div className="analytics-deadline" key={task._id}><span className="deadline-calendar"><CalendarDays size={15} /></span><div className="analytics-deadline-copy"><strong>{task.title}</strong><span>{project?.name || 'Project'} · {statusLabel(task.status)}</span></div><time>{formatDate(task.dueDate, { month: 'short', day: 'numeric' })}</time></div>
                  })}
                </div>
              ) : <AnalyticsEmpty>No upcoming deadlines.</AnalyticsEmpty>}
            </article>
          </section>

          <section className="analytics-panel recent-activity-panel">
            <div className="analytics-panel-heading"><div><h2>Recent activity</h2><p>Recently created or updated projects and tasks</p></div><span className="activity-range-note">{ranges.find((item) => item.value === range)?.label}</span></div>
            {activities.length ? (
              <div className="activity-list">
                {activities.map((activity) => (
                  <div className="activity-row" key={activity.id}><span className={`activity-icon activity-${activity.type}`}>{activity.type === 'task' ? <CheckCheck size={15} /> : <FolderKanban size={15} />}</span><div className="activity-copy"><strong>{activity.title}</strong><span>{formatActivity(activity)}</span></div><time>{formatDate(activity.occurredAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time></div>
                ))}
              </div>
            ) : <AnalyticsEmpty>No recent project or task updates.</AnalyticsEmpty>}
          </section>
        </>
      )}
    </div>
  )
}
