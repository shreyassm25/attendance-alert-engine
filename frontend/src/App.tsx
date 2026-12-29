import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoadingState } from "./components/common/StateViews";
import { AppLayout } from "./components/layout/AppLayout";
import { StudentLayout } from "./components/layout/StudentLayout";
import { AppDataProvider } from "./context/AppDataContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { StudentDataProvider } from "./context/StudentDataContext";
import { ToastProvider } from "./context/ToastContext";
import type { UserRole } from "./types";

const LoginLandingPage = lazy(() =>
  import("./pages/LoginLandingPage").then((m) => ({ default: m.LoginLandingPage }))
);
const StudentLoginPage = lazy(() =>
  import("./pages/StudentLoginPage").then((m) => ({ default: m.StudentLoginPage }))
);
const FacultyLoginPage = lazy(() =>
  import("./pages/FacultyLoginPage").then((m) => ({ default: m.FacultyLoginPage }))
);

const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);
const StudentsPage = lazy(() =>
  import("./pages/StudentsPage").then((m) => ({ default: m.StudentsPage }))
);
const AttendancePage = lazy(() =>
  import("./pages/AttendancePage").then((m) => ({ default: m.AttendancePage }))
);
const AlertsPage = lazy(() =>
  import("./pages/AlertsPage").then((m) => ({ default: m.AlertsPage }))
);
const ReportsPage = lazy(() =>
  import("./pages/ReportsPage").then((m) => ({ default: m.ReportsPage }))
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);
const FacultyAccountsPage = lazy(() =>
  import("./pages/FacultyAccountsPage").then((m) => ({
    default: m.FacultyAccountsPage,
  }))
);

const StudentDashboardPage = lazy(() =>
  import("./pages/student/StudentDashboardPage").then((m) => ({
    default: m.StudentDashboardPage,
  }))
);
const StudentAttendancePage = lazy(() =>
  import("./pages/student/StudentAttendancePage").then((m) => ({
    default: m.StudentAttendancePage,
  }))
);
const StudentAlertsPage = lazy(() =>
  import("./pages/student/StudentAlertsPage").then((m) => ({
    default: m.StudentAlertsPage,
  }))
);
const StudentReportsPage = lazy(() =>
  import("./pages/student/StudentReportsPage").then((m) => ({
    default: m.StudentReportsPage,
  }))
);
const StudentProfilePage = lazy(() =>
  import("./pages/student/StudentProfilePage").then((m) => ({
    default: m.StudentProfilePage,
  }))
);

function FullScreenLoader() {
  return (
    <div className="min-h-screen bg-[#0B1020] p-6">
      <LoadingState label="Verifying authentication session..." />
    </div>
  );
}

function RoleRedirect() {
  const { user, isAuthLoading } = useAuth();
  if (isAuthLoading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Navigate
      to={user.role === "FACULTY" ? "/faculty/dashboard" : "/student/dashboard"}
      replace
    />
  );
}

function PublicAuthRoute({ children }: { children: ReactNode }) {
  const { user, isAuthLoading } = useAuth();
  if (isAuthLoading) return <FullScreenLoader />;
  if (user) {
    return (
      <Navigate
        to={user.role === "FACULTY" ? "/faculty/dashboard" : "/student/dashboard"}
        replace
      />
    );
  }
  return <>{children}</>;
}

function ProtectedRoleRoute({
  allowedRole,
  children,
}: {
  allowedRole: UserRole;
  children: ReactNode;
}) {
  const { user, isAuthLoading } = useAuth();
  if (isAuthLoading) return <FullScreenLoader />;

  if (!user) {
    return (
      <Navigate
        to={allowedRole === "FACULTY" ? "/faculty/login" : "/student/login"}
        replace
      />
    );
  }

  if (user.role !== allowedRole) {
    return (
      <Navigate
        to={user.role === "FACULTY" ? "/faculty/dashboard" : "/student/dashboard"}
        replace
      />
    );
  }

  return <>{children}</>;
}

function FacultyRoutesShell() {
  return (
    <ProtectedRoleRoute allowedRole="FACULTY">
      <AppLayout>
        <Suspense fallback={<LoadingState label="Loading view..." />}>
          <Routes>
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="students" element={<StudentsPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="alerts" element={<AlertsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="alert-rules" element={<SettingsPage />} />
            <Route path="accounts" element={<FacultyAccountsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/faculty/dashboard" replace />} />
          </Routes>
        </Suspense>
      </AppLayout>
    </ProtectedRoleRoute>
  );
}

function StudentRoutesShell() {
  return (
    <ProtectedRoleRoute allowedRole="STUDENT">
      <StudentLayout>
        <Suspense fallback={<LoadingState label="Loading view..." />}>
          <Routes>
            <Route path="dashboard" element={<StudentDashboardPage />} />
            <Route path="attendance" element={<StudentAttendancePage />} />
            <Route path="alerts" element={<StudentAlertsPage />} />
            <Route path="reports" element={<StudentReportsPage />} />
            <Route path="profile" element={<StudentProfilePage />} />
            <Route path="*" element={<Navigate to="/student/dashboard" replace />} />
          </Routes>
        </Suspense>
      </StudentLayout>
    </ProtectedRoleRoute>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppDataProvider>
            <StudentDataProvider>
              <Suspense fallback={<FullScreenLoader />}>
                <Routes>
                  <Route path="/" element={<RoleRedirect />} />
                  <Route
                    path="/login"
                    element={
                      <PublicAuthRoute>
                        <LoginLandingPage />
                      </PublicAuthRoute>
                    }
                  />
                  <Route
                    path="/student/login"
                    element={
                      <PublicAuthRoute>
                        <StudentLoginPage />
                      </PublicAuthRoute>
                    }
                  />
                  <Route
                    path="/faculty/login"
                    element={
                      <PublicAuthRoute>
                        <FacultyLoginPage />
                      </PublicAuthRoute>
                    }
                  />

                  <Route path="/faculty/*" element={<FacultyRoutesShell />} />
                  <Route path="/student/*" element={<StudentRoutesShell />} />

                  {/* Legacy paths redirect cleanly via role guard */}
                  <Route path="/students" element={<Navigate to="/faculty/students" replace />} />
                  <Route path="/attendance" element={<Navigate to="/faculty/attendance" replace />} />
                  <Route path="/alerts" element={<Navigate to="/faculty/alerts" replace />} />
                  <Route path="/reports" element={<Navigate to="/faculty/reports" replace />} />
                  <Route path="/settings" element={<Navigate to="/faculty/settings" replace />} />
                  <Route path="*" element={<RoleRedirect />} />
                </Routes>
              </Suspense>
            </StudentDataProvider>
          </AppDataProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
