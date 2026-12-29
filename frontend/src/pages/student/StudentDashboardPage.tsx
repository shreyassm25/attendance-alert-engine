import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  CircularProgressRing,
  PageTransition,
} from "../../components/common/MotionPrimitives";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
} from "../../components/common/StateViews";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useStudentData } from "../../context/StudentDataContext";
import { formatIsoTimestamp } from "../../utils/attendance";

export function StudentDashboardPage() {
  const { data, isLoading, error, clearError, refreshStudentData } =
    useStudentData();

  if (isLoading || (!data && !error)) {
    return <LoadingState label="Loading your personal attendance intelligence..." />;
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

  const activeAlerts = data.alerts.filter((a) => a.status === "ACTIVE");

  return (
    <PageTransition>
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void refreshStudentData()}
          onDismiss={clearError}
        />
      )}

      {/* Personalized Hero with Circular Attendance Ring */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#151E32] via-[#151E32] to-[#1A243C] p-6 shadow-2xl shadow-black/30">
        <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#4F8CFF]/15 blur-3xl" />

        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="flex flex-col items-center justify-center lg:col-span-4">
            <CircularProgressRing
              percentage={data.attendancePercentage}
              severity={data.severity}
              size={184}
              strokeWidth={14}
              label="Attendance"
            />
          </div>

          <div className="space-y-5 lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4F8CFF]/30 bg-[#4F8CFF]/15 px-3 py-0.5 text-[11px] font-semibold text-[#7AA8FF]">
                  <GraduationCap className="h-3.5 w-3.5" />
                  Personal Academic Overview
                </span>
                <h2 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-white">
                  Welcome back, {data.name}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  <span className="font-mono font-semibold text-slate-200">
                    {data.usn}
                  </span>{" "}
                  · {data.department} · Semester {data.semester}
                </p>
              </div>
              <StatusBadge severity={data.severity} size="md" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-[#10172A]/90 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  <BookOpen className="h-3.5 w-3.5 text-[#4F8CFF]" />
                  Attended / Total
                </p>
                <p className="mt-1.5 font-display text-xl font-bold text-white">
                  {data.classesAttended} / {data.totalClasses}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#10172A]/90 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  Active Warnings
                </p>
                <p className="mt-1.5 font-display text-xl font-bold text-white">
                  {activeAlerts.length}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#10172A]/90 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  <TrendingUp className="h-3.5 w-3.5 text-[#8B5CF6]" />
                  Safe Target ({data.improvement.safeThreshold}%)
                </p>
                <p className="mt-1.5 font-display text-xl font-bold text-white">
                  {data.improvement.isMeetingSafeThreshold
                    ? "On Track"
                    : `+${data.improvement.classesNeededForSafe} classes`}
                </p>
              </div>
            </div>

            {/* Improvement Guidance */}
            <div
              className={`rounded-xl border p-4 ${
                data.improvement.isMeetingSafeThreshold
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : data.severity === "CRITICAL"
                  ? "border-rose-500/30 bg-rose-500/10"
                  : "border-amber-500/30 bg-amber-500/10"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {data.improvement.isMeetingSafeThreshold ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-[#4F8CFF]" />
                )}
                <div>
                  <p className="text-xs font-semibold text-white">
                    Attendance Improvement Suggestion
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
                    {data.improvement.guidanceMessage}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Subject-wise Attendance + Active Warnings Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Subject-wise Attendance Cards */}
        <section className="rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg shadow-black/20 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Subject-wise Attendance
              </h3>
              <p className="text-xs text-slate-400">
                Breakdown across your enrolled courses
              </p>
            </div>
            <Link
              to="/student/attendance"
              className="text-xs font-semibold text-[#7AA8FF] hover:text-white"
            >
              Full history →
            </Link>
          </div>

          {data.subjectAttendance.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No attendance records yet"
                description="Your subject attendance records will appear here once faculty logs sessions."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {data.subjectAttendance.map((rec) => {
                const barColor =
                  rec.attendancePercentage >= data.improvement.safeThreshold
                    ? "bg-emerald-500"
                    : rec.attendancePercentage < data.improvement.criticalThreshold
                    ? "bg-rose-500"
                    : "bg-amber-500";
                return (
                  <div key={rec.id} className="px-5 py-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {rec.subject}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {rec.classesAttended} attended out of {rec.totalClasses} classes
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-white">
                        {rec.attendancePercentage.toFixed(2)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${barColor} transition-all duration-500`}
                        style={{
                          width: `${Math.min(100, Math.max(0, rec.attendancePercentage))}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Warnings & Recent Alerts */}
        <section className="rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg shadow-black/20 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Active Warnings &amp; Alerts
              </h3>
              <p className="text-xs text-slate-400">
                Rule notifications for {data.usn}
              </p>
            </div>
            <Link
              to="/student/alerts"
              className="text-xs font-semibold text-[#7AA8FF] hover:text-white"
            >
              View all →
            </Link>
          </div>

          {data.alerts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No shortage alerts"
                description="You currently have no active warning or critical attendance alerts."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {data.alerts.slice(0, 5).map((alert) => (
                <div key={alert.id} className="px-5 py-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge severity={alert.severity} />
                      <span className="rounded border border-slate-700 bg-[#10172A] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                        {alert.triggeredRuleId}
                      </span>
                      <span className="rounded border border-slate-700 bg-[#10172A] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                        {alert.status}
                      </span>
                    </div>
                    <span className="text-slate-500">
                      {formatIsoTimestamp(alert.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2 leading-relaxed text-slate-300">
                    {alert.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </PageTransition>
  );
}
