export function SkeletonLine({ width = '100%' }) {
  return <span className="skeleton-line" style={{ width }}/>
}

export function SkeletonRows({ count = 4 }) {
  return <div className="skeleton-list" role="status" aria-label="Loading">
    {Array.from({ length: count }, (_, index) => <div key={index}/>)}
  </div>
}

export function SkeletonMetric() {
  return <article className="metric-card is-loading" aria-hidden="true">
    <div className="metric-icon"><SkeletonLine width="18px"/></div>
    <div className="metric-label"><SkeletonLine width="58%"/></div>
    <strong className="metric-value"><SkeletonLine width="72%"/></strong>
    <div className="metric-note"><SkeletonLine width="44%"/></div>
  </article>
}

export function SkeletonChart({ height = 210 }) {
  return <div className="skeleton-chart" style={{ height }} role="status" aria-label="Loading chart">
    <span className="skeleton-chart-bar" style={{ height: '42%' }}/>
    <span className="skeleton-chart-bar" style={{ height: '68%' }}/>
    <span className="skeleton-chart-bar" style={{ height: '34%' }}/>
    <span className="skeleton-chart-bar" style={{ height: '78%' }}/>
    <span className="skeleton-chart-bar" style={{ height: '52%' }}/>
  </div>
}

export function SkeletonBlock({ height = 120 }) {
  return <div className="skeleton-block" style={{ height }} role="status" aria-label="Loading"/>
}
