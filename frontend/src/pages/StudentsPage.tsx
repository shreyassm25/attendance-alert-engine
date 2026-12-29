import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Eye, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { PageTransition } from "../components/common/MotionPrimitives";
import { EmptyState, ErrorBanner, LoadingState } from "../components/common/StateViews";
import { StatusBadge } from "../components/common/StatusBadge";
import { StudentFormModal } from "../components/students/StudentFormModal";
import { StudentProfileModal } from "../components/students/StudentProfileModal";
import { DEPARTMENTS, SEMESTERS } from "../constants/academics";
import { useAppData } from "../context/AppDataContext";
import { useToast } from "../context/ToastContext";
import type { Student } from "../types";

export function StudentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    students,
    isLoading,
    error,
    clearError,
    refreshAll,
    fetchFilteredStudents,
    addStudent,
    updateStudent,
    deleteStudent,
  } = useAppData();
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [semesterFilter, setSemesterFilter] = useState("ALL");
  const [filteredResults, setFilteredResults] = useState<Student[] | null>(null);
  const [isFiltering, setIsFiltering] = useState(false);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  useEffect(() => {
    if (searchParams.get("action") === "add") {
      setEditingStudent(null);
      setFormModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    departmentFilter !== "ALL" ||
    semesterFilter !== "ALL";

  useEffect(() => {
    if (!hasActiveFilters) {
      setFilteredResults(null);
      setIsFiltering(false);
      return;
    }

    let cancelled = false;
    setIsFiltering(true);
    const timer = window.setTimeout(() => {
      void fetchFilteredStudents({
        search: searchQuery.trim() || undefined,
        department: departmentFilter !== "ALL" ? departmentFilter : undefined,
        semester: semesterFilter !== "ALL" ? Number(semesterFilter) : undefined,
      }).then((list) => {
        if (!cancelled) {
          setFilteredResults(list);
          setIsFiltering(false);
        }
      });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    departmentFilter,
    fetchFilteredStudents,
    hasActiveFilters,
    searchQuery,
    semesterFilter,
    students,
  ]);

  const displayedStudents = hasActiveFilters
    ? filteredResults ?? students
    : students;

  if (isLoading) {
    return <LoadingState label="Loading student directory..." />;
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

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-[#151E32] p-4 shadow-lg lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by student name or USN..."
              className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
            className="rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-slate-200 focus:border-[#4F8CFF] focus:outline-none"
          >
            <option value="ALL">All Departments</option>
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            aria-label="Filter by semester"
            className="rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-slate-200 focus:border-[#4F8CFF] focus:outline-none"
          >
            <option value="ALL">All Semesters</option>
            {SEMESTERS.map((sem) => (
              <option key={sem} value={sem}>
                Semester {sem}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingStudent(null);
            setFormModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F8CFF] px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-[#4F8CFF]/20 transition hover:bg-[#3B76E8]"
        >
          <Plus className="h-4 w-4" />
          Add Student
        </button>
      </div>

      {/* Table */}
      {displayedStudents.length === 0 ? (
        <EmptyState
          icon={Users}
          title={
            hasActiveFilters
              ? "No matching students found"
              : "No students enrolled yet"
          }
          description={
            hasActiveFilters
              ? "Clear your search or department/semester filters, or enroll a new student."
              : "Click Add Student to enroll your first student into SQLite."
          }
          actionLabel={hasActiveFilters ? "Clear Filters" : "Add Student"}
          onAction={() => {
            if (hasActiveFilters) {
              setSearchQuery("");
              setDepartmentFilter("ALL");
              setSemesterFilter("ALL");
            } else {
              setEditingStudent(null);
              setFormModalOpen(true);
            }
          }}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3 text-xs text-slate-400">
            <span>
              Showing{" "}
              <strong className="text-white">{displayedStudents.length}</strong> of{" "}
              {students.length} students
            </span>
            {isFiltering && (
              <span className="text-[#4F8CFF]">Filtering records...</span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800 text-sm">
              <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3.5 py-3">USN</th>
                  <th className="px-3.5 py-3">Student</th>
                  <th className="px-3.5 py-3">Department</th>
                  <th className="px-3.5 py-3">Sem</th>
                  <th className="px-3.5 py-3">Classes</th>
                  <th className="px-3.5 py-3">Rate</th>
                  <th className="px-3.5 py-3">Status</th>
                  <th className="px-3.5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {displayedStudents.map((student) => (
                  <tr
                    key={student.id}
                    className="transition-colors hover:bg-[#1A243C]/70"
                  >
                    <td className="whitespace-nowrap px-3.5 py-3 font-mono text-xs font-semibold text-[#7AA8FF]">
                      {student.usn}
                    </td>
                    <td className="px-3.5 py-3">
                      <p className="font-medium text-white">{student.name}</p>
                      <p className="hidden text-xs text-slate-400 xl:block">
                        {student.email}
                      </p>
                    </td>
                    <td className="px-3.5 py-3 text-xs text-slate-300">
                      {student.department}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 text-xs text-slate-300">
                      S{student.semester} · {student.section}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 font-mono text-xs text-slate-300">
                      {student.classesAttended}/{student.totalClasses}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 font-mono font-bold text-white">
                      {student.attendancePercentage.toFixed(2)}%
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3">
                      <StatusBadge severity={student.severity} />
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setProfileStudent(student)}
                          title="View profile"
                          aria-label={`View profile for ${student.name}`}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-[#4F8CFF]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStudent(student);
                            setFormModalOpen(true);
                          }}
                          title="Edit student"
                          aria-label={`Edit ${student.name}`}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-[#4F8CFF]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(student)}
                          title="Delete student"
                          aria-label={`Delete ${student.name}`}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <StudentFormModal
        open={formModalOpen}
        initialStudent={editingStudent}
        onClose={() => {
          setFormModalOpen(false);
          setEditingStudent(null);
        }}
        onSubmit={async (payload) => {
          const res = editingStudent
            ? await updateStudent(editingStudent.id, payload)
            : await addStudent(payload);
          if (res.ok) {
            showToast({
              tone: "success",
              title: editingStudent ? "Student Updated" : "Student Enrolled",
              description: `${payload.name} (${payload.usn}) saved to SQLite.`,
            });
          }
          return res;
        }}
      />

      <StudentProfileModal
        student={profileStudent}
        onClose={() => setProfileStudent(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Student Record"
        message={
          deleteTarget
            ? `Are you sure you want to remove ${deleteTarget.name} (${deleteTarget.usn})? All associated attendance records, alerts, and portal credentials will also be deleted.`
            : ""
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const target = deleteTarget;
            setDeleteTarget(null);
            void deleteStudent(target.id).then((res) => {
              if (res.ok) {
                showToast({
                  tone: "info",
                  title: "Student Removed",
                  description: `${target.name} (${target.usn}) deleted.`,
                });
              }
            });
          }
        }}
      />
    </PageTransition>
  );
}
