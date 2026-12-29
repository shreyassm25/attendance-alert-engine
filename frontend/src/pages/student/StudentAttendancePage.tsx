import { useEffect, useState } from "react";
import { restAttendanceApi } from "../../api/attendanceApi";
import { PageTransition } from "../../components/common/MotionPrimitives";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
} from "../../components/common/StateViews";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useStudentData } from "../../context/StudentDataContext";
import type { StudentSessionHistoryItem } from "../../types";
import { formatIsoTimestamp } from "../../utils/attendance";

export function StudentAttendancePage() {
  const { data, isLoading, error, clearError, refreshStudentData } =
    useStudentData();
  const [sessionHistory, setSessionHistory] = useState<StudentSessionHistoryItem[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    restAttendanceApi
      .listMyStudentSessions(controller.signal)
      .then((rows) => setSessionHistory(rows))
      .catch(() => {
        // Keep page functional even if session history is empty or aborted
      });
    return () => controller.abort();
  }, [data?.totalClasses, data?.classesAttended]);

  if (isLoading || (!data && !error)) {
    return <LoadingState label="Loading your attendance history..." />;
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

  return (
    <PageTransition>
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-800/80 bg-[#151E32] p-5 shadow-lg sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Overall Attendance
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-white">
            {data.attendancePercentage.toFixed(2)}%
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Classes Attended / Total
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#4F8CFF]">
            {data.classesAttended} / {data.totalClasses}
          </p>
        </div>
        <div className="flex items-center sm:justify-end">
          <StatusBadge severity={data.severity} size="md" />
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg">
        <div className="border-b border-slate-800 px-5 py-4">
          <h2 className="font-display text-base font-bold text-white">
            Subject Attendance History
          </h2>
          <p className="text-xs text-slate-400">
            Read-only record of your subject sessions maintained by faculty
          </p>
        </div>

        {data.subjectAttendance.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No attendance records found"
              description="No classes have been recorded for your enrollment yet."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800 text-sm">
              <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Classes Attended</th>
                  <th className="px-4 py-3">Total Classes</th>
                  <th className="px-4 py-3">Attendance %</th>
                  <th className="px-4 py-3">Last Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.subjectAttendance.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#1A243C]/70">
                    <td className="px-4 py-3 font-medium text-white">
                      {rec.subject}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-300">
                      {rec.classesAttended}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-300">
                      {rec.totalClasses}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-white">
                      {rec.attendancePercentage.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {formatIsoTimestamp(rec.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {sessionHistory.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg">
          <div className="border-b border-slate-800 px-5 py-4">
            <h2 className="font-display text-base font-bold text-white">
              Recent Class Session Marks
            </h2>
            <p className="text-xs text-slate-400">
              Date-wise attendance recorded in class sessions
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800 text-sm">
              <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Faculty</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sessionHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-[#1A243C]/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-300">
                      {item.attendanceDate}
                    </td>
                    <td className="px-4 py-3 font-medium text-white">
                      {item.subject}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">
                      {item.department} · Sem {item.semester} · Sec {item.section}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-300">
                      {item.facultyName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          item.status === "PRESENT"
                            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                            : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {item.status}
                      </span>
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
