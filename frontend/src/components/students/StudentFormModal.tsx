import { useEffect, useState, type FormEvent } from "react";
import { DEPARTMENTS, SEMESTERS } from "../../constants/academics";
import type { ApiActionResult, Student, StudentFormPayload } from "../../types";
import { calculateAttendancePercentage } from "../../utils/attendance";
import { Modal } from "../common/Modal";

interface StudentFormModalProps {
  open: boolean;
  initialStudent: Student | null;
  onClose: () => void;
  onSubmit: (
    payload: StudentFormPayload
  ) => Promise<ApiActionResult<Student>>;
}

export function StudentFormModal({
  open,
  initialStudent,
  onClose,
  onSubmit,
}: StudentFormModalProps) {
  const [usn, setUsn] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [semester, setSemester] = useState(5);
  const [section, setSection] = useState("A");
  const [classesAttended, setClassesAttended] = useState("0");
  const [totalClasses, setTotalClasses] = useState("0");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialStudent) {
      setUsn(initialStudent.usn);
      setName(initialStudent.name);
      setEmail(initialStudent.email);
      setDepartment(initialStudent.department);
      setSemester(initialStudent.semester);
      setSection(initialStudent.section || "A");
      setClassesAttended(String(initialStudent.classesAttended));
      setTotalClasses(String(initialStudent.totalClasses));
    } else {
      setUsn("");
      setName("");
      setEmail("");
      setDepartment(DEPARTMENTS[0]);
      setSemester(5);
      setSection("A");
      setClassesAttended("0");
      setTotalClasses("0");
    }
    setFormError(null);
    setIsSubmitting(false);
  }, [initialStudent, open]);

  const attendedNum = Number(classesAttended);
  const totalNum = Number(totalClasses);
  const previewPercentage =
    !Number.isNaN(attendedNum) &&
    !Number.isNaN(totalNum) &&
    totalNum > 0 &&
    attendedNum >= 0
      ? calculateAttendancePercentage(attendedNum, totalNum)
      : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (usn.trim().length < 3) {
      setFormError("USN must be at least 3 characters (e.g., 1MS23CS045).");
      return;
    }
    if (/\s/.test(usn.trim())) {
      setFormError("USN cannot contain spaces.");
      return;
    }
    if (name.trim().length < 2) {
      setFormError("Please enter the student's full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError("Please enter a valid college email address.");
      return;
    }

    if (!initialStudent) {
      if (
        !Number.isInteger(attendedNum) ||
        !Number.isInteger(totalNum) ||
        attendedNum < 0 ||
        totalNum < 0
      ) {
        setFormError("Class counts must be non-negative whole numbers.");
        return;
      }
      if (attendedNum > totalNum) {
        setFormError("Classes attended cannot exceed total classes conducted.");
        return;
      }
    }

    setIsSubmitting(true);
    const result = await onSubmit({
      usn: usn.trim().toUpperCase(),
      name: name.trim(),
      email: email.trim(),
      department,
      semester,
      section: section.trim().toUpperCase() || "A",
      ...(initialStudent
        ? {}
        : {
            classesAttended: attendedNum,
            totalClasses: totalNum,
          }),
    });
    setIsSubmitting(false);

    if (!result.ok) {
      setFormError(result.error ?? "Unable to save student.");
      return;
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialStudent ? "Edit Student Record" : "Add New Student"}
      subtitle={
        initialStudent
          ? `Updating profile for ${initialStudent.usn}`
          : "Enroll a student into Attendance Intelligence"
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
          >
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300">
              USN / Roll Number *
            </label>
            <input
              type="text"
              value={usn}
              onChange={(e) => setUsn(e.target.value)}
              placeholder="1MS23CS045"
              className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm uppercase text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Student Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Priya Nair"
              className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300">
            Email Address *
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@college.edu"
            className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Department
            </label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Semester
            </label>
            <select
              value={semester}
              onChange={(e) => setSemester(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
            >
              {SEMESTERS.map((sem) => (
                <option key={sem} value={sem}>
                  Semester {sem}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300">
              Section
            </label>
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
            >
              {["A", "B", "C", "D"].map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!initialStudent ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Initial Classes Attended (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={classesAttended}
                  onChange={(e) => setClassesAttended(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Initial Total Classes (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={totalClasses}
                  onChange={(e) => setTotalClasses(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#10172A] px-4 py-2.5 text-xs text-slate-400">
              <span>Calculated Attendance Preview</span>
              <span className="font-mono font-bold text-white">
                {previewPercentage.toFixed(2)}%
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#10172A] px-4 py-2.5 text-xs text-slate-400">
            <span>
              Current Database Attendance ({initialStudent.classesAttended}/
              {initialStudent.totalClasses})
            </span>
            <span className="font-mono font-bold text-white">
              {initialStudent.attendancePercentage.toFixed(2)}%
            </span>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl border border-slate-700 bg-[#10172A] px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-xl bg-[#4F8CFF] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3B76E8] disabled:opacity-50"
          >
            {isSubmitting
              ? "Saving..."
              : initialStudent
              ? "Save Changes"
              : "Add Student"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
