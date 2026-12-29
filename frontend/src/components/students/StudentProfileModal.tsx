import { BookOpen, Mail, UserCheck } from "lucide-react";
import { useAppData } from "../../context/AppDataContext";
import type { Student } from "../../types";
import { formatIsoTimestamp } from "../../utils/attendance";
import { Modal } from "../common/Modal";
import { StatusBadge } from "../common/StatusBadge";

interface StudentProfileModalProps {
  student: Student | null;
  onClose: () => void;
}

export function StudentProfileModal({
  student,
  onClose,
}: StudentProfileModalProps) {
  const { attendanceRecords, alerts } = useAppData();

  if (!student) return null;

  const studentAttendance = attendanceRecords.filter(
    (r) => r.studentId === student.id
  );
  const studentAlerts = alerts
    .filter((a) => a.studentId === student.id)
    .slice(0, 5);

  return (
    <Modal
      open={Boolean(student)}
      onClose={onClose}
      title={student.name}
      subtitle={`${student.usn} · ${student.department} · Semester ${student.semester}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#10172A] p-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Mail className="h-3.5 w-3.5 text-[#4F8CFF]" />
              <span>{student.email}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <BookOpen className="h-3.5 w-3.5 text-[#8B5CF6]" />
              <span>
                Classes Attended: <strong className="text-white">{student.classesAttended}</strong> /{" "}
                <strong className="text-white">{student.totalClasses}</strong>
              </span>
            </div>
          </div>

          <div className="text-right">
            <p className="font-display text-2xl font-bold text-white">
              {student.attendancePercentage.toFixed(2)}%
            </p>
            <div className="mt-1">
              <StatusBadge severity={student.severity} size="md" />
            </div>
          </div>
        </div>

        <div>
          <h4 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <UserCheck className="h-3.5 w-3.5 text-[#4F8CFF]" />
            Subject Attendance Records
          </h4>
          {studentAttendance.length === 0 ? (
            <p className="mt-2 rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-400">
              No subject attendance records stored yet for this student.
            </p>
          ) : (
            <div className="mt-2 overflow-hidden rounded-xl border border-slate-800">
              <table className="min-w-full divide-y divide-slate-800 text-xs">
                <thead className="bg-[#10172A] text-left text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Subject</th>
                    <th className="px-3 py-2 font-semibold">Attended / Total</th>
                    <th className="px-3 py-2 font-semibold">Updated</th>
                    <th className="px-3 py-2 text-right font-semibold">Percentage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 bg-[#151E32]">
                  {studentAttendance.map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-3 py-2 font-medium text-white">
                        {rec.subject}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-300">
                        {rec.classesAttended} / {rec.totalClasses}
                      </td>
                      <td className="px-3 py-2 text-slate-400">
                        {formatIsoTimestamp(rec.updatedAt)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-white">
                        {rec.attendancePercentage.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Alert History
          </h4>
          {studentAlerts.length === 0 ? (
            <p className="mt-2 rounded-xl border border-dashed border-slate-700 p-3 text-xs text-slate-400">
              No shortage warnings logged for this student.
            </p>
          ) : (
            <div className="mt-2 space-y-2">
              {studentAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-xl border border-slate-800 bg-[#10172A] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge severity={alert.severity} />
                      <span className="rounded border border-slate-700 bg-[#151E32] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#7AA8FF]">
                        {alert.triggeredRuleId}
                      </span>
                      <span className="rounded border border-slate-700 bg-[#151E32] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                        {alert.status}
                      </span>
                    </div>
                    <span className="text-slate-500">
                      {formatIsoTimestamp(alert.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-300">{alert.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
