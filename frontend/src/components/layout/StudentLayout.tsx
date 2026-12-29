import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BellRing,
  ClipboardList,
  FileBarChart2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  UserCircle,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useStudentData } from "../../context/StudentDataContext";

const STUDENT_NAV = [
  { to: "/student/dashboard", label: "My Dashboard", icon: LayoutDashboard },
  { to: "/student/attendance", label: "My Attendance", icon: ClipboardList },
  { to: "/student/alerts", label: "My Alerts", icon: BellRing },
  { to: "/student/reports", label: "My Reports", icon: FileBarChart2 },
  { to: "/student/profile", label: "My Profile", icon: UserCircle },
];

const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  "/student/dashboard": {
    title: "My Attendance Dashboard",
    subtitle: "Personal attendance insights, active warnings, and class recovery plan",
  },
  "/student/attendance": {
    title: "My Attendance",
    subtitle: "Subject-wise attendance totals and calculated compliance rates",
  },
  "/student/alerts": {
    title: "My Alerts",
    subtitle: "Shortage warnings, triggered rules, and resolution updates",
  },
  "/student/reports": {
    title: "My Reports",
    subtitle: "Personal academic attendance report with CSV & print support",
  },
  "/student/profile": {
    title: "My Profile",
    subtitle: "Student enrollment details and portal account information",
  },
};

export function StudentLayout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { data, isLoading, isRefreshing, refreshStudentData } = useStudentData();

  const meta = ROUTE_META[pathname] ?? ROUTE_META["/student/dashboard"];
  const activeAlertsCount =
    data?.alerts.filter((a) => a.status === "ACTIVE").length ?? 0;

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-[#0B1020] text-slate-100">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#070B16]/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Student Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800/80 bg-[#10172A] text-slate-200 transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#4F8CFF] to-[#8B5CF6] text-white shadow-md shadow-[#4F8CFF]/20">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-tight text-white">
                Student Portal
              </p>
              <p className="font-mono text-[11px] text-slate-400">
                {user?.studentUsn ?? user?.username}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav
          className="flex-1 space-y-1 px-3 py-5"
          aria-label="Student navigation"
        >
          <p className="mb-2.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            My Academics
          </p>
          {STUDENT_NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `relative flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? "text-white"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="student-active-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-xl border border-[#4F8CFF]/35 bg-[#4F8CFF]/15"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? "text-[#4F8CFF]" : ""
                      }`}
                    />
                    <span>{label}</span>
                  </span>
                  {to === "/student/alerts" && activeAlertsCount > 0 && (
                    <span className="relative z-10 inline-flex items-center justify-center rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-300 ring-1 ring-rose-500/30">
                      {activeAlertsCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-800/80 p-4 space-y-3">
          <div className="rounded-xl border border-slate-800 bg-[#151E32] p-3">
            <p className="truncate text-xs font-semibold text-white">
              {user?.fullName}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              {user?.department ?? "Student"} · Sem {user?.semester ?? "-"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#151E32] px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-rose-500/50 hover:bg-rose-500/15 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B1020]/85 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-xl border border-slate-800 bg-[#151E32] p-2 text-slate-300 transition hover:bg-slate-800 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="font-display text-lg font-bold tracking-tight text-white sm:text-xl">
                  {meta.title}
                </h1>
                <p className="text-xs text-slate-400">{meta.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="hidden rounded-full border border-[#4F8CFF]/30 bg-[#4F8CFF]/10 px-3 py-1 font-mono text-xs font-medium text-[#7AA8FF] sm:inline-flex">
                {user?.studentUsn ?? user?.username}
              </span>
              <button
                type="button"
                onClick={() => void refreshStudentData()}
                disabled={isLoading || isRefreshing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#151E32] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-700 hover:bg-[#1A243C] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    isLoading || isRefreshing ? "animate-spin" : ""
                  }`}
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#151E32] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
