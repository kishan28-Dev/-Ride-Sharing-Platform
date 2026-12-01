/**
 * All pages and who may open them.
 *
 *   /                       public (landing, login, register, ...)
 *   /app/...                logged in (RequireAuth) inside the dashboard layout
 *   /app/rider/...          RIDER role       /app/driver/...  DRIVER role
 *   /app/incidents/...      RIDER or DRIVER (report + follow tickets)
 *   /app/admin/...          ADMIN role
 *   Search and Offer ride also need a VERIFIED account (VerifiedGuard).
 *
 * Pages are loaded lazily (only when opened), so the first load stays small.
 */
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import PublicLayout from './components/layout/PublicLayout';
import DashboardLayout from './components/layout/DashboardLayout';
import { RequireAuth, GuestOnly, RoleGuard, VerifiedGuard } from './components/layout/Guards';
import { useAuth, homePath } from './context/AuthContext';
import { PageSpinner } from './components/ui';

const page = (load) => lazy(load);

// public + auth
const LandingPage = page(() => import('./pages/public/LandingPage'));
const LoginPage = page(() => import('./pages/auth/LoginPage'));
const RegisterPage = page(() => import('./pages/auth/RegisterPage'));
const ForgotPasswordPage = page(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = page(() => import('./pages/auth/ResetPasswordPage'));
const VerifyEmailPage = page(() => import('./pages/auth/VerifyEmailPage'));
const NotFoundPage = page(() => import('./pages/public/NotFoundPage'));
// common
const ProfilePage = page(() => import('./pages/common/ProfilePage'));
const VerificationPage = page(() => import('./pages/common/VerificationPage'));
const VerifyPhonePage = page(() => import('./pages/common/VerifyPhonePage'));
const IdUploadPage = page(() => import('./pages/common/IdUploadPage'));
const RideDetailsPage = page(() => import('./pages/common/RideDetailsPage'));
// rider
const SearchRidesPage = page(() => import('./pages/rider/SearchRidesPage'));
const MyBookingsPage = page(() => import('./pages/rider/MyBookingsPage'));
const PlansPage = page(() => import('./pages/rider/PlansPage'));
const BillingPage = page(() => import('./pages/rider/BillingPage'));
// driver
const VehiclesPage = page(() => import('./pages/driver/VehiclesPage'));
const AddVehiclePage = page(() => import('./pages/driver/AddVehiclePage'));
const VehicleDocumentsPage = page(() => import('./pages/driver/VehicleDocumentsPage'));
const OfferRidePage = page(() => import('./pages/driver/OfferRidePage'));
const MyRidesPage = page(() => import('./pages/driver/MyRidesPage'));
const EarningsPage = page(() => import('./pages/driver/EarningsPage'));
// incidents (rider + driver; admins open tickets from their queue)
const MyIncidentsPage = page(() => import('./pages/incidents/MyIncidentsPage'));
const ReportIncidentPage = page(() => import('./pages/incidents/ReportIncidentPage'));
const IncidentDetailPage = page(() => import('./pages/incidents/IncidentDetailPage'));
// admin
const AdminDashboardPage = page(() => import('./pages/admin/AdminDashboardPage'));
const VerificationQueuePage = page(() => import('./pages/admin/VerificationQueuePage'));
const IdReviewPage = page(() => import('./pages/admin/IdReviewPage'));
const DocumentQueuePage = page(() => import('./pages/admin/DocumentQueuePage'));
const DocumentReviewPage = page(() => import('./pages/admin/DocumentReviewPage'));
const IncidentQueuePage = page(() => import('./pages/admin/IncidentQueuePage'));
const UsersPage = page(() => import('./pages/admin/UsersPage'));
const PlansAdminPage = page(() => import('./pages/admin/PlansAdminPage'));

function HomeRedirect() {
  const { mode } = useAuth();
  return <Navigate to={homePath(mode)} replace />;
}

/** Lazy pages inside a layout get their own loading spinner (the layout stays visible). */
const withSuspense = (element) => <Suspense fallback={<PageSpinner />}>{element}</Suspense>;

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={withSuspense(<LandingPage />)} />
        <Route path="verify-email" element={withSuspense(<VerifyEmailPage />)} />
        <Route path="reset-password" element={withSuspense(<ResetPasswordPage />)} />
        <Route element={<GuestOnly />}>
          <Route path="login" element={withSuspense(<LoginPage />)} />
          <Route path="register" element={withSuspense(<RegisterPage />)} />
          <Route path="forgot-password" element={withSuspense(<ForgotPasswordPage />)} />
        </Route>
      </Route>

      <Route path="app" element={<RequireAuth />}>
        <Route element={<DashboardLayout />}>
          <Route index element={<HomeRedirect />} />
          <Route path="profile" element={withSuspense(<ProfilePage />)} />
          <Route path="verification" element={withSuspense(<VerificationPage />)} />
          <Route path="verification/id" element={withSuspense(<IdUploadPage />)} />
          <Route path="verify-phone" element={withSuspense(<VerifyPhonePage />)} />
          <Route path="rides/:id" element={withSuspense(<RideDetailsPage />)} />

          <Route path="rider" element={<RoleGuard roles={['RIDER']} />}>
            <Route element={<VerifiedGuard action="search and book rides" />}>
              <Route path="search" element={withSuspense(<SearchRidesPage />)} />
            </Route>
            <Route path="bookings" element={withSuspense(<MyBookingsPage />)} />
            <Route path="plans" element={withSuspense(<PlansPage />)} />
            <Route path="billing" element={withSuspense(<BillingPage />)} />
          </Route>

          <Route path="driver" element={<RoleGuard roles={['DRIVER']} />}>
            <Route path="vehicles" element={withSuspense(<VehiclesPage />)} />
            <Route path="vehicles/new" element={withSuspense(<AddVehiclePage />)} />
            <Route path="vehicles/:id" element={withSuspense(<VehicleDocumentsPage />)} />
            <Route path="rides" element={withSuspense(<MyRidesPage />)} />
            <Route path="earnings" element={withSuspense(<EarningsPage />)} />
            <Route element={<VerifiedGuard action="offer rides" />}>
              <Route path="offer" element={withSuspense(<OfferRidePage />)} />
            </Route>
          </Route>

          <Route path="incidents" element={<RoleGuard roles={['RIDER', 'DRIVER']} />}>
            <Route index element={withSuspense(<MyIncidentsPage />)} />
            <Route path="new" element={withSuspense(<ReportIncidentPage />)} />
            <Route path=":id" element={withSuspense(<IncidentDetailPage />)} />
          </Route>

          <Route path="admin" element={<RoleGuard roles={['ADMIN']} />}>
            <Route index element={withSuspense(<AdminDashboardPage />)} />
            <Route path="verifications" element={withSuspense(<VerificationQueuePage />)} />
            <Route path="verifications/:id" element={withSuspense(<IdReviewPage />)} />
            <Route path="documents" element={withSuspense(<DocumentQueuePage />)} />
            <Route path="documents/:id" element={withSuspense(<DocumentReviewPage />)} />
            <Route path="incidents" element={withSuspense(<IncidentQueuePage />)} />
            <Route path="incidents/:id" element={withSuspense(<IncidentDetailPage />)} />
            <Route path="users" element={withSuspense(<UsersPage />)} />
            <Route path="plans" element={withSuspense(<PlansAdminPage />)} />
          </Route>
          <Route path="*" element={withSuspense(<NotFoundPage inApp />)} />
        </Route>
      </Route>

      <Route path="*" element={withSuspense(<NotFoundPage />)} />
    </Routes>
  );
}
