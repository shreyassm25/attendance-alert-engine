import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  History,
  Info,
  Play,
  Search,
  ShieldCheck,
} from "lucide-react";
import { PageTransition } from "../components/common/MotionPrimitives";
import { StatCard } from "../components/common/StatCard";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/StateViews";
import { StatusBadge } from "../components/common/StatusBadge";
import { DEPARTMENTS } from "../constants/academics";
import { useAppData } from "../context/AppDataContext";
import { useToast } from "../context/ToastContext";
import type { AlertRecord, AlertSeverity } from "../types";
import { formatIsoTimestamp } from "../utils/attendance";

function explainAlertTrigger(
  alert: AlertRecord,
  safeThreshold: number,
  criticalThreshold: number
): string {
  const transitionPrefix =
    alert.previousSeverity && alert.previousSeverity !== alert.severity
      ? `Transitioned from ${alert.previousSeverity} → ${alert.severity}. `
      : "";

  if (alert.triggeredRuleId === "R003" || alert.severity === "CRITICAL") {
    return `${transitionPrefix}Rule R003 triggered because student attendance (${alert.attendancePercentage.toFixed(
      2
    )}%) dropped strictly below the ${criticalThreshold}% critical threshold.`;
  }
  if (alert.triggeredRuleId === "R002" || alert.severity === "WARNING") {
    return `${transitionPrefix}Rule R002 triggered because attendance (${alert.attendancePercentage.toFixed(
      2
    )}%) falls in the ${criticalThreshold}%–${(safeThreshold - 0.01).toFixed(
      2
    )}% warning band below the ${safeThreshold}% safe policy.`;
  }
  return `${transitionPrefix}Rule R001 triggered because attendance (${alert.attendancePercentage.toFixed(
    2
  )}%) meets or exceeds the ${safeThreshold}% minimum requirement, resolving prior warnings.`;
}

export function AlertsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    alerts,
    alertSummary,
    dashboardSummary,
    settings,
    isLoading,
    error,
    clearError,
    refreshAll,
    fetchFilteredAlerts,
    evaluateAllAlerts,
  } = useAppData();
  const { showToast } = useToast();

  const [severityFilter, setSeverityFilter] = useState<string>("ALL");
  const [departmentFilter, setDepartmentFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"ACTIVE" | "RESOLVED" | "HISTORY">(
    "ACTIVE"
  );
  const [backendFilteredAlerts, setBackendFilteredAlerts] = useState<
    AlertRecord[] | null
  >(null);
  const [isEvaluating, setIsEvaluating] = useState(false);

  useEffect(() => {
    const paramSeverity = searchParams.get("severity");
    if (
      paramSeverity === "SAFE" ||
      paramSeverity === "WARNING" ||
      paramSeverity === "CRITICAL"
    ) {
      setSeverityFilter(paramSeverity);
      if (paramSeverity === "SAFE") {
        setViewMode("HISTORY");
      }
    }
  }, [searchParams]);

  const handleSeverityChange = (value: string) => {
    setSeverityFilter(value);
    if (value === "SAFE") {
      setViewMode("HISTORY");
    }
    if (value === "ALL") {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ severity: value }, { replace: true });
    }
  };

  const hasBackendFilters =
    severityFilter !== "ALL" ||
    departmentFilter !== "ALL" ||
    searchQuery.trim() !== "";

  useEffect(() => {
    if (!hasBackendFilters) {
      setBackendFilteredAlerts(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void fetchFilteredAlerts({
        severity: severityFilter !== "ALL" ? severityFilter : undefined,
        department: departmentFilter !== "ALL" ? departmentFilter : undefined,
        search: searchQuery.trim() || undefined,
      }).then((list) => {
        if (!cancelled) {
          setBackendFilteredAlerts(list);
        }
      });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    alerts,
    departmentFilter,
    fetchFilteredAlerts,
    hasBackendFilters,
    searchQuery,
    severityFilter,
  ]);

  const sourceAlerts = hasBackendFilters
    ? backendFilteredAlerts ?? alerts
    : alerts;

  const filteredAlerts = sourceAlerts.filter((alert) => {
    if (viewMode === "ACTIVE") return alert.status === "ACTIVE";
    if (viewMode === "RESOLVED") return alert.status === "RESOLVED";
    return true;
  });

  const handleRunEvaluation = async () => {
    setIsEvaluating(true);
    const res = await evaluateAllAlerts();
    setIsEvaluating(false);
    if (!res.ok || !res.data) {
      return;
    }
    const d = res.data;
    showToast({
      tone: "info",
      title: `Evaluated ${d.evaluatedStudents} Students`,
      description: `${d.alertsCreated} created · ${d.alertsTransitioned} transitioned · ${d.alertsResolved} resolved · ${d.unchangedStudents} unchanged (duplicates prevented).`,
    });
  };

  if (isLoading) {
    return <LoadingState label="Loading Alert Command Center..." />;
  }

  return (
    <PageTransition>
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void refreshAll()}
          onDismiss={clearError}
        />
      )}

      {/* Command Center KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Critical Alerts"
          value={alertSummary.criticalCount}
          subtitle={`Active below ${settings.criticalThreshold}% critical cutoff`}
          icon={AlertOctagon}
          tone="red"
          onClick={() => {
            setViewMode("ACTIVE");
            handleSeverityChange("CRITICAL");
          }}
        />
        <StatCard
          title="Warning Alerts"
          value={alertSummary.warningCount}
          subtitle={`Active in ${settings.criticalThreshold}%–${(
            settings.minimumAttendancePercentage - 0.01
          ).toFixed(1)}% band`}
          icon={AlertTriangle}
          tone="amber"
          onClick={() => {
            setViewMode("ACTIVE");
            handleSeverityChange("WARNING");
          }}
        />
        <StatCard
          title="Safe Students"
          value={dashboardSummary.safeCount}
          subtitle={`Meeting ≥ ${settings.minimumAttendancePercentage}% attendance rule`}
          icon={ShieldCheck}
          tone="green"
          onClick={() => {
            setViewMode("HISTORY");
            handleSeverityChange("SAFE");
          }}
        />
        <StatCard
          title="Resolved Alerts"
          value={alertSummary.resolvedAlerts}
          subtitle="Warnings resolved upon student recovery"
          icon={CheckCircle2}
          tone="violet"
          onClick={() => {
            setViewMode("RESOLVED");
            handleSeverityChange("ALL");
          }}
        />
      </section>

      {/* Command Toolbar */}
      <section className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-5 shadow-lg shadow-black/20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-[#10172A] p-1">
            <button
              type="button"
              onClick={() => setViewMode("ACTIVE")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                viewMode === "ACTIVE"
                  ? "bg-[#4F8CFF] text-white shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <BellRing className="h-3.5 w-3.5" />
              Active Alerts ({alertSummary.activeAlerts})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("RESOLVED")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                viewMode === "RESOLVED"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Resolved ({alertSummary.resolvedAlerts})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("HISTORY")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                viewMode === "HISTORY"
                  ? "bg-[#8B5CF6] text-white shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Full History ({alertSummary.totalAlerts})
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleRunEvaluation()}
            disabled={isEvaluating}
            className="inline-flex items-center gap-2 rounded-xl bg-[#4F8CFF] px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-[#4F8CFF]/20 transition hover:bg-[#3B76E8] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {isEvaluating ? "Evaluating Rules..." : "Evaluate Alert Rules"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, USN, rule, or message..."
              className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => handleSeverityChange(e.target.value)}
            aria-label="Filter by severity"
            className="rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-slate-200 focus:border-[#4F8CFF] focus:outline-none"
          >
            <option value="ALL">All Severities</option>
            {(["CRITICAL", "WARNING", "SAFE"] as AlertSeverity[]).map((sev) => (
              <option key={sev} value={sev}>
                {sev}
              </option>
            ))}
          </select>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
            className="rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-slate-200 focus:border-[#4F8CFF] focus:outline-none"
          >
            <option value="ALL">All Departments</option>
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Alert Command Cards */}
      {filteredAlerts.length === 0 ? (
        <EmptyState
          title={
            alerts.length === 0
              ? "No alerts recorded"
              : "No alerts match the selected filters"
          }
          description={
            alerts.length === 0
              ? "Run Evaluate Alert Rules or mark student attendance to trigger rule evaluation."
              : "Reset severity, department, or tab filters to inspect stored alert logs."
          }
          actionLabel={alerts.length === 0 ? "Evaluate Alert Rules" : "Show Full History"}
          onAction={() => {
            if (alerts.length === 0) {
              void handleRunEvaluation();
            } else {
              handleSeverityChange("ALL");
              setDepartmentFilter("ALL");
              setSearchQuery("");
              setViewMode("HISTORY");
            }
          }}
        />
      ) : (
        <section className="space-y-3">
          {filteredAlerts.map((alert) => {
            const borderAccent =
              alert.severity === "CRITICAL"
                ? "border-l-rose-500"
                : alert.severity === "WARNING"
                ? "border-l-amber-500"
                : "border-l-emerald-500";

            return (
              <article
                key={alert.id}
                className={`rounded-2xl border border-slate-800/80 border-l-4 ${borderAccent} bg-[#151E32] p-5 shadow-md transition hover:border-slate-700 hover:bg-[#182238]`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-display text-base font-bold text-white">
                        {alert.studentName}
                      </h3>
                      <span className="rounded-md border border-slate-700 bg-[#10172A] px-2 py-0.5 font-mono text-xs font-semibold text-slate-300">
                        {alert.studentUsn}
                      </span>
                      <span className="text-xs text-slate-400">
                        {alert.department} · Sem {alert.semester}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{alert.message}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg border border-slate-700 bg-[#10172A] px-2.5 py-1 font-mono text-xs font-bold text-[#7AA8FF]">
                      {alert.triggeredRuleId}
                    </span>
                    <StatusBadge severity={alert.severity} size="md" />
                    <span className="rounded-full border border-slate-700 bg-[#10172A] px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                      {alert.status}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#10172A]/80 px-4 py-2.5 text-xs">
                  <div className="flex items-start gap-2 text-slate-300">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4F8CFF]" />
                    <span>
                      <strong className="text-slate-100">Rule Explanation:</strong>{" "}
                      {explainAlertTrigger(
                        alert,
                        settings.minimumAttendancePercentage,
                        settings.criticalThreshold
                      )}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 text-slate-400">
                    <span>
                      Rate:{" "}
                      <strong className="font-mono text-white">
                        {alert.attendancePercentage.toFixed(2)}%
                      </strong>
                    </span>
                    <span>{formatIsoTimestamp(alert.createdAt)}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </PageTransition>
  );
}
