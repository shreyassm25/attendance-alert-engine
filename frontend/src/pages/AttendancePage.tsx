import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Eraser,
  History,
  Layers,
  Percent,
  Search,
  Send,
  Users,
  XCircle,
} from "lucide-react";
import { AttendanceHistorySection } from "../components/attendance/AttendanceHistorySection";
import { BulkConfirmationModal } from "../components/attendance/BulkConfirmationModal";
import { PageTransition } from "../components/common/MotionPrimitives";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
} from "../components/common/StateViews";
import { StatusBadge } from "../components/common/StatusBadge";
import { useAppData } from "../context/AppDataContext";
import { useToast } from "../context/ToastContext";
import type {
  AttendanceSelectionState,
  BulkAttendanceRecordInput,
  BulkAttendanceResult,
  Student,
} from "../types";

type PageTab = "MARK" | "HISTORY";
type StatusFilter = "ALL" | "PRESENT" | "ABSENT" | "UNMARKED";

interface LoadedClassContext {
  department: string;
  semester: number;
  section: string;
  subject: string;
  attendanceDate: string;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function AttendancePage() {
  const {
    attendanceOptions,
    attendanceSessions,
    isLoading,
    error,
    clearError,
    refreshAll,
    fetchFilteredStudents,
    submitBulkAttendance,
    updateAttendanceSession,
  } = useAppData();
  const { showToast } = useToast();

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const [activeTab, setActiveTab] = useState<PageTab>("MARK");
  const [historyOpenSessionId, setHistoryOpenSessionId] = useState<number | null>(
    null
  );

  // Step 1: Class Selection Form State (populated strictly from DB options)
  const [department, setDepartment] = useState<string>("");
  const [semester, setSemester] = useState<number | "">("");
  const [section, setSection] = useState<string>("");
  const [subject, setSubject] = useState<string>("");
  const [attendanceDate, setAttendanceDate] = useState<string>(todayIso);

  // Step 2 & 3: Loaded Class Roster & Marking State
  const [loadedContext, setLoadedContext] = useState<LoadedClassContext | null>(
    null
  );
  const [loadedStudents, setLoadedStudents] = useState<Student[]>([]);
  const [selectionMap, setSelectionMap] = useState<
    Record<number, AttendanceSelectionState>
  >({});
  const [isLoadingRoster, setIsLoadingRoster] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  // Step 4: Confirmation & Submission State
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bannerFeedback, setBannerFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const availableDepartments = attendanceOptions.departments;

  const availableSemesters = useMemo(() => {
    if (
      department &&
      attendanceOptions.semestersByDepartment[department]?.length
    ) {
      return attendanceOptions.semestersByDepartment[department];
    }
    return attendanceOptions.semesters;
  }, [
    attendanceOptions.semesters,
    attendanceOptions.semestersByDepartment,
    department,
  ]);

  const availableSections = useMemo(() => {
    const classKey =
      department && semester !== "" ? `${department}|${semester}` : "";
    if (classKey && attendanceOptions.sectionsByClass[classKey]?.length) {
      return attendanceOptions.sectionsByClass[classKey];
    }
    return attendanceOptions.sections;
  }, [attendanceOptions.sections, attendanceOptions.sectionsByClass, department, semester]);

  const availableSubjects = useMemo(() => {
    if (
      department &&
      attendanceOptions.subjectsByDepartment[department]?.length
    ) {
      return attendanceOptions.subjectsByDepartment[department];
    }
    return attendanceOptions.subjects;
  }, [
    attendanceOptions.subjects,
    attendanceOptions.subjectsByDepartment,
    department,
  ]);

  // Initialize & synchronize dropdown defaults strictly from DB options
  useEffect(() => {
    if (availableDepartments.length === 0) return;
    if (!department || !availableDepartments.includes(department)) {
      setDepartment(availableDepartments[0]);
    }
  }, [availableDepartments, department]);

  useEffect(() => {
    if (availableSemesters.length === 0) {
      setSemester("");
      return;
    }
    if (semester === "" || !availableSemesters.includes(Number(semester))) {
      setSemester(availableSemesters[0]);
    }
  }, [availableSemesters, semester]);

  useEffect(() => {
    if (availableSections.length === 0) {
      setSection("");
      return;
    }
    if (!section || !availableSections.includes(section)) {
      setSection(availableSections[0]);
    }
  }, [availableSections, section]);

  useEffect(() => {
    if (availableSubjects.length === 0) {
      setSubject("");
      return;
    }
    if (!subject || !availableSubjects.includes(subject)) {
      setSubject(availableSubjects[0]);
    }
  }, [availableSubjects, subject]);

  const isSelectionDirty = useMemo(() => {
    if (!loadedContext) return false;
    return (
      loadedContext.department !== department ||
      loadedContext.semester !== Number(semester) ||
      loadedContext.section !== section ||
      loadedContext.subject !== subject ||
      loadedContext.attendanceDate !== attendanceDate
    );
  }, [attendanceDate, department, loadedContext, section, semester, subject]);

  const existingDuplicateSession = useMemo(() => {
    if (!loadedContext) return null;
    return (
      attendanceSessions.find(
        (sess) =>
          sess.department.toLowerCase() ===
            loadedContext.department.toLowerCase() &&
          sess.semester === loadedContext.semester &&
          sess.section.toLowerCase() === loadedContext.section.toLowerCase() &&
          sess.subject.toLowerCase() === loadedContext.subject.toLowerCase() &&
          sess.attendanceDate === loadedContext.attendanceDate
      ) ?? null
    );
  }, [attendanceSessions, loadedContext]);

  const handleLoadStudents = async () => {
    if (!department || semester === "" || !section || !subject || !attendanceDate) {
      setBannerFeedback({
        type: "error",
        text: "Please select department, semester, section, subject, and attendance date.",
      });
      return;
    }

    setBannerFeedback(null);
    setIsLoadingRoster(true);
    const list = await fetchFilteredStudents({
      department,
      semester: Number(semester),
      section,
    });
    setIsLoadingRoster(false);

    const initialMap: Record<number, AttendanceSelectionState> = {};
    for (const student of list) {
      initialMap[student.id] = "UNMARKED";
    }

    setLoadedContext({
      department,
      semester: Number(semester),
      section,
      subject,
      attendanceDate,
    });
    setLoadedStudents(list);
    setSelectionMap(initialMap);
    setSearchQuery("");
    setStatusFilter("ALL");
  };

  const toggleStudentCheckbox = (studentId: number) => {
    setSelectionMap((prev) => {
      const current = prev[studentId] ?? "UNMARKED";
      const next: AttendanceSelectionState =
        current === "PRESENT" ? "ABSENT" : "PRESENT";
      return { ...prev, [studentId]: next };
    });
  };

  const markStudentExplicitAbsent = (studentId: number) => {
    setSelectionMap((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === "ABSENT" ? "UNMARKED" : "ABSENT",
    }));
  };

  const handleSelectAllPresent = () => {
    const next: Record<number, AttendanceSelectionState> = {};
    for (const student of loadedStudents) {
      next[student.id] = "PRESENT";
    }
    setSelectionMap(next);
  };

  const handleClearAllSelections = () => {
    const next: Record<number, AttendanceSelectionState> = {};
    for (const student of loadedStudents) {
      next[student.id] = "UNMARKED";
    }
    setSelectionMap(next);
  };

  const stats = useMemo(() => {
    const total = loadedStudents.length;
    let present = 0;
    let explicitAbsent = 0;
    let unmarked = 0;

    for (const student of loadedStudents) {
      const state = selectionMap[student.id] ?? "UNMARKED";
      if (state === "PRESENT") present += 1;
      else if (state === "ABSENT") explicitAbsent += 1;
      else unmarked += 1;
    }

    const hasStartedMarking = present > 0 || explicitAbsent > 0;
    const projectedAbsent = hasStartedMarking ? total - present : 0;
    const attendanceRate =
      hasStartedMarking && total > 0
        ? Number(((present / total) * 100).toFixed(2))
        : 0;

    return {
      total,
      present,
      explicitAbsent,
      unmarked,
      projectedAbsent,
      finalAbsentOnSubmit: total - present,
      attendanceRate,
      hasStartedMarking,
    };
  }, [loadedStudents, selectionMap]);

  const filteredStudents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return loadedStudents.filter((student) => {
      const state = selectionMap[student.id] ?? "UNMARKED";
      if (statusFilter !== "ALL" && state !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        student.name.toLowerCase().includes(query) ||
        student.usn.toLowerCase().includes(query)
      );
    });
  }, [loadedStudents, searchQuery, selectionMap, statusFilter]);

  const handleConfirmSubmit = async () => {
    if (!loadedContext || loadedStudents.length === 0) return;

    setIsSubmitting(true);
    setBannerFeedback(null);

    const records: BulkAttendanceRecordInput[] = loadedStudents.map(
      (student) => ({
        studentId: student.id,
        status:
          selectionMap[student.id] === "PRESENT" ? "PRESENT" : "ABSENT",
      })
    );

    const res = await submitBulkAttendance({
      department: loadedContext.department,
      semester: loadedContext.semester,
      section: loadedContext.section,
      subject: loadedContext.subject,
      attendanceDate: loadedContext.attendanceDate,
      records,
    });

    setIsSubmitting(false);

    if (!res.ok || !res.data) {
      setConfirmOpen(false);
      setBannerFeedback({
        type: "error",
        text: res.error ?? "Failed to submit class attendance.",
      });
      return;
    }

    const resultData = res.data;
    setConfirmOpen(false);

    // Refresh loaded student rows with updated percentages from server
    const updatedRoster = await fetchFilteredStudents({
      department: loadedContext.department,
      semester: loadedContext.semester,
      section: loadedContext.section,
    });
    setLoadedStudents(updatedRoster);
    const resetMap: Record<number, AttendanceSelectionState> = {};
    for (const st of updatedRoster) {
      resetMap[st.id] = "UNMARKED";
    }
    setSelectionMap(resetMap);

    const alertSummaryNote =
      resultData.alertsCreated +
        resultData.alertsTransitioned +
        resultData.alertsResolved >
      0
        ? ` Alert engine: ${resultData.alertsCreated} created, ${resultData.alertsTransitioned} transitioned, ${resultData.alertsResolved} resolved.`
        : " All alert statuses up to date.";

    const fullMessage = `${resultData.message}${alertSummaryNote}`;
    setBannerFeedback({ type: "success", text: fullMessage });
    showToast({
      tone: "success",
      title: "Class Attendance Submitted",
      description: fullMessage,
    });
  };

  const handleSessionUpdated = useCallback(
    (result: BulkAttendanceResult) => {
      showToast({
        tone: "success",
        title: "Attendance Session Updated",
        description: result.message,
      });
    },
    [showToast]
  );

  if (isLoading) {
    return <LoadingState label="Loading Class-Wise Attendance Workspace..." />;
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

      {/* Workspace Mode Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-2xl border border-slate-800/90 bg-[#151E32] p-1 shadow-md">
          <button
            type="button"
            onClick={() => setActiveTab("MARK")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "MARK"
                ? "bg-[#4F8CFF] text-white shadow-md shadow-[#4F8CFF]/25"
                : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            Take Class Attendance
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("HISTORY")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === "HISTORY"
                ? "bg-[#4F8CFF] text-white shadow-md shadow-[#4F8CFF]/25"
                : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
            }`}
          >
            <History className="h-4 w-4" />
            Attendance History
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                activeTab === "HISTORY"
                  ? "bg-white/20 text-white"
                  : "bg-[#10172A] text-slate-300"
              }`}
            >
              {attendanceSessions.length}
            </span>
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Select a class once, tick present students, and submit atomically.
        </p>
      </div>

      {activeTab === "HISTORY" ? (
        <AttendanceHistorySection
          sessions={attendanceSessions}
          options={attendanceOptions}
          initialOpenSessionId={historyOpenSessionId}
          onClearInitialOpenSession={() => setHistoryOpenSessionId(null)}
          onSaveSession={updateAttendanceSession}
          onSessionUpdated={handleSessionUpdated}
        />
      ) : (
        <div className="space-y-6">
          {/* STEP 1: Class Selection Panel */}
          <section className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-6 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4F8CFF]/30 bg-[#4F8CFF]/15 text-[#4F8CFF]">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Step 1 — Select Class Details
                  </h2>
                  <p className="text-xs text-slate-400">
                    Database-driven class & subject selector · Formula: (Attended
                    / Conducted) × 100
                  </p>
                </div>
              </div>
              {loadedContext && !isSelectionDirty && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Roster Loaded
                </span>
              )}
            </div>

            {bannerFeedback && (
              <div
                role="status"
                className={`mt-4 rounded-xl border px-4 py-3 text-xs font-medium ${
                  bannerFeedback.type === "success"
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/35 bg-rose-500/10 text-rose-300"
                }`}
              >
                {bannerFeedback.text}
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <div className="xl:col-span-2">
                <label className="block text-xs font-semibold text-slate-300">
                  Department
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  aria-label="Department"
                  disabled={availableDepartments.length === 0}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2.5 text-sm text-white transition focus:border-[#4F8CFF] focus:outline-none disabled:opacity-50"
                >
                  {availableDepartments.length === 0 ? (
                    <option value="">No departments in DB</option>
                  ) : (
                    availableDepartments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Semester
                </label>
                <select
                  value={semester}
                  onChange={(e) =>
                    setSemester(e.target.value ? Number(e.target.value) : "")
                  }
                  aria-label="Semester"
                  disabled={availableSemesters.length === 0}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2.5 text-sm text-white transition focus:border-[#4F8CFF] focus:outline-none disabled:opacity-50"
                >
                  {availableSemesters.length === 0 ? (
                    <option value="">None</option>
                  ) : (
                    availableSemesters.map((sem) => (
                      <option key={sem} value={sem}>
                        Semester {sem}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Section
                </label>
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  aria-label="Section"
                  disabled={availableSections.length === 0}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2.5 text-sm text-white transition focus:border-[#4F8CFF] focus:outline-none disabled:opacity-50"
                >
                  {availableSections.length === 0 ? (
                    <option value="">None</option>
                  ) : (
                    availableSections.map((sec) => (
                      <option key={sec} value={sec}>
                        Section {sec}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Subject
                </label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  aria-label="Subject"
                  disabled={availableSubjects.length === 0}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2.5 text-sm text-white transition focus:border-[#4F8CFF] focus:outline-none disabled:opacity-50"
                >
                  {availableSubjects.length === 0 ? (
                    <option value="">No subjects in DB</option>
                  ) : (
                    availableSubjects.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <Calendar className="h-3.5 w-3.5 text-[#4F8CFF]" />
                  Attendance Date
                </label>
                <input
                  type="date"
                  value={attendanceDate}
                  max={todayIso}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  aria-label="Attendance Date"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2.5 text-sm text-white transition focus:border-[#4F8CFF] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-400">
                All loaded students begin as{" "}
                <span className="font-semibold text-slate-200">Unmarked</span>.
                Tick only students who are present.
              </p>
              <button
                type="button"
                onClick={() => void handleLoadStudents()}
                disabled={
                  isLoadingRoster ||
                  !department ||
                  semester === "" ||
                  !section ||
                  !subject ||
                  !attendanceDate
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[#4F8CFF] px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#4F8CFF]/25 transition hover:bg-[#3B76E8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Users className="h-4 w-4" />
                {isLoadingRoster ? "Loading Students..." : "Load Students"}
              </button>
            </div>
          </section>

          {/* Duplicate Session Warning or Dirty Context Prompt */}
          {loadedContext && isSelectionDirty && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-5 py-3.5 text-xs text-amber-200">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  Class selection changed from the loaded roster (
                  <strong>
                    {loadedContext.department} · Sem {loadedContext.semester} ·
                    Sec {loadedContext.section} · {loadedContext.subject} ·{" "}
                    {loadedContext.attendanceDate}
                  </strong>
                  ). Click <strong>Load Students</strong> to refresh before
                  submitting.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleLoadStudents()}
                className="rounded-xl bg-amber-500/20 px-3 py-1.5 font-semibold text-amber-200 transition hover:bg-amber-500/30"
              >
                Reload Roster
              </button>
            </div>
          )}

          {loadedContext && !isSelectionDirty && existingDuplicateSession && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-5 py-3.5 text-xs text-amber-200">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  An attendance session for{" "}
                  <strong>
                    {existingDuplicateSession.department} · Sem{" "}
                    {existingDuplicateSession.semester} · Section{" "}
                    {existingDuplicateSession.section} (
                    {existingDuplicateSession.subject})
                  </strong>{" "}
                  on <strong>{existingDuplicateSession.attendanceDate}</strong>{" "}
                  already exists ({existingDuplicateSession.presentCount}/
                  {existingDuplicateSession.totalStudents} Present). Duplicate
                  submissions are blocked.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setHistoryOpenSessionId(existingDuplicateSession.id);
                  setActiveTab("HISTORY");
                }}
                className="rounded-xl border border-amber-400/40 bg-amber-500/20 px-3.5 py-1.5 font-semibold text-amber-100 transition hover:bg-amber-500/30"
              >
                Open in Attendance History to Edit
              </button>
            </div>
          )}

          {/* STEP 2 & 3: Roster, Live Stats, Bulk Controls & Searchable Table */}
          {!loadedContext ? (
            <EmptyState
              icon={ClipboardCheck}
              title="Ready to Load Class Roster"
              description="Choose a Department, Semester, Section, Subject, and Attendance Date above, then click Load Students to display the full class roster."
            />
          ) : isLoadingRoster ? (
            <LoadingState label="Loading enrolled class students..." />
          ) : loadedStudents.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No Enrolled Students Found"
              description={`No students are enrolled in ${loadedContext.department} · Semester ${loadedContext.semester} · Section ${loadedContext.section}.`}
            />
          ) : (
            <div className="space-y-5">
              {/* Live Attendance Statistics */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-5 shadow-lg transition hover:border-slate-700">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Total Students
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4F8CFF]/15 text-[#4F8CFF]">
                      <Users className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-white">
                    {stats.total}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {loadedContext.department} · S{loadedContext.semester} · Sec{" "}
                    {loadedContext.section}
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-500/25 bg-[#151E32] p-5 shadow-lg transition hover:border-emerald-500/45">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Present Students
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-emerald-300">
                    {stats.present}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Checked as Present
                  </p>
                </div>

                <div className="rounded-2xl border border-rose-500/25 bg-[#151E32] p-5 shadow-lg transition hover:border-rose-500/45">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                      Absent Students
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                      <XCircle className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-rose-300">
                    {stats.projectedAbsent}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {stats.hasStartedMarking
                      ? stats.unmarked > 0
                        ? `${stats.explicitAbsent} marked · ${stats.unmarked} unmarked on submit`
                        : "Marked Absent"
                      : `${stats.unmarked} unmarked (not marked absent yet)`}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#4F8CFF]/25 bg-[#151E32] p-5 shadow-lg transition hover:border-[#4F8CFF]/45">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#7AA8FF]">
                      Attendance Percentage
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4F8CFF]/15 text-[#4F8CFF]">
                      <Percent className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-3xl font-bold text-[#7AA8FF]">
                    {stats.attendanceRate.toFixed(2)}%
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {loadedContext.subject} · {loadedContext.attendanceDate}
                  </p>
                </div>
              </section>

              {/* Bulk Controls & Searchable Student Table */}
              <section className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg">
                {/* Controls Header */}
                <div className="space-y-4 border-b border-slate-800 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        Step 2 & 3 — Mark Present Students
                      </h3>
                      <p className="text-xs text-slate-400">
                        Active Class: {loadedContext.department} · Semester{" "}
                        {loadedContext.semester} · Section{" "}
                        {loadedContext.section} ·{" "}
                        <span className="text-[#7AA8FF]">
                          {loadedContext.subject}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleSelectAllPresent}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                      >
                        <CheckCheck className="h-4 w-4" />
                        Select All Present
                      </button>
                      <button
                        type="button"
                        onClick={handleClearAllSelections}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#10172A] px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
                      >
                        <Eraser className="h-4 w-4" />
                        Clear All Selections
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="relative flex-1 lg:max-w-md">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by student name or USN..."
                        aria-label="Search loaded students by name or USN"
                        className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
                      />
                    </div>

                    <div
                      className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#10172A] p-1"
                      role="group"
                      aria-label="Filter students by attendance mark"
                    >
                      {(
                        [
                          { key: "ALL", label: "All", count: stats.total },
                          {
                            key: "PRESENT",
                            label: "Present",
                            count: stats.present,
                          },
                          {
                            key: "ABSENT",
                            label: "Absent",
                            count: stats.explicitAbsent,
                          },
                          {
                            key: "UNMARKED",
                            label: "Unmarked",
                            count: stats.unmarked,
                          },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setStatusFilter(item.key)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                            statusFilter === item.key
                              ? "bg-[#4F8CFF] text-white shadow-sm"
                              : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-200"
                          }`}
                        >
                          {item.label}
                          <span
                            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                              statusFilter === item.key
                                ? "bg-white/20 text-white"
                                : "bg-[#151E32] text-slate-400"
                            }`}
                          >
                            {item.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Searchable Student Table */}
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-800 text-sm">
                    <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="w-20 px-5 py-3.5">Select</th>
                        <th className="px-4 py-3.5">Student Name</th>
                        <th className="px-4 py-3.5">USN</th>
                        <th className="px-4 py-3.5">Attendance Percentage</th>
                        <th className="px-5 py-3.5 text-right">
                          Attendance Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-5 py-10 text-center text-xs text-slate-400"
                          >
                            No students match your current search or filter.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((student) => {
                          const markState =
                            selectionMap[student.id] ?? "UNMARKED";
                          const isPresent = markState === "PRESENT";
                          const isAbsent = markState === "ABSENT";

                          return (
                            <tr
                              key={student.id}
                              onClick={() => toggleStudentCheckbox(student.id)}
                              className={`cursor-pointer transition-colors ${
                                isPresent
                                  ? "bg-emerald-500/[0.06] hover:bg-emerald-500/[0.11]"
                                  : isAbsent
                                  ? "bg-rose-500/[0.05] hover:bg-rose-500/[0.1]"
                                  : "hover:bg-[#1A243C]/70"
                              }`}
                            >
                              <td className="px-5 py-3.5">
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={isPresent}
                                  aria-label={`Mark ${student.name} (${student.usn}) present`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleStudentCheckbox(student.id);
                                  }}
                                  className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-all duration-150 ${
                                    isPresent
                                      ? "scale-105 border-emerald-400 bg-emerald-500 text-white shadow-md shadow-emerald-500/30"
                                      : isAbsent
                                      ? "border-rose-500/60 bg-rose-500/10 text-transparent hover:border-rose-400"
                                      : "border-slate-600 bg-[#10172A] text-transparent hover:border-[#4F8CFF]"
                                  }`}
                                >
                                  <Check className="h-4 w-4 stroke-[3]" />
                                </button>
                              </td>

                              <td className="px-4 py-3.5">
                                <p className="font-semibold text-white">
                                  {student.name}
                                </p>
                                <p className="text-xs text-slate-400">
                                  {student.email}
                                </p>
                              </td>

                              <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-[#7AA8FF]">
                                {student.usn}
                              </td>

                              <td className="whitespace-nowrap px-4 py-3.5">
                                <div className="flex items-center gap-3">
                                  <div className="w-24">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-mono font-bold text-white">
                                        {student.attendancePercentage.toFixed(2)}%
                                      </span>
                                    </div>
                                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                                      <div
                                        className={`h-full rounded-full transition-all ${
                                          student.severity === "SAFE"
                                            ? "bg-emerald-400"
                                            : student.severity === "WARNING"
                                            ? "bg-amber-400"
                                            : "bg-rose-400"
                                        }`}
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            Math.max(0, student.attendancePercentage)
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                  <StatusBadge severity={student.severity} />
                                </div>
                              </td>

                              <td className="whitespace-nowrap px-5 py-3.5 text-right">
                                <div className="inline-flex items-center gap-2">
                                  {isPresent ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Present
                                    </span>
                                  ) : isAbsent ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-300">
                                      <XCircle className="h-3.5 w-3.5" />
                                      Absent
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-[#10172A] px-3 py-1 text-xs font-medium text-slate-300">
                                      Unmarked
                                    </span>
                                  )}

                                  {!isPresent && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        markStudentExplicitAbsent(student.id);
                                      }}
                                      title={
                                        isAbsent
                                          ? "Reset to Unmarked"
                                          : "Mark Absent"
                                      }
                                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                        isAbsent
                                          ? "border-slate-700 bg-[#10172A] text-slate-300 hover:bg-slate-800"
                                          : "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                                      }`}
                                    >
                                      {isAbsent ? "Clear" : "Mark Absent"}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* STEP 4: Submit Class Attendance Bar */}
                <div className="flex flex-col gap-4 border-t border-slate-800 bg-[#10172A]/80 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-white">
                      Ready to submit {loadedContext.department} · Sem{" "}
                      {loadedContext.semester} · Section {loadedContext.section}
                    </p>
                    <p className="text-slate-400">
                      <span className="font-semibold text-emerald-300">
                        {stats.present} Present
                      </span>{" "}
                      ·{" "}
                      <span className="font-semibold text-rose-300">
                        {stats.finalAbsentOnSubmit} Absent
                      </span>{" "}
                      {stats.unmarked > 0 &&
                        `(${stats.unmarked} unchecked finalized as Absent on submit)`}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={
                      isSubmitting ||
                      isSelectionDirty ||
                      Boolean(existingDuplicateSession)
                    }
                    onClick={() => setConfirmOpen(true)}
                    className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#4F8CFF] px-7 py-3.5 text-sm font-bold tracking-wide text-white shadow-xl shadow-[#4F8CFF]/30 transition hover:bg-[#3B76E8] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    SUBMIT CLASS ATTENDANCE
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {loadedContext && (
        <BulkConfirmationModal
          open={confirmOpen}
          department={loadedContext.department}
          semester={loadedContext.semester}
          section={loadedContext.section}
          subject={loadedContext.subject}
          attendanceDate={loadedContext.attendanceDate}
          totalStudents={stats.total}
          presentCount={stats.present}
          absentCount={stats.finalAbsentOnSubmit}
          unmarkedCount={stats.unmarked}
          isSubmitting={isSubmitting}
          onConfirm={() => void handleConfirmSubmit()}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </PageTransition>
  );
}
