import { LogOut, Menu, RefreshCw } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAppData } from "../../context/AppDataContext";
import { useAuth } from "../../context/AuthContext";

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

const ROUTE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/faculty/dashboard": {
    title: "Executive Analytics",
    subtitle: "Institutional attendance health, trends, and shortage insights",
  },
  "/faculty/students": {
    title: "Student Management",
    subtitle: "Search enrollments, inspect profiles, and maintain academic rosters",
  },
  "/faculty/attendance": {
    title: "Class-Wise Bulk Attendance",
    subtitle: "Load class rosters, tick present students, and submit or audit attendance sessions",
  },
  "/faculty/alerts": {
    title: "Alert Command Center",
    subtitle: "Rule-triggered shortage warnings, severity breakdowns, and history",
  },
  "/faculty/reports": {
    title: "Reports & Analytics",
    subtitle: "Student, subject, department, and low-attendance exports",
  },
  "/faculty/alert-rules": {
    title: "Alert Rules",
    subtitle: "Inspect active R001–R003 classification boundaries and thresholds",
  },
  "/faculty/accounts": {
    title: "Faculty & Account Management",
    subtitle: "Provision faculty administrators, link student portals, and manage access",
  },
  "/faculty/settings": {
    title: "Platform Settings",
    subtitle: "Configure attendance thresholds and rule-engine evaluation state",
  },
};

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { refreshAll, isLoading, isRefreshing, error } = useAppData();
  const { user, logout } = useAuth();
  const meta = ROUTE_TITLES[pathname] ?? ROUTE_TITLES["/faculty/dashboard"];
  const busy = isLoading || isRefreshing;

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B1020]/85 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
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
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              error
                ? "border-rose-500/35 bg-rose-500/10 text-rose-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                error ? "bg-rose-400" : "bg-emerald-400"
              }`}
            />
            {error ? "API Disconnected" : user?.username ?? "Live SQLite Sync"}
          </span>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={busy}
            title="Refresh data from FastAPI backend"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#151E32] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-700 hover:bg-[#1A243C] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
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
  );
}
