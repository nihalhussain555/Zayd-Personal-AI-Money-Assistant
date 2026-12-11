import { ErrorBoundary } from './ErrorBoundary.jsx'
import { EmptyState } from './EmptyState.jsx'
import { SkeletonChart } from './Skeleton.jsx'

export function ChartState({
  loading, error, hasData, emptyTitle, emptyText, onRetry, height = 210, children,
}) {
  if (loading) return <SkeletonChart height={height}/>
  if (error) {
    return <div className="chart-state chart-state-error" role="alert">
      <strong>Chart data unavailable</strong>
      <span>{typeof error === 'string' ? error : 'This chart could not load its data.'}</span>
      {onRetry && <button className="text-link" onClick={onRetry}>Try again</button>}
    </div>
  }
  if (!hasData) return <EmptyState title={emptyTitle} text={emptyText}/>
  return <ErrorBoundary variant="chart" scope="chart">{children}</ErrorBoundary>
}
