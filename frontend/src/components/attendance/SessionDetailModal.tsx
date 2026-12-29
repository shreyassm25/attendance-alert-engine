import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Pencil,
  Save,
  Search,
  Users,
  XCircle,
} from "lucide-react";
import { restAttendanceApi } from "../../api/attendanceApi";
import type {
  ApiActionResult,
  AttendanceMarkStatus,
  AttendanceSessionDetail,
  BulkAttendanceRecordInput,
  BulkAttendanceResult,
} from "../../types";
import { formatIsoTimestamp } from "../../utils/attendance";
import { Modal } from "../common/Modal";
import { ErrorBanner, LoadingState } from "../common/StateViews";
import { StatusBadge } from "../common/StatusBadge";

interface SessionDetailModalProps {
  sessionId: number | null;
  onClose: () => void;
  onSaveSession: (
    sessionId: number,
    records: BulkAttendanceRecordInput[]
  ) => Promise<ApiActionResult<BulkAttendanceResult>>;
  onSavedSuccess: (result: BulkAttendanceResult) => void;
}

export function SessionDetailModal({
  sessionId,
  onClose,
  onSaveSession,
  onSavedSuccess,
}: SessionDetailModalProps) {
  const [detail, setDetail] = useState<AttendanceSessionDetail | null>(null);
  const [statusMap, setStatusMap] = useState<Record<number, AttendanceMarkStatus>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionId === null) {
      setDetail(null);
      setStatusMap({});
      setIsEditing(false);
      setSearchQuery("");
      setError(null);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    setIsEditing(false);
    setSearchQuery("");

    restAttendanceApi
      .getAttendanceSessionDetail(sessionId, controller.signal)
      .then((res) => {
        setDetail(res);
        const initial: Record<number, AttendanceMarkStatus> = {};
        for (const rec of res.records) {
          initial[rec.studentId] = rec.status;
        }
        setStatusMap(initial);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(
          err instanceof Error ? err.message : "Failed to load session details."
        );
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [sessionId]);

  const filteredRecords = useMemo(() => {
    if (!detail) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return detail.records;
    return detail.records.filter(
      (rec) =>
        rec.studentName.toLowerCase().includes(q) ||
        rec.studentUsn.toLowerCase().includes(q)
    );
  }, [detail, searchQuery]);

  const stats = useMemo(() => {
    if (!detail) {
      return { total: 0, present: 0, absent: 0, rate: 0, changedCount: 0 };
    }
    const total = detail.records.length;
    let present = 0;
    let changedCount = 0;
    for (const rec of detail.records) {
      const current = statusMap[rec.studentId] ?? rec.status;
      if (current === "PRESENT") present += 1;
      if (current !== rec.status) changedCount += 1;
    }
    const absent = total - present;
    const rate = total > 0 ? Number(((present / total) * 100).toFixed(2)) : 0;
    return { total, present, absent, rate, changedCount };
  }, [detail, statusMap]);

  const toggleStudent = (studentId: number) => {
    if (!isEditing) return;
    setStatusMap((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === "PRESENT" ? "ABSENT" : "PRESENT",
    }));
  };

  const setAllStatus = (nextStatus: AttendanceMarkStatus) => {
    if (!detail || !isEditing) return;
    const next: Record<number, AttendanceMarkStatus> = {};
    for (const rec of detail.records) {
      next[rec.studentId] = nextStatus;
    }
    setStatusMap(next);
  };

  const handleSave = async () => {
    if (!detail) return;
    setError(null);
    setIsSaving(true);
    const records: BulkAttendanceRecordInput[] = detail.records.map((rec) => ({
      studentId: rec.studentId,
      status: statusMap[rec.studentId] ?? rec.status,
    }));
    const result = await onSaveSession(detail.session.id, records);
    setIsSaving(false);

    if (!result.ok || !result.data) {
      setError(result.error ?? "Failed to update attendance session.");
      return;
    }

    setDetail({
      session: result.data.session,
      records: result.data.records,
    });
    const refreshed: Record<number, AttendanceMarkStatus> = {};
    for (const rec of result.data.records) {
      refreshed[rec.studentId] = rec.status;
    }
    setStatusMap(refreshed);
    setIsEditing(false);
    onSavedSuccess(result.data);
  };

  return (
    <Modal
      open={sessionId !== null}
      onClose={isSaving ? () => undefined : onClose}
      title={
        detail
          ? `${detail.session.subject} · ${detail.session.attendanceDate}`
          : "Attendance Session Details"
      }
      subtitle={
        detail
          ? `${detail.session.department} · Semester ${detail.session.semester} · Section ${detail.session.section} · Marked by ${detail.session.facultyName}`
          : "Loading class session roster..."
      }
      maxWidthClass="max-w-4xl"
    >
      {isLoading ? (
        <LoadingState label="Loading session attendance..." />
      ) : error && !detail ? (
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
      ) : detail ? (
        <div className="space-y-4">
          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

          {/* Live Session Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#10172A] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Total Students
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-white">
                {stats.total}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Present
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-300">
                {stats.present}
              </p>
            </div>
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                Absent
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-rose-300">
                {stats.absent}
              </p>
            </div>
            <div className="rounded-xl border border-[#4F8CFF]/25 bg-[#4F8CFF]/10 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7AA8FF]">
                Session Rate
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-[#7AA8FF]">
                {stats.rate.toFixed(2)}%
              </p>
            </div>
          </div>

          {/* Search & Edit Controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student name or USN..."
                className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isEditing ? (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#4F8CFF] px-4 py-2 text-xs font-semibold text-white shadow-md shadow-[#4F8CFF]/20 transition hover:bg-[#3B76E8]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Attendance
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setAllStatus("PRESENT")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    All Present
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllStatus("ABSENT")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    All Absent
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const reset: Record<number, AttendanceMarkStatus> = {};
                      for (const rec of detail.records) {
                        reset[rec.studentId] = rec.status;
                      }
                      setStatusMap(reset);
                      setIsEditing(false);
                    }}
                    disabled={isSaving}
                    className="rounded-xl border border-slate-700 bg-[#10172A] px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
                  >
                    Cancel Edit
                  </button>
                </>
              )}
            </div>
          </div>

          {isEditing && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              Editing mode active: updates original session records and student
              attended counts without incrementing total conducted classes.
            </div>
          )}

          {/* Student List */}
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#10172A]">
            <div className="max-h-[42vh] overflow-y-auto">
              <table className="min-w-full divide-y divide-slate-800 text-sm">
                <thead className="sticky top-0 z-10 bg-[#0B1020] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3 w-14">Present</th>
                    <th className="px-4 py-3">Student Name</th>
                    <th className="px-4 py-3">USN</th>
                    <th className="px-4 py-3">Overall %</th>
                    <th className="px-4 py-3 text-right">Session Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredRecords.map((rec) => {
                    const currentStatus = statusMap[rec.studentId] ?? rec.status;
                    const isPresent = currentStatus === "PRESENT";
                    return (
                      <tr
                        key={rec.id}
                        onClick={() => toggleStudent(rec.studentId)}
                        className={`transition-colors ${
                          isEditing ? "cursor-pointer hover:bg-[#1A243C]" : ""
                        }`}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={!isEditing}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleStudent(rec.studentId);
                            }}
                            aria-label={`Mark ${rec.studentName} ${isPresent ? "absent" : "present"}`}
                            className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
                              isPresent
                                ? "border-emerald-400 bg-emerald-500 text-white shadow-sm shadow-emerald-500/30"
                                : "border-slate-600 bg-[#151E32] text-transparent"
                            } ${!isEditing ? "opacity-75 cursor-default" : ""}`}
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </button>
                        </td>
                        <td className="px-4 py-3 font-medium text-white">
                          {rec.studentName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-[#7AA8FF]">
                          {rec.studentUsn}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-200">
                              {rec.attendancePercentage.toFixed(2)}%
                            </span>
                            <StatusBadge severity={rec.severity} />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              isPresent
                                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {isPresent ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <XCircle className="h-3 w-3" />
                            )}
                            {currentStatus}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredRecords.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-xs text-slate-400"
                      >
                        <Users className="mx-auto mb-2 h-5 w-5 text-slate-500" />
                        No students match your search in this session.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-800 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-400">
              Last updated: {formatIsoTimestamp(detail.session.updatedAt)}
              {isEditing && stats.changedCount > 0 && (
                <span className="ml-2 font-semibold text-amber-300">
                  · {stats.changedCount} pending change
                  {stats.changedCount === 1 ? "" : "s"}
                </span>
              )}
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="rounded-xl border border-slate-700 bg-[#10172A] px-4 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
              >
                Close
              </button>
              {isEditing && (
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={isSaving || stats.changedCount === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#4F8CFF] px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-[#4F8CFF]/20 transition hover:bg-[#3B76E8] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {isSaving ? "Saving Changes..." : "Save Session Changes"}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
