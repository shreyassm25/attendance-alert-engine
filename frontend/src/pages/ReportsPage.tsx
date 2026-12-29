import { useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { restAttendanceApi, type CsvReportType } from "../api/attendanceApi";
import { ApiClientError } from "../api/client";
import { DepartmentAttendanceChart } from "../components/charts/DepartmentAttendanceChart";
import { PageTransition } from "../components/common/MotionPrimitives";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/StateViews";
import { StatusBadge } from "../components/common/StatusBadge";
import { useAppData } from "../context/AppDataContext";
import { useToast } from "../context/ToastContext";

type ReportTab =
  | "OVERALL"
  | "STUDENT"
  | "SUBJECT"
  | "DEPARTMENT"
  | "LOW_ATTENDANCE";

const REPORT_TABS: {
  id: ReportTab;
  exportType: CsvReportType;
  label: string;
  description: string;
}[] = [
  {
    id: "OVERALL",
    exportType: "overall",
    label: "Overall Summary",
    description: "Institutional KPI overview and rule compliance policy",
  },
  {
    id: "STUDENT",
    exportType: "student",
    label: "Student-wise Report",
    description: "Individual student attendance counts, percentages, and statuses",
  },
  {
    id: "SUBJECT",
    exportType: "student",
    label: "Subject-wise Report",
    description: "Course-by-course mean attendance across recorded sessions",
  },
  {
    id: "DEPARTMENT",
    exportType: "department",
    label: "Department-wise Report",
    description: "Aggregated department averages and risk counts",
  },
  {
    id: "LOW_ATTENDANCE",
    exportType: "low_attendance",
    label: "Low-Attendance Report",
    description: "Students falling below the minimum safe attendance threshold",
  },
];

export function ReportsPage() {
  const {
    studentReports,
    lowAttendanceReports,
    attendanceRecords,
    dashboardSummary,
    departmentMetrics,
    settings,
    isLoading,
    error,
    clearError,
    refreshAll,
  } = useAppData();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<ReportTab>("OVERALL");
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const subjectSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        subject: string;
        entries: number;
        totalClasses: number;
        classesAttended: number;
      }
    >();
    for (const rec of attendanceRecords) {
      const existing = map.get(rec.subject) ?? {
        subject: rec.subject,
        entries: 0,
        totalClasses: 0,
        classesAttended: 0,
      };
      existing.entries += 1;
      existing.totalClasses += rec.totalClasses;
      existing.classesAttended += rec.classesAttended;
      map.set(rec.subject, existing);
    }
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        averagePercentage:
          item.totalClasses > 0
            ? Number(((item.classesAttended / item.totalClasses) * 100).toFixed(2))
            : 0,
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject));
  }, [attendanceRecords]);

  const currentTabMeta = REPORT_TABS.find((t) => t.id === activeTab)!;

  const handleExportCsv = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      const filename = await restAttendanceApi.exportReportCsv(
        currentTabMeta.exportType
      );
      showToast({
        tone: "success",
        title: "CSV Report Exported",
        description: `Downloaded ${filename}.`,
      });
    } catch (err) {
      setExportError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to export CSV report from backend."
      );
    } finally {
      setIsExporting(false);
    }
  };

  if (isLoading) {
    return <LoadingState label="Compiling attendance reports..." />;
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

      {exportError && (
        <ErrorBanner
          message={exportError}
          onDismiss={() => setExportError(null)}
        />
      )}

      {/* Switcher + Print + CSV Export */}
      <div className="no-print flex flex-col gap-4 rounded-2xl border border-slate-800/80 bg-[#151E32] p-4 shadow-lg lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {REPORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setExportError(null);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-[#4F8CFF] text-white shadow-sm"
                  : "border border-slate-800 bg-[#10172A] text-slate-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#10172A] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <Printer className="h-4 w-4 text-slate-400" />
            Print
          </button>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#4F8CFF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#3B76E8] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {isExporting ? "Exporting..." : "Export CSV"}
          </button>
        </div>
      </div>

      {/* Report Content Card */}
      <section className="print-card overflow-hidden rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg">
        <div className="border-b border-slate-800 px-5 py-4">
          <h2 className="font-display text-base font-bold text-white">
            {currentTabMeta.label}
          </h2>
          <p className="text-xs text-slate-400">{currentTabMeta.description}</p>
        </div>

        {activeTab === "OVERALL" && (
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4">
                <p className="text-xs text-slate-400">Total Monitored Students</p>
                <p className="mt-1.5 font-display text-2xl font-bold text-white">
                  {dashboardSummary.totalStudents}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4">
                <p className="text-xs text-slate-400">Institutional Average</p>
                <p className="mt-1.5 font-display text-2xl font-bold text-[#4F8CFF]">
                  {dashboardSummary.averageAttendance.toFixed(2)}%
                </p>
              </div>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <p className="text-xs text-emerald-300">Rule-Compliant (SAFE)</p>
                <p className="mt-1.5 font-display text-2xl font-bold text-emerald-400">
                  {dashboardSummary.safeCount}
                </p>
              </div>
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
                <p className="text-xs text-rose-300">
                  At-Risk (Warning + Critical)
                </p>
                <p className="mt-1.5 font-display text-2xl font-bold text-rose-400">
                  {dashboardSummary.warningCount + dashboardSummary.criticalCount}
                </p>
              </div>
            </div>

            <DepartmentAttendanceChart
              metrics={departmentMetrics}
              safeThreshold={settings.minimumAttendancePercentage}
            />

            <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4 text-xs leading-relaxed text-slate-300">
              <p className="font-semibold text-white">
                Active Rule Evaluation Policy
              </p>
              <p className="mt-1">
                Students with attendance{" "}
                <strong>≥ {settings.minimumAttendancePercentage}%</strong> are
                classified as <strong className="text-emerald-400">SAFE</strong>,{" "}
                <strong>
                  {settings.criticalThreshold}% –{" "}
                  {(settings.minimumAttendancePercentage - 0.01).toFixed(2)}%
                </strong>{" "}
                trigger a <strong className="text-amber-400">WARNING</strong>, and
                attendance <strong>&lt; {settings.criticalThreshold}%</strong>{" "}
                triggers a <strong className="text-rose-400">CRITICAL</strong>{" "}
                shortage warning.
              </p>
            </div>
          </div>
        )}

        {(activeTab === "STUDENT" || activeTab === "LOW_ATTENDANCE") &&
          (() => {
            const rows =
              activeTab === "LOW_ATTENDANCE"
                ? lowAttendanceReports
                : studentReports;

            if (rows.length === 0) {
              return (
                <div className="p-6">
                  <EmptyState
                    title="No students in this report"
                    description={
                      activeTab === "LOW_ATTENDANCE"
                        ? "No students with recorded attendance are below the minimum threshold."
                        : "Add students in Student Management to generate this report."
                    }
                  />
                </div>
              );
            }

            return (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-800 text-sm">
                  <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">USN</th>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Sem</th>
                      <th className="px-4 py-3">Classes</th>
                      <th className="px-4 py-3">Attendance %</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {rows.map((student) => (
                      <tr
                        key={student.studentId}
                        className="hover:bg-[#1A243C]/70"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-[#7AA8FF]">
                          {student.usn}
                        </td>
                        <td className="px-4 py-3 font-medium text-white">
                          {student.name}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-300">
                          {student.department}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-300">
                          Sem {student.semester}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-300">
                          {student.classesAttended} / {student.totalClasses}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-white">
                          {student.attendancePercentage.toFixed(2)}%
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <StatusBadge severity={student.severity} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}

        {activeTab === "SUBJECT" &&
          (subjectSummaries.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No subject attendance data"
                description="Record subject attendance entries to compile course-wise analytics."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800 text-sm">
                <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Subject</th>
                    <th className="px-5 py-3">Enrolled Records</th>
                    <th className="px-5 py-3">Attended / Total</th>
                    <th className="px-5 py-3">Mean Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {subjectSummaries.map((sub) => (
                    <tr key={sub.subject} className="hover:bg-[#1A243C]/70">
                      <td className="px-5 py-3.5 font-medium text-white">
                        {sub.subject}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-300">
                        {sub.entries}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-300">
                        {sub.classesAttended} / {sub.totalClasses}
                      </td>
                      <td className="px-5 py-3.5 font-mono font-bold text-[#4F8CFF]">
                        {sub.averagePercentage.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {activeTab === "DEPARTMENT" &&
          (departmentMetrics.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No department metrics available"
                description="Enroll students and record attendance to view department analytics."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800 text-sm">
                <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Department</th>
                    <th className="px-5 py-3">Total Students</th>
                    <th className="px-5 py-3">Average Attendance</th>
                    <th className="px-5 py-3">Safe</th>
                    <th className="px-5 py-3">Warning</th>
                    <th className="px-5 py-3">Critical</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {departmentMetrics.map((dept) => (
                    <tr key={dept.department} className="hover:bg-[#1A243C]/70">
                      <td className="whitespace-nowrap px-5 py-3.5 font-medium text-white">
                        {dept.department}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-slate-300">
                        {dept.studentCount}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono font-bold text-[#4F8CFF]">
                        {dept.averageAttendance.toFixed(2)}%
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono font-semibold text-emerald-400">
                        {dept.safeCount}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono font-semibold text-amber-400">
                        {dept.warningCount}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono font-semibold text-rose-400">
                        {dept.criticalCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </section>
    </PageTransition>
  );
}
