import { Calendar, CheckCircle2, Layers, ShieldCheck, Users, XCircle } from "lucide-react";
import { Modal } from "../common/Modal";

interface BulkConfirmationModalProps {
  open: boolean;
  department: string;
  semester: number;
  section: string;
  subject: string;
  attendanceDate: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  unmarkedCount: number;
  isSubmitting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function BulkConfirmationModal({
  open,
  department,
  semester,
  section,
  subject,
  attendanceDate,
  totalStudents,
  presentCount,
  absentCount,
  unmarkedCount,
  isSubmitting,
  onConfirm,
  onCancel,
}: BulkConfirmationModalProps) {
  const attendanceRate =
    totalStudents > 0 ? ((presentCount / totalStudents) * 100).toFixed(2) : "0.00";

  return (
    <Modal
      open={open}
      onClose={isSubmitting ? () => undefined : onCancel}
      title="Confirm Class Attendance Submission"
      subtitle="Review session summary before persisting attendance and triggering alert evaluation"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5">
        {/* Session Details */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-[#10172A] p-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Department
            </p>
            <p className="mt-0.5 text-sm font-semibold text-white">{department}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Semester & Section
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-white">
              <Layers className="h-3.5 w-3.5 text-[#4F8CFF]" />
              Semester {semester} · Section {section}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Subject
            </p>
            <p className="mt-0.5 text-sm font-semibold text-white">{subject}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Attendance Date
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 font-mono text-sm font-semibold text-white">
              <Calendar className="h-3.5 w-3.5 text-[#4F8CFF]" />
              {attendanceDate}
            </p>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-800 bg-[#10172A] p-3.5 text-center">
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Users className="h-3.5 w-3.5 text-[#4F8CFF]" />
              Total
            </div>
            <p className="mt-1 font-mono text-2xl font-bold text-white">
              {totalStudents}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-center">
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Present
            </div>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-300">
              {presentCount}
            </p>
          </div>

          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-center">
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-300">
              <XCircle className="h-3.5 w-3.5" />
              Absent
            </div>
            <p className="mt-1 font-mono text-2xl font-bold text-rose-300">
              {absentCount}
            </p>
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-[#4F8CFF]/25 bg-[#4F8CFF]/10 px-4 py-3 text-xs text-slate-200">
          <div className="flex items-center justify-between font-medium">
            <span>Session Attendance Rate</span>
            <span className="font-mono text-sm font-bold text-[#7AA8FF]">
              {attendanceRate}%
            </span>
          </div>
          {unmarkedCount > 0 && (
            <p className="text-amber-300">
              {unmarkedCount} unmarked student{unmarkedCount === 1 ? "" : "s"} will be
              finalized as <strong>ABSENT</strong> upon confirmation.
            </p>
          )}
          <p className="flex items-center gap-1.5 text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#4F8CFF]" />
            Saves atomically, recalculates student percentages, updates dashboards, and
            runs the alert rule engine.
          </p>
        </div>

        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="rounded-xl border border-slate-700 bg-[#10172A] px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F8CFF] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#4F8CFF]/25 transition hover:bg-[#3B76E8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isSubmitting ? "Submitting Class Attendance..." : "Confirm Submission"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
