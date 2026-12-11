import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Loader } from './components/ui.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';

// Pages
import LoginPage from './pages/LoginPage.jsx';
import AcceptInvitePage from './pages/AcceptInvitePage.jsx';
import ResetPasswordPage from './pages/ResetPasswordPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const AssociationsPage = lazy(() => import('./pages/AssociationsPage.jsx'));
const AssociationProfilePage = lazy(() => import('./pages/AssociationProfilePage.jsx'));
const AssessmentRoundsPage = lazy(() => import('./pages/AssessmentRoundsPage.jsx'));
const AssessmentsPage = lazy(() => import('./pages/AssessmentsPage.jsx'));
const AssessmentFormPage = lazy(() => import('./pages/AssessmentFormPage.jsx'));
const ReviewPage = lazy(() => import('./pages/ReviewPage.jsx'));
const ScorecardPage = lazy(() => import('./pages/ScorecardPage.jsx'));
const ActionPlansPage = lazy(() => import('./pages/ActionPlansPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const UsersPage = lazy(() => import('./pages/UsersPage.jsx'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage.jsx'));
const FormationProfilePage = lazy(() => import('./pages/FormationProfilePage.jsx'));
const CanvasPage = lazy(() => import('./pages/CanvasPage.jsx'));
const BlueprintPage = lazy(() => import('./pages/BlueprintPage.jsx'));
const ProgressPage = lazy(() => import('./pages/ProgressPage.jsx'));
const AssociationReportPage = lazy(() => import('./pages/AssociationReportPage.jsx'));
const ReviewQueuePage = lazy(() => import('./pages/ReviewQueuePage.jsx'));
const RulesPage = lazy(() => import('./pages/RulesPage.jsx'));
const AuditLogPage = lazy(() => import('./pages/AuditLogPage.jsx'));
const BlankFormPage = lazy(() => import('./pages/BlankFormPage.jsx'));

function PrivateRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/print/lqor-form" element={<PrivateRoute><Suspense fallback={<Loader />}><BlankFormPage /></Suspense></PrivateRoute>} />
      <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route index element={<DashboardPage />} />
        <Route path="associations" element={<AssociationsPage />} />
        <Route path="associations/:id" element={<AssociationProfilePage />} />
        <Route path="associations/:id/formation" element={<FormationProfilePage />} />
        <Route path="associations/:id/canvas" element={<CanvasPage />} />
        <Route path="associations/:id/blueprints/:blueprintId" element={<BlueprintPage />} />
        <Route path="associations/:id/progress" element={<ProgressPage />} />
        <Route path="associations/:id/report" element={<AssociationReportPage />} />
        <Route path="assessment-rounds" element={<AssessmentRoundsPage />} />
        <Route path="assessments" element={<AssessmentsPage />} />
        <Route path="assessments/:id" element={<AssessmentFormPage />} />
        <Route path="assessments/:id/form" element={<AssessmentFormPage />} />
        <Route path="review" element={<ReviewQueuePage />} />
        <Route path="settings/rules" element={<RulesPage />} />
        <Route path="settings/audit" element={<AuditLogPage />} />
        <Route path="assessments/:id/review" element={<ReviewPage />} />
        <Route path="assessments/:id/scorecard" element={<ScorecardPage />} />
        <Route path="action-plans" element={<ActionPlansPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
