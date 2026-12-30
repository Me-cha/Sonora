import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';

const DashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const AgentsPage = lazy(() => import('@/pages/agents/AgentsPage').then((module) => ({ default: module.AgentsPage })));
const AgentDetailPage = lazy(() => import('@/pages/agents/AgentDetailPage').then((module) => ({ default: module.AgentDetailPage })));
const ApiKeysPage = lazy(() => import('@/pages/api-keys/ApiKeysPage').then((module) => ({ default: module.ApiKeysPage })));

const AnalyticsPage = lazy(() => import('@/pages/analytics/AnalyticsPage').then((module) => ({ default: module.AnalyticsPage })));

function PageFallback() {
  return <AppLayout><div className="grid min-h-72 place-items-center"><LoaderCircle className="size-5 animate-spin text-muted-foreground" /></div></AppLayout>;
}

function NotFoundPage() {
  return <AppLayout><div className="mx-auto max-w-xl py-16 text-center"><h1 className="text-2xl font-semibold tracking-tight">Page not found</h1><p className="mt-2 text-sm text-muted-foreground">That workspace page doesn’t exist.</p><Link className="mt-5 inline-flex h-8 items-center rounded-lg border bg-background px-3 text-sm hover:bg-muted" to="/">Back to dashboard</Link></div></AppLayout>;
}

function LegacyEditRedirect() {
  const { id } = useParams();
  return <Navigate to={`/agents/${encodeURIComponent(id)}`} replace />;
}

export default function App() {
  return <Suspense fallback={<PageFallback />}><Routes>
    <Route path="/" element={<DashboardPage />} />
    <Route path="/agents" element={<AgentsPage />} />
    <Route path="/agents/new" element={<Navigate to="/agents" replace />} />
    <Route path="/agents/:id" element={<AgentDetailPage />} />
    <Route path="/agents/:id/edit" element={<LegacyEditRedirect />} />
    <Route path="/analytics" element={<AnalyticsPage />} />
    <Route path="/api-keys" element={<ApiKeysPage />} />
    <Route path="/providers" element={<Navigate to="/api-keys" replace />} />
    <Route path="*" element={<NotFoundPage />} />
  </Routes></Suspense>;
}
