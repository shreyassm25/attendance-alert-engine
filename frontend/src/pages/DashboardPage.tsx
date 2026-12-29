import { useNavigate } from "react-router-dom";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { AttendanceDistributionChart } from "../components/charts/AttendanceDistributionChart";
import { AttendanceTrendChart } from "../components/charts/AttendanceTrendChart";
import { DepartmentAttendanceChart } from "../components/charts/DepartmentAttendanceChart";
import { PageTransition } from "../components/common/MotionPrimitives";
import { StatCard } from "../components/common/StatCard";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/StateViews";
import { StatusBadge } from "../components/common/StatusBadge";
import { useAppData } from "../context/AppDataContext";
import { formatIsoTimestamp } from "../utils/attendance";

export function DashboardPage() {
  const navigate = useNavigate();
  const {
    dashboardSummary,
    departmentMetrics,
    attendanceRecords,
    lowAttendanceReports,
    settings,
    isLoading,
    error,
    clearError,
    refreshAll,
  } = useAppData();

  if (isLoading) {
    return <LoadingState label="Compiling institutional attendance intelligence..." />;
  }

  const recentAlerts = dashboardSummary.recentAlerts;
  const atRiskStudentsCount =
    dashboardSummary.warningCount + dashboardSummary.criticalCount;
  const safeRatio =
    dashboardSummary.totalStudents > 0
      ? Math.round((dashboardSummary.safeCount / dashboardSummary.totalStudents) * 100)
      : 0;
  const priorityAttention = lowAttendanceReports.slice(0, 5);

  return (
    <PageTransition>
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void refreshAll()}
          onDismiss={clearError}
        />
      )}

      {/* Asymmetric Bento KPI Layout */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Hero Institutional Compliance Card */}
        <div className="relative overflow-hidden rounded-2xl border border-[#4F8CFF]/30 bg-gradient-to-br from-[#151E32] via-[#151E32] to-[#1A243C] p-6 shadow-xl shadow-black/25 xl:col-span-5">
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#4F8CFF]/15 blur-2xl" />
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4F8CFF]/30 bg-[#4F8CFF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#7AA8FF]">
                <TrendingUp className="h-3 w-3" />
                Institutional Average
              </span>
              <p className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white">
                {dashboardSummary.averageAttendance.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Policy minimum: <strong className="text-slate-200">{settings.minimumAttendancePercentage}%</strong> · {safeRatio}% of students compliant
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Compliant
              </p>
              <p className="mt-1 font-display text-xl font-bold text-emerald-400">
                {dashboardSummary.safeCount}/{dashboardSummary.totalStudents}
              </p>
            </div>
          </div>

          {/* Progress Bar vs Target */}
          <div className="mt-5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#4F8CFF] to-[#8B5CF6] transition-all duration-500"
                style={{
                  width: `${Math.min(100, Math.max(0, dashboardSummary.averageAttendance))}%`,
                }}
              />
            </div>
          </div>

          {/* Quick Actions */}
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate("/faculty/attendance")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#4F8CFF] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#3B76E8]"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Mark Attendance
            </button>
            <button
              type="button"
              onClick={() => navigate("/faculty/students?action=add")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#10172A] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#4F8CFF]" />
              Add Student
            </button>
            <button
              type="button"
              onClick={() => navigate("/faculty/reports")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#10172A] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <FileBarChart2 className="h-3.5 w-3.5 text-[#8B5CF6]" />
              Reports
            </button>
          </div>
        </div>

        {/* 4 Focused KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:col-span-7">
          <StatCard
            title="Total Students"
            value={dashboardSummary.totalStudents}
            subtitle="Enrolled across all academic departments"
            icon={Users}
            tone="blue"
            onClick={() => navigate("/faculty/students")}
          />
          <StatCard
            title="Students at Risk"
            value={atRiskStudentsCount}
            subtitle={`${dashboardSummary.warningCount} warning · ${dashboardSummary.criticalCount} critical`}
            icon={AlertTriangle}
            tone="amber"
            onClick={() => navigate("/faculty/alerts?severity=WARNING")}
          />
          <StatCard
            title="Critical Alerts"
            value={dashboardSummary.criticalCount}
            subtitle={`Students strictly below ${settings.criticalThreshold}%`}
            icon={AlertOctagon}
            tone="red"
            onClick={() => navigate("/faculty/alerts?severity=CRITICAL")}
          />
          <StatCard
            title="Safe Standing"
            value={dashboardSummary.safeCount}
            subtitle={`Meeting ≥ ${settings.minimumAttendancePercentage}% attendance rule`}
            icon={CheckCircle2}
            tone="green"
            onClick={() => navigate("/faculty/alerts?severity=SAFE")}
          />
        </div>
      </section>

      {/* Primary Charts Row: Trend + Distribution */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <AttendanceTrendChart
            records={attendanceRecords}
            safeThreshold={settings.minimumAttendancePercentage}
          />
        </div>
        <div className="lg:col-span-5">
          <AttendanceDistributionChart summary={dashboardSummary} />
        </div>
      </section>

      {/* Secondary Row: Department Comparison + Students Requiring Attention */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DepartmentAttendanceChart
            metrics={departmentMetrics}
            safeThreshold={settings.minimumAttendancePercentage}
          />
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg shadow-black/20 lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Students Requiring Attention
              </h3>
              <p className="text-xs text-slate-400">
                Lowest attendance rates below {settings.minimumAttendancePercentage}%
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/faculty/reports")}
              className="text-xs font-semibold text-[#7AA8FF] hover:text-white"
            >
              Full list →
            </button>
          </div>

          {priorityAttention.length === 0 ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                title="All students compliant"
                description="No students currently fall below the safe threshold."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 flex-1">
              {priorityAttention.map((stu) => (
                <div
                  key={stu.studentId}
                  onClick={() => navigate("/faculty/attendance")}
                  className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-[#1A243C]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {stu.name}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      <span className="font-mono text-slate-300">{stu.usn}</span> ·{" "}
                      {stu.department}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <p className="font-mono text-sm font-bold text-white">
                        {stu.attendancePercentage.toFixed(1)}%
                      </p>
                      <p className="text-[11px] text-rose-400">
                        -{stu.shortfallPercentage.toFixed(1)}% gap
                      </p>
                    </div>
                    <StatusBadge severity={stu.severity} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recent Alert Activity Table */}
      <section className="rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg shadow-black/20">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BellRing className="h-4 w-4 text-[#4F8CFF]" />
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                Recent Alert Activity
              </h2>
              <p className="text-xs text-slate-400">
                Latest rule-triggered notifications and state transitions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate("/faculty/alerts")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#7AA8FF] transition hover:text-white"
          >
            Open Command Center
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentAlerts.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No alert activity"
              description="No shortage warnings are currently recorded in the database."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800 text-sm">
              <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Rule &amp; Severity</th>
                  <th className="px-4 py-3">Alert Message</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {recentAlerts.map((alert) => (
                  <tr
                    key={alert.id}
                    className="transition-colors hover:bg-[#1A243C]/70"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">
                        {alert.studentName}
                      </p>
                      <p className="font-mono text-xs text-slate-400">
                        {alert.studentUsn}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">
                      {alert.department}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-white">
                      {alert.attendancePercentage.toFixed(2)}%
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md border border-slate-700 bg-[#10172A] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-300">
                          {alert.triggeredRuleId}
                        </span>
                        <StatusBadge severity={alert.severity} />
                      </div>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs text-slate-300">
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
        )}
      </section>
    </PageTransition>
  );
}
