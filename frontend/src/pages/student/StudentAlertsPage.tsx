import { useState } from "react";
import { PageTransition } from "../../components/common/MotionPrimitives";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
} from "../../components/common/StateViews";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useStudentData } from "../../context/StudentDataContext";
import type { AlertSeverity } from "../../types";
import { formatIsoTimestamp } from "../../utils/attendance";

export function StudentAlertsPage() {
  const { data, isLoading, error, clearError, refreshStudentData } =
    useStudentData();
  const [severityFilter, setSeverityFilter] = useState<"ALL" | AlertSeverity>(
    "ALL"
  );

  if (isLoading || (!data && !error)) {
    return <LoadingState label="Loading your alerts..." />;
  }

  if (error && !data) {
    return (
      <ErrorBanner
        message={error}
        onRetry={() => void refreshStudentData()}
        onDismiss={clearError}
      />
    );
  }

  if (!data) return null;

  const filtered = data.alerts.filter(
    (a) => severityFilter === "ALL" || a.severity === severityFilter
  );

  return (
    <PageTransition>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-[#151E32] p-4 shadow-lg">
        <div>
          <h2 className="font-display text-sm font-bold text-white">
            My Shortage Alerts ({filtered.length})
          </h2>
          <p className="text-xs text-slate-400">
            Policy: Safe ≥ {data.improvement.safeThreshold}% · Critical &lt;{" "}
            {data.improvement.criticalThreshold}%
          </p>
        </div>

        <select
          value={severityFilter}
          onChange={(e) =>
            setSeverityFilter(e.target.value as "ALL" | AlertSeverity)
          }
          aria-label="Filter alerts by severity"
          className="rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-xs font-medium text-slate-200 focus:border-[#4F8CFF] focus:outline-none"
        >
          <option value="ALL">All Severities</option>
          <option value="CRITICAL">CRITICAL</option>
          <option value="WARNING">WARNING</option>
          <option value="SAFE">SAFE</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No alerts to display"
          description="No shortage warnings match the selected filter on your record."
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800 text-sm">
              <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Rule</th>
                  <th className="px-4 py-3">Attendance %</th>
                  <th className="px-4 py-3">Severity &amp; Status</th>
                  <th className="px-4 py-3">Message</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((alert) => (
                  <tr key={alert.id} className="hover:bg-[#1A243C]/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#7AA8FF]">
                      {alert.triggeredRuleId}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-white">
                      {alert.attendancePercentage.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <StatusBadge severity={alert.severity} />
                        <span className="rounded border border-slate-700 bg-[#10172A] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                          {alert.status}
                        </span>
                      </div>
                    </td>
                    <td className="max-w-md px-4 py-3 text-xs text-slate-300">
                      {alert.message}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">
                      {formatIsoTimestamp(alert.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </PageTransition>
  );
}
