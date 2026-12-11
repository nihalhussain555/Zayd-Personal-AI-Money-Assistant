import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ErrorBoundary } from '../components/common/ErrorBoundary.jsx'
import { SkeletonRows } from '../components/common/Skeleton.jsx'

// Each page is its own chunk, so recharts and the AI screen only download when opened.
const DashboardPage = lazy(() => import('../pages/DashboardPage.jsx'))
const ActivityPage = lazy(() => import('../pages/ActivityPage.jsx'))
const TransactionsPage = lazy(() => import('../pages/TransactionsPage.jsx'))
const TransactionDetailPage = lazy(() => import('../pages/TransactionDetailPage.jsx'))
const AssistantPage = lazy(() => import('../pages/AssistantPage.jsx'))
const CategoriesPage = lazy(() => import('../pages/CategoriesPage.jsx'))
const BudgetsPage = lazy(() => import('../pages/BudgetsPage.jsx'))
const AnalyticsPage = lazy(() => import('../pages/AnalyticsPage.jsx'))
const SavingsPage = lazy(() => import('../pages/SavingsPage.jsx'))
const SettingsPage = lazy(() => import('../pages/SettingsPage.jsx'))

function PageBoundary({ children }) {
  const { pathname } = useLocation()
  return <ErrorBoundary
    scope="page"
    variant="page"
    resetKeys={[pathname]}
  >
    <Suspense fallback={<div className="page-stack"><SkeletonRows count={5}/></div>}>
      {children}
    </Suspense>
  </ErrorBoundary>
}

export function AppRoutes() {
  return <Routes>
    <Route path="/" element={<Navigate to="/dashboard" replace/>}/>
    <Route path="/home" element={<Navigate to="/dashboard" replace/>}/>
    <Route path="/dashboard" element={<PageBoundary><DashboardPage/></PageBoundary>}/>
    <Route path="/activity" element={<PageBoundary><ActivityPage/></PageBoundary>}/>
    <Route path="/transactions" element={<PageBoundary><TransactionsPage/></PageBoundary>}/>
    <Route path="/transactions/:transactionId" element={<PageBoundary><TransactionDetailPage/></PageBoundary>}/>
    <Route path="/assistant" element={<PageBoundary><AssistantPage/></PageBoundary>}/>
    <Route path="/categories" element={<PageBoundary><CategoriesPage/></PageBoundary>}/>
    <Route path="/budgets" element={<PageBoundary><BudgetsPage/></PageBoundary>}/>
    <Route path="/analytics" element={<PageBoundary><AnalyticsPage/></PageBoundary>}/>
    <Route path="/goals" element={<Navigate to="/savings" replace/>}/>
    <Route path="/savings" element={<PageBoundary><SavingsPage/></PageBoundary>}/>
    <Route path="/settings" element={<PageBoundary><SettingsPage/></PageBoundary>}/>
    <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
  </Routes>
}
