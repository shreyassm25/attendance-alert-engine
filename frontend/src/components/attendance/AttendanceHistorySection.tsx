import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Eye,
  Filter,
  History,
  Pencil,
  RotateCcw,
} from "lucide-react";
import { restAttendanceApi } from "../../api/attendanceApi";
import type {
  ApiActionResult,
  AttendanceOptions,
  AttendanceSessionSummary,
  BulkAttendanceRecordInput,
  BulkAttendanceResult,
} from "../../types";
import { EmptyState } from "../common/StateViews";
import { SessionDetailModal } from "./SessionDetailModal";

interface AttendanceHistorySectionProps {
  sessions: AttendanceSessionSummary[];
  options: AttendanceOptions;
  initialOpenSessionId?: number | null;
  onClearInitialOpenSession?: () => void;
  onSaveSession: (
    sessionId: number,
    records: BulkAttendanceRecordInput[]
  ) => Promise<ApiActionResult<BulkAttendanceResult>>;
  onSessionUpdated: (result: BulkAttendanceResult) => void;
}

export function AttendanceHistorySection({
  sessions,
  options,
  initialOpenSessionId = null,
  onClearInitialOpenSession,
  onSaveSession,
  onSessionUpdated,
}: AttendanceHistorySectionProps) {
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [semesterFilter, setSemesterFilter] = useState("ALL");
  const [sectionFilter, setSectionFilter] = useState("ALL");
  const [subjectFilter, setSubjectFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [filteredSessions, setFilteredSessions] = useState<
    AttendanceSessionSummary[] | null
  >(null);
  const [isFiltering, setIsFiltering] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(
    initialOpenSessionId
  );

  useEffect(() => {
    if (initialOpenSessionId !== null) {
      setActiveSessionId(initialOpenSessionId);
      onClearInitialOpenSession?.();
    }
  }, [initialOpenSessionId, onClearInitialOpenSession]);

  const hasFilters =
    departmentFilter !== "ALL" ||
    semesterFilter !== "ALL" ||
    sectionFilter !== "ALL" ||
    subjectFilter !== "ALL" ||
    dateFilter.trim() !== "";

  useEffect(() => {
    if (!hasFilters) {
      setFilteredSessions(null);
      setIsFiltering(false);
      return;
    }

    const controller = new AbortController();
    setIsFiltering(true);
    restAttendanceApi
      .listAttendanceSessions(
        {
          department: departmentFilter !== "ALL" ? departmentFilter : undefined,
          semester:
            semesterFilter !== "ALL" ? Number(semesterFilter) : undefined,
          section: sectionFilter !== "ALL" ? sectionFilter : undefined,
          subject: subjectFilter !== "ALL" ? subjectFilter : undefined,
          attendanceDate: dateFilter || undefined,
        },
        controller.signal
      )
      .then((res) => {
        setFilteredSessions(res);
      })
      .catch(() => {
        // Ignore aborted or transient filter fetches; base sessions remain intact
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsFiltering(false);
        }
      });

    return () => controller.abort();
  }, [
    dateFilter,
    departmentFilter,
    hasFilters,
    sectionFilter,
    semesterFilter,
    sessions,
    subjectFilter,
  ]);

  const displayedSessions = useMemo(
    () => (hasFilters ? filteredSessions ?? [] : sessions),
    [filteredSessions, hasFilters, sessions]
  );

  const availableSubjects = useMemo(() => {
    if (
      departmentFilter !== "ALL" &&
      options.subjectsByDepartment[departmentFilter]?.length
    ) {
      return options.subjectsByDepartment[departmentFilter];
    }
    const merged = new Set<string>(options.subjects);
    for (const s of sessions) {
      merged.add(s.subject);
    }
    return Array.from(merged).sort();
  }, [departmentFilter, options.subjects, options.subjectsByDepartment, sessions]);

  const clearFilters = () => {
    setDepartmentFilter("ALL");
    setSemesterFilter("ALL");
    setSectionFilter("ALL");
    setSubjectFilter("ALL");
    setDateFilter("");
  };

  return (
    <section className="space-y-5">
      {/* Filter Toolbar */}
      <div className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4F8CFF]/30 bg-[#4F8CFF]/15 text-[#4F8CFF]">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Class Attendance History
              </h2>
              <p className="text-xs text-slate-400">
                Inspect submitted class sessions, review student marks, or edit
                past sessions safely
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isFiltering && (
              <span className="text-xs font-medium text-[#4F8CFF]">
                Filtering...
              </span>
            )}
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#10172A] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filters
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Filter className="h-3 w-3" />
              Department
            </label>
            <select
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setSubjectFilter("ALL");
              }}
              aria-label="Filter history by department"
              className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              {options.departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Semester
            </label>
            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              aria-label="Filter history by semester"
              className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
            >
              <option value="ALL">All Semesters</option>
              {options.semesters.map((sem) => (
                <option key={sem} value={sem}>
                  Semester {sem}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Section
            </label>
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              aria-label="Filter history by section"
              className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
            >
              <option value="ALL">All Sections</option>
              {options.sections.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Subject
            </label>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              aria-label="Filter history by subject"
              className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
            >
              <option value="ALL">All Subjects</option>
              {availableSubjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Calendar className="h-3 w-3" />
              Date
            </label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter history by date"
              className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Sessions Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 text-xs text-slate-400">
          <span>
            Showing{" "}
            <strong className="text-white">{displayedSessions.length}</strong>{" "}
            attendance session{displayedSessions.length === 1 ? "" : "s"}
          </span>
        </div>

        {displayedSessions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={History}
              title={
                hasFilters
                  ? "No matching attendance sessions"
                  : "No class sessions recorded yet"
              }
              description={
                hasFilters
                  ? "Adjust or reset your department, semester, section, subject, or date filters."
                  : "Submit a class attendance session from the Bulk Attendance tab to build your session history."
              }
              actionLabel={hasFilters ? "Reset Filters" : undefined}
              onAction={hasFilters ? clearFilters : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800 text-sm">
              <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Faculty</th>
                  <th className="px-4 py-3">Present / Total</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {displayedSessions.map((sess) => (
                  <tr
                    key={sess.id}
                    className="transition-colors hover:bg-[#1A243C]/70"
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-[#7AA8FF]">
                      {sess.attendanceDate}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-white">{sess.department}</p>
                      <p className="text-xs text-slate-400">
                        Semester {sess.semester} · Section {sess.section}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-200">
                      {sess.subject}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-300">
                      {sess.facultyName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs">
                      <span className="font-semibold text-emerald-300">
                        {sess.presentCount}
                      </span>
                      <span className="text-slate-500"> / </span>
                      <span className="text-slate-200">{sess.totalStudents}</span>
                      <span className="ml-2 text-rose-300/90">
                        ({sess.absentCount} absent)
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold ${
                          sess.attendanceRate >= 75
                            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                            : sess.attendanceRate >= 65
                            ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                            : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {sess.attendanceRate.toFixed(2)}%
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setActiveSessionId(sess.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#10172A] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-[#4F8CFF]/60 hover:bg-[#4F8CFF]/15 hover:text-white"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#4F8CFF]" />
                        Open /
                        <Pencil className="h-3 w-3 text-[#4F8CFF]" />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SessionDetailModal
        sessionId={activeSessionId}
        onClose={() => setActiveSessionId(null)}
        onSaveSession={onSaveSession}
        onSavedSuccess={onSessionUpdated}
      />
    </section>
  );
}
