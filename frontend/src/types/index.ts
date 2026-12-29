export type AlertSeverity = "SAFE" | "WARNING" | "CRITICAL";

export type AlertStatus = "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED" | "ARCHIVED";

export interface Student {
  id: number;
  usn: string;
  name: string;
  email: string;
  department: string;
  semester: number;
  section: string;
  classesAttended: number;
  totalClasses: number;
  attendancePercentage: number;
  severity: AlertSeverity;
  createdAt: string;
}

export interface StudentFormPayload {
  usn: string;
  name: string;
  email: string;
  department: string;
  semester: number;
  section?: string;
  classesAttended?: number;
  totalClasses?: number;
}

export interface AttendanceRecord {
  id: number;
  studentId: number;
  studentName: string;
  studentUsn: string;
  department: string;
  semester: number;
  section: string;
  subject: string;
  totalClasses: number;
  classesAttended: number;
  attendancePercentage: number;
  updatedAt: string;
}

export type AttendanceMarkStatus = "PRESENT" | "ABSENT";
export type AttendanceSelectionState = "UNMARKED" | "PRESENT" | "ABSENT";

export interface AttendanceOptions {
  departments: string[];
  semesters: number[];
  sections: string[];
  subjects: string[];
  subjectsByDepartment: Record<string, string[]>;
  semestersByDepartment: Record<string, number[]>;
  sectionsByClass: Record<string, string[]>;
}

export interface BulkAttendanceRecordInput {
  studentId: number;
  status: AttendanceMarkStatus;
}

export interface BulkAttendancePayload {
  department: string;
  semester: number;
  section: string;
  subject: string;
  attendanceDate: string;
  records: BulkAttendanceRecordInput[];
}

export interface AttendanceSessionSummary {
  id: number;
  department: string;
  semester: number;
  section: string;
  subject: string;
  attendanceDate: string;
  facultyId: number;
  facultyName: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  attendanceRate: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudentAttendanceRecord {
  id: number;
  sessionId: number;
  studentId: number;
  studentName: string;
  studentUsn: string;
  department: string;
  semester: number;
  section: string;
  status: AttendanceMarkStatus;
  classesAttended: number;
  totalClasses: number;
  attendancePercentage: number;
  severity: AlertSeverity;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceSessionDetail {
  session: AttendanceSessionSummary;
  records: StudentAttendanceRecord[];
}

export interface BulkAttendanceResult {
  session: AttendanceSessionSummary;
  records: StudentAttendanceRecord[];
  alertsEvaluated: number;
  alertsCreated: number;
  alertsTransitioned: number;
  alertsResolved: number;
  message: string;
}

export interface StudentSessionHistoryItem {
  id: number;
  sessionId: number;
  subject: string;
  attendanceDate: string;
  department: string;
  semester: number;
  section: string;
  status: AttendanceMarkStatus;
  facultyName: string;
  updatedAt: string;
}

export interface AttendanceEntryPayload {
  studentId: number;
  subject: string;
  totalClasses: number;
  classesAttended: number;
}

export interface AttendanceUpdatePayload {
  studentId?: number;
  subject?: string;
  totalClasses?: number;
  classesAttended?: number;
}

export interface AlertRecord {
  id: number;
  studentId: number;
  studentName: string;
  studentUsn: string;
  department: string;
  semester: number;
  attendancePercentage: number;
  previousSeverity: AlertSeverity | null;
  severity: AlertSeverity;
  triggeredRuleId: string;
  message: string;
  createdAt: string;
  status: AlertStatus;
}

export interface AlertSummary {
  totalAlerts: number;
  activeAlerts: number;
  acknowledgedAlerts: number;
  resolvedAlerts: number;
  archivedAlerts: number;
  safeCount: number;
  warningCount: number;
  criticalCount: number;
}

export interface BatchEvaluationResult {
  evaluatedStudents: number;
  alertsCreated: number;
  alertsTransitioned: number;
  alertsResolved: number;
  unchangedStudents: number;
}

export interface AlertRuleSettings {
  id?: number;
  minimumAttendancePercentage: number;
  warningThreshold: number;
  criticalThreshold: number;
  enabled: boolean;
  updatedAt: string;
}

export interface AlertRuleUpdatePayload {
  minimumAttendancePercentage: number;
  warningThreshold: number;
  criticalThreshold: number;
  enabled: boolean;
}

export interface DashboardSummary {
  totalStudents: number;
  averageAttendance: number;
  safeCount: number;
  warningCount: number;
  criticalCount: number;
  recentAlerts: AlertRecord[];
}

export interface DepartmentMetric {
  department: string;
  studentCount: number;
  averageAttendance: number;
  safeCount: number;
  warningCount: number;
  criticalCount: number;
}

export interface StudentReportRow {
  studentId: number;
  usn: string;
  name: string;
  department: string;
  semester: number;
  email: string;
  classesAttended: number;
  totalClasses: number;
  attendancePercentage: number;
  severity: AlertSeverity;
  subjectCount: number;
}

export interface LowAttendanceReportRow extends StudentReportRow {
  shortfallPercentage: number;
}

export interface ApiActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export type UserRole = "STUDENT" | "FACULTY";

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentId: number | null;
  studentUsn: string | null;
  department: string | null;
  semester: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  tokenType: "bearer";
  expiresAt: string;
  user: AuthUser;
}

export interface StudentImprovementGuidance {
  safeThreshold: number;
  warningThreshold: number;
  criticalThreshold: number;
  isMeetingSafeThreshold: boolean;
  classesNeededForSafe: number;
  classesNeededForNonCritical: number;
  guidanceMessage: string;
}

export interface StudentPortalDashboard {
  studentId: number;
  usn: string;
  name: string;
  email: string;
  department: string;
  semester: number;
  classesAttended: number;
  totalClasses: number;
  attendancePercentage: number;
  severity: AlertSeverity;
  subjectAttendance: AttendanceRecord[];
  alerts: AlertRecord[];
  improvement: StudentImprovementGuidance;
}
