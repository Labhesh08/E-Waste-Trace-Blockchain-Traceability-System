import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { getRoleDashboardPath } from './lib/routes';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';

const lazyPage = (loader, exportName) => React.lazy(() =>
  loader().then((module) => ({ default: module[exportName] }))
);

const LandingPage = lazyPage(() => import('./pages/LandingPage'), 'LandingPage');
const DemoPage = lazyPage(() => import('./pages/DemoPage'), 'DemoPage');
const TrackPage = lazyPage(() => import('./pages/TrackPage'), 'TrackPage');
const LoginPage = lazyPage(() => import('./pages/LoginPage'), 'LoginPage');
const RegisterPage = lazyPage(() => import('./pages/RegisterPage'), 'RegisterPage');
const AccessDeniedPage = lazyPage(() => import('./pages/AccessDeniedPage'), 'AccessDeniedPage');
const NotFoundPage = lazyPage(() => import('./pages/NotFoundPage'), 'NotFoundPage');
const CustomerDashboard = lazyPage(() => import('./pages/CustomerDashboard'), 'CustomerDashboard');
const RegisterEWastePage = lazyPage(() => import('./pages/RegisterEWastePage'), 'RegisterEWastePage');
const MyEWastePage = lazyPage(() => import('./pages/MyEWastePage'), 'MyEWastePage');
const ItemDetailsPage = lazyPage(() => import('./pages/ItemDetailsPage'), 'ItemDetailsPage');
const PickupRequestPage = lazyPage(() => import('./pages/PickupRequestPage'), 'PickupRequestPage');
const MyPickupsPage = lazyPage(() => import('./pages/MyPickupsPage'), 'MyPickupsPage');
const CollectionDashboard = lazyPage(() => import('./pages/CollectionDashboard'), 'CollectionDashboard');
const TransporterDashboard = lazyPage(() => import('./pages/TransporterDashboard'), 'TransporterDashboard');
const RecyclerDashboard = lazyPage(() => import('./pages/RecyclerDashboard'), 'RecyclerDashboard');
const AdminDashboard = lazyPage(() => import('./pages/AdminDashboard'), 'AdminDashboard');
const AuthorityDashboard = lazyPage(() => import('./pages/AuthorityDashboard'), 'AuthorityDashboard');
const OverviewPage = lazyPage(() => import('./pages/OverviewPage'), 'OverviewPage');
const DeviceRegistryPage = lazyPage(() => import('./pages/DeviceRegistryPage'), 'DeviceRegistryPage');
const CustodyTransfersPage = lazyPage(() => import('./pages/CustodyTransfersPage'), 'CustodyTransfersPage');
const BlockchainVerificationPage = lazyPage(() => import('./pages/BlockchainVerificationPage'), 'BlockchainVerificationPage');
const ComplaintsPage = lazyPage(() => import('./pages/ComplaintsPage'), 'ComplaintsPage');

// Layout wrapper for public pages with top Navbar and bottom Footer
function PublicLayout({ children }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F1F0EB] text-[#334155] transition-colors duration-200 overflow-x-hidden">
      <Navbar />
      <main className="flex-1 w-full">{children}</main>
      <Footer />
    </div>
  );
}

function PageLoading() {
  return (
    <div className="flex min-h-48 items-center justify-center px-6" role="status" aria-live="polite">
      <span className="text-sm text-slate-600">Loading page…</span>
    </div>
  );
}

// Scroll to top on route change helper
function ScrollToTop() {
  const { pathname, search } = useLocation();
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return null;
}

// Redirects generic /dashboard to the authenticated user's specific portal
function RoleDashboardRedirect() {
  const { user } = useAuth();
  return <Navigate to={getRoleDashboardPath(user?.role)} replace />;
}

// Redirects legacy /devices to role-appropriate item list or facility queue
function DeviceRegistryRedirect() {
  const { user } = useAuth();
  if (user?.role === 'customer') {
    return <Navigate to="/dashboard/customer/items" replace />;
  }
  return <Navigate to={getRoleDashboardPath(user?.role)} replace />;
}

export default function App() {
  React.useEffect(() => {
    document.title = "E-WASTE TRACE | Enterprise E-Waste Lifecycle & Blockchain Provenance";
  }, []);

  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <ScrollToTop />
          <React.Suspense fallback={<PageLoading />}>
          <Routes>
            {/* Public Routes with Navbar and Footer */}
            <Route
              path="/"
              element={
                <PublicLayout>
                  <LandingPage />
                </PublicLayout>
              }
            />
            <Route
              path="/demo"
              element={
                <PublicLayout>
                  <DemoPage />
                </PublicLayout>
              }
            />
            <Route
              path="/track"
              element={
                <PublicLayout>
                  <TrackPage />
                </PublicLayout>
              }
            />
            <Route
              path="/track/:publicToken"
              element={
                <PublicLayout>
                  <TrackPage />
                </PublicLayout>
              }
            />
            <Route
              path="/login"
              element={
                <PublicLayout>
                  <LoginPage />
                </PublicLayout>
              }
            />
            <Route
              path="/register"
              element={
                <PublicLayout>
                  <RegisterPage />
                </PublicLayout>
              }
            />
            <Route
              path="/access-denied"
              element={
                <PublicLayout>
                  <AccessDeniedPage />
                </PublicLayout>
              }
            />

            {/* Protected Customer Routes (Server & Client Enforced RBAC) */}
            <Route
              path="/dashboard/customer"
              element={
                <ProtectedRoute allowedRoles={['customer', 'admin']}>
                  <CustomerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/customer/items"
              element={
                <ProtectedRoute allowedRoles={['customer', 'admin']}>
                  <MyEWastePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/customer/register"
              element={
                <ProtectedRoute allowedRoles={['customer', 'admin']}>
                  <RegisterEWastePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/customer/pickups"
              element={
                <ProtectedRoute allowedRoles={['customer', 'admin']}>
                  <MyPickupsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/customer/items/:id"
              element={
                <ProtectedRoute allowedRoles={['customer', 'admin']}>
                  <ItemDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/customer/items/:id/pickup"
              element={
                <ProtectedRoute allowedRoles={['customer', 'admin']}>
                  <PickupRequestPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/customer/complaints"
              element={
                <ProtectedRoute allowedRoles={['customer', 'recycler', 'authority', 'admin']}>
                  <ComplaintsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/collection"
              element={
                <ProtectedRoute allowedRoles={['collector', 'admin']}>
                  <CollectionDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/collector"
              element={
                <ProtectedRoute allowedRoles={['collector', 'admin']}>
                  <CollectionDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/transporter"
              element={
                <ProtectedRoute allowedRoles={['transporter', 'admin']}>
                  <TransporterDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/recycler"
              element={
                <ProtectedRoute allowedRoles={['recycler', 'admin']}>
                  <RecyclerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/authority"
              element={
                <ProtectedRoute allowedRoles={['authority', 'admin']}>
                  <AuthorityDashboard />
                </ProtectedRoute>
              }
            />

            {/* Unified Platform Role-Based Routing */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute allowedRoles={['customer', 'collector', 'transporter', 'recycler', 'authority', 'admin']}>
                  <RoleDashboardRedirect />
                </ProtectedRoute>
              }
            />
            <Route
              path="/overview"
              element={
                <ProtectedRoute allowedRoles={['customer', 'collector', 'transporter', 'recycler', 'authority', 'admin']}>
                  <RoleDashboardRedirect />
                </ProtectedRoute>
              }
            />
            <Route
              path="/devices"
              element={
                <ProtectedRoute allowedRoles={['customer', 'collector', 'transporter', 'recycler', 'authority', 'admin']}>
                  <DeviceRegistryRedirect />
                </ProtectedRoute>
              }
            />
            <Route
              path="/devices/:id"
              element={
                <ProtectedRoute allowedRoles={['customer', 'collector', 'transporter', 'recycler', 'authority', 'admin']}>
                  <ItemDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/journey"
              element={
                <ProtectedRoute allowedRoles={['customer', 'collector', 'transporter', 'recycler', 'authority', 'admin']}>
                  <DeviceRegistryRedirect />
                </ProtectedRoute>
              }
            />
            <Route
              path="/journey/:id"
              element={
                <ProtectedRoute allowedRoles={['customer', 'collector', 'transporter', 'recycler', 'authority', 'admin']}>
                  <ItemDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/custody-transfers"
              element={
                <ProtectedRoute allowedRoles={['collector', 'transporter', 'recycler', 'authority', 'admin']}>
                  <Navigate to="/dashboard/recycler" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/verification"
              element={
                <ProtectedRoute allowedRoles={['customer', 'collector', 'transporter', 'recycler', 'authority', 'admin']}>
                  <BlockchainVerificationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/suspicious-activity"
              element={
                <ProtectedRoute allowedRoles={['authority', 'admin']}>
                  <Navigate to="/dashboard/authority" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cases"
              element={
                <ProtectedRoute allowedRoles={['authority', 'admin']}>
                  <Navigate to="/dashboard/authority" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/recycling-outcomes"
              element={
                <ProtectedRoute allowedRoles={['recycler', 'authority', 'admin']}>
                  <Navigate to="/dashboard/recycler" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/audit-logs"
              element={
                <ProtectedRoute allowedRoles={['authority', 'admin']}>
                  <Navigate to="/dashboard/authority" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizations"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <Navigate to="/dashboard/admin" replace />
                </ProtectedRoute>
              }
            />

            {/* 404 Catch-All Page */}
            <Route
              path="*"
              element={
                <PublicLayout>
                  <NotFoundPage />
                </PublicLayout>
              }
            />
          </Routes>
          </React.Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
