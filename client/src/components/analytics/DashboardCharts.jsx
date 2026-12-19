import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity } from 'lucide-react'
import { statusLabel } from '../../utils/format'

const statusColors = { todo: '#d3a454', 'in-progress': '#6f8fcd', done: '#59a785' }
const priorityColors = { low: '#7bb69d', medium: '#8290bb', high: '#dfa65e', urgent: '#d57670' }

function ChartEmpty({ children = 'No data for this period yet.' }) {
  return <div className="analytics-chart-empty"><Activity size={21} /><span>{children}</span></div>
}

function DistributionChart({ title, description, data, colors, emptyMessage }) {
  const chartData = data.map((item) => ({
    name: statusLabel(item._id),
    value: item.count,
    color: colors[item._id] || '#aaa6c7',
  }))

  return (
    <section className="analytics-panel distribution-panel">
      <div className="analytics-panel-heading"><div><h2>{title}</h2><p>{description}</p></div></div>
      {chartData.some((item) => item.value > 0) ? (
        <div className="distribution-content">
          <div className="distribution-chart" role="img" aria-label={`${title} chart`}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={chartData} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={3} stroke="none">
                  {chartData.map((item) => <Cell key={item.name} fill={item.color} />)}
                </Pie>
                <Tooltip formatter={(value, name) => [value, name]} contentStyle={{ border: '1px solid #e8e7ed', borderRadius: 9, fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="distribution-legend">
            {chartData.map((item) => (
              <div className="legend-row" key={item.name}><i style={{ background: item.color }} /><span>{item.name}</span><strong>{item.value}</strong></div>
            ))}
          </div>
        </div>
      ) : <ChartEmpty>{emptyMessage}</ChartEmpty>}
    </section>
  )
}

function ProductivityChart({ title, description, data, formatter, emptyMessage }) {
  if (!data.length) {
    return <section className="analytics-panel productivity-panel"><div className="analytics-panel-heading"><div><h2>{title}</h2><p>{description}</p></div></div><ChartEmpty>{emptyMessage}</ChartEmpty></section>
  }

  const gradientId = `fill-${title.replaceAll(' ', '-')}`
  return (
    <section className="analytics-panel productivity-panel">
      <div className="analytics-panel-heading"><div><h2>{title}</h2><p>{description}</p></div><span className="chart-key"><i />Tasks completed</span></div>
      <div className="productivity-chart" role="img" aria-label={`${title} chart`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#776bd2" stopOpacity={0.2} /><stop offset="100%" stopColor="#776bd2" stopOpacity={0.01} /></linearGradient></defs>
            <CartesianGrid vertical={false} stroke="#eeeef2" strokeDasharray="3 4" />
            <XAxis dataKey="period" tickFormatter={formatter} tickLine={false} axisLine={false} tick={{ fill: '#9697a0', fontSize: 9 }} minTickGap={20} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#a0a1a9', fontSize: 9 }} />
            <Tooltip labelFormatter={formatter} formatter={(value) => [value, 'Completed']} contentStyle={{ border: '1px solid #e8e7ed', borderRadius: 9, fontSize: 10 }} />
            <Area type="monotone" dataKey="completed" stroke="#7669d0" strokeWidth={2} fill={`url(#${gradientId})`} activeDot={{ r: 4, strokeWidth: 0, fill: '#6256c5' }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function formatWeek(period) {
  const [, week] = period.split('-')
  return week ? `W${week}` : period
}

function formatMonth(period) {
  const [year, month] = period.split('-').map(Number)
  if (!year || !month) return period
  return new Intl.DateTimeFormat(undefined, { month: 'short' }).format(new Date(year, month - 1, 1))
}

export default function DashboardCharts({ statusDistribution, priorityDistribution, weeklyProductivity, monthlyProductivity }) {
  const distributionTotal = statusDistribution.reduce((total, item) => total + item.count, 0)

  return (
    <>
      <section className="distribution-grid">
        <DistributionChart title="Task status" description={`${distributionTotal} tasks created in this period`} data={statusDistribution} colors={statusColors} emptyMessage="No task status data in this period." />
        <DistributionChart title="Priority mix" description="Priorities across selected-period tasks" data={priorityDistribution} colors={priorityColors} emptyMessage="No priority data in this period." />
      </section>
      <section className="productivity-grid">
        <ProductivityChart title="Weekly productivity" description="Completions by week in the selected range" data={weeklyProductivity} formatter={formatWeek} emptyMessage="No completed tasks in this date range." />
        <ProductivityChart title="Monthly productivity" description="Completions by month in the selected range" data={monthlyProductivity} formatter={formatMonth} emptyMessage="No completed tasks in this date range." />
      </section>
    </>
  )
}
