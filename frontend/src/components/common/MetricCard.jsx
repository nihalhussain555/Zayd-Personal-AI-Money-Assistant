import { SkeletonLine } from './Skeleton.jsx'

export function MetricCard({ label, value, note, icon: Icon, tone = 'green', loading = false }) {
  return <article className={`metric-card${loading ? ' is-loading' : ''}`}>
    <div className={`metric-icon ${tone}`}><Icon size={18}/></div>
    <div className="metric-label">{label}</div>
    <strong className="metric-value">{loading ? <SkeletonLine width="70%"/> : value}</strong>
    <div className="metric-note">{loading ? <SkeletonLine width="45%"/> : note}</div>
  </article>
}
