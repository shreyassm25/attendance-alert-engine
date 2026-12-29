import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { restAttendanceApi } from "../../api/attendanceApi";
import { ApiClientError } from "../../api/client";
import { PageTransition } from "../../components/common/MotionPrimitives";
import { ErrorBanner, LoadingState } from "../../components/common/StateViews";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useStudentData } from "../../context/StudentDataContext";
import { useToast } from "../../context/ToastContext";

export function StudentReportsPage() {
  const { data, isLoading, error, clearError, refreshStudentData } =
    useStudentData();
  const { showToast } = useToast();
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  if (isLoading || (!data && !error)) {
    return <LoadingState label="Preparing your personal report..." />;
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

  const handleDownload = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      const filename = await restAttendanceApi.exportMyStudentReportCsv();
      showToast({
        tone: "success",
        title: "Personal Report Exported",
        description: `Downloaded ${filename}.`,
      });
    } catch (err) {
      setExportError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to export personal attendance CSV."
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <PageTransition>
      {exportError && (
        <ErrorBanner
          message={exportError}
          onDismiss={() => setExportError(null)}
        />
      )}

      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800/80 bg-[#151E32] p-5 shadow-lg">
        <div>
          <h2 className="font-display text-base font-bold text-white">
            Personal Attendance Summary Report
          </h2>
          <p className="text-xs text-slate-400">
            {data.name} ({data.usn}) · {data.department} · Semester {data.semester}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#10172A] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
          >
            <Printer className="h-4 w-4 text-slate-400" />
            Print Report
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={isExporting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#4F8CFF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#3B76E8] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {isExporting ? "Exporting..." : "Export My CSV"}
          </button>
        </div>
      </div>

      <section className="print-card rounded-2xl border border-slate-800/80 bg-[#151E32] p-6 shadow-lg space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4">
            <p className="text-xs text-slate-400">Classes Attended</p>
            <p className="mt-1 font-display text-xl font-bold text-white">
              {data.classesAttended}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4">
            <p className="text-xs text-slate-400">Total Classes</p>
            <p className="mt-1 font-display text-xl font-bold text-white">
              {data.totalClasses}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4">
            <p className="text-xs text-slate-400">Overall Percentage</p>
            <p className="mt-1 font-display text-xl font-bold text-[#4F8CFF]">
              {data.attendancePercentage.toFixed(2)}%
            </p>
          </div>
          <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#10172A] p-4">
            <p className="text-xs text-slate-400">Current Standing</p>
            <div className="mt-1">
              <StatusBadge severity={data.severity} size="md" />
            </div>
          </div>
        </div>

        <p className="rounded-xl border border-slate-800 bg-[#10172A] p-4 text-xs text-slate-300">
          <strong className="text-white">Guidance:</strong>{" "}
          {data.improvement.guidanceMessage}
        </p>
      </section>
    </PageTransition>
  );
}
