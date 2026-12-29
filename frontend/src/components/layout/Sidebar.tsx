import { motion } from "framer-motion";
import { NavLink, useNavigate } from "react-router-dom";
import {
  BellRing,
  ClipboardCheck,
  FileBarChart2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useAppData } from "../../context/AppDataContext";
import { useAuth } from "../../context/AuthContext";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS = [
  { to: "/faculty/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/faculty/students", label: "Students", icon: Users },
  { to: "/faculty/attendance", label: "Attendance", icon: ClipboardCheck },
  { to: "/faculty/alerts", label: "Alert Management", icon: BellRing },
  { to: "/faculty/reports", label: "Reports", icon: FileBarChart2 },
  { to: "/faculty/alert-rules", label: "Alert Rules", icon: ShieldAlert },
  { to: "/faculty/accounts", label: "Faculty Management", icon: UserCog },
  { to: "/faculty/settings", label: "Settings", icon: Settings },
];

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const navigate = useNavigate();
  const { dashboardSummary, settings } = useAppData();
  const { user, logout } = useAuth();
  const activeRisks =
    dashboardSummary.warningCount + dashboardSummary.criticalCount;

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#070B16]/70 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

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
                Attendance AI
              </p>
              <p className="text-[11px] text-slate-400">Faculty Console</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav
          className="flex-1 space-y-1 overflow-y-auto px-3 py-5"
          aria-label="Primary navigation"
        >
          <p className="mb-2.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Administration
          </p>
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onCloseMobile}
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
                      layoutId="faculty-active-pill"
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
                  {to === "/faculty/alerts" && activeRisks > 0 && (
                    <span className="relative z-10 inline-flex items-center justify-center rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-300 ring-1 ring-rose-500/30">
                      {activeRisks}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-800/80 p-4 space-y-3">
          <div className="rounded-xl border border-slate-800 bg-[#151E32] p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <ShieldAlert className="h-4 w-4 text-[#4F8CFF]" />
              <span className="truncate">
                {user?.fullName ?? "Faculty Admin"}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Safe ≥ {settings.minimumAttendancePercentage}% · Warn ≥{" "}
              {settings.warningThreshold}% · Crit &lt;{" "}
              {settings.criticalThreshold}%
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
    </>
  );
}
