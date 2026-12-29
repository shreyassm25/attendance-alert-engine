import {
  apiDelete,
  apiDownloadBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  getApiBaseUrl,
} from "./client";
import type {
  AlertRecord,
  AlertRuleSettings,
  AlertRuleUpdatePayload,
  AlertSeverity,
  AlertStatus,
  AlertSummary,
  AttendanceEntryPayload,
  AttendanceMarkStatus,
  AttendanceOptions,
  AttendanceRecord,
  AttendanceSessionDetail,
  AttendanceSessionSummary,
  AttendanceUpdatePayload,
  AuthSessionResponse,
  AuthUser,
  BatchEvaluationResult,
  BulkAttendancePayload,
  BulkAttendanceRecordInput,
  BulkAttendanceResult,
  DashboardSummary,
  DepartmentMetric,
  LowAttendanceReportRow,
  Student,
  StudentAttendanceRecord,
  StudentFormPayload,
  StudentPortalDashboard,
  StudentReportRow,
  StudentSessionHistoryItem,
  UserRole,
} from "../types";

interface ApiStudentDto {
  id: number;
  usn: string;
  name: string;
  department: string;
  semester: number;
  section?: string;
  email: string;
  created_at: string;
  classes_attended: number;
  total_classes: number;
  attendance_percentage: number;
  severity: AlertSeverity;
}

interface ApiAttendanceDto {
  id: number;
  student_id: number;
  student_name: string;
  student_usn: string;
  department: string;
  semester: number;
  section?: string;
  subject: string;
  total_classes: number;
  classes_attended: number;
  attendance_percentage: number;
  updated_at: string;
}

interface ApiAlertDto {
  id: number;
  student_id: number;
  student_name: string;
  student_usn: string;
  department: string;
  semester: number;
  attendance_percentage: number;
  previous_severity: AlertSeverity | null;
  severity: AlertSeverity;
  triggered_rule_id: string;
  message: string;
  created_at: string;
  status: AlertStatus;
}

interface ApiAlertSummaryDto {
  total_alerts: number;
  active_alerts: number;
  acknowledged_alerts: number;
  resolved_alerts: number;
  archived_alerts?: number;
  safe_count: number;
  warning_count: number;
  critical_count: number;
}

interface ApiBatchEvaluationDto {
  evaluated_students: number;
  alerts_created: number;
  alerts_transitioned: number;
  alerts_resolved: number;
  unchanged_students: number;
}

interface ApiAlertRuleDto {
  id: number;
  safe_threshold: number;
  warning_threshold: number;
  critical_threshold: number;
  enabled: boolean;
  updated_at: string;
}

interface ApiDashboardSummaryDto {
  total_students: number;
  average_attendance: number;
  safe_count: number;
  warning_count: number;
  critical_count: number;
  recent_alerts: ApiAlertDto[];
}

interface ApiStudentReportDto {
  student_id: number;
  usn: string;
  name: string;
  department: string;
  semester: number;
  section?: string;
  email: string;
  classes_attended: number;
  total_classes: number;
  attendance_percentage: number;
  severity: AlertSeverity;
  subject_count: number;
}

interface ApiAttendanceSessionDto {
  id: number;
  department: string;
  semester: number;
  section: string;
  subject: string;
  attendance_date: string;
  faculty_id: number;
  faculty_name: string;
  total_students: number;
  present_count: number;
  absent_count: number;
  attendance_rate: number;
  created_at: string;
  updated_at: string;
}

interface ApiStudentAttendanceRecordDto {
  id: number;
  session_id: number;
  student_id: number;
  student_name: string;
  student_usn: string;
  department: string;
  semester: number;
  section: string;
  status: AttendanceMarkStatus;
  classes_attended: number;
  total_classes: number;
  attendance_percentage: number;
  severity: AlertSeverity;
  created_at: string;
  updated_at: string;
}

interface ApiBulkAttendanceDto {
  session: ApiAttendanceSessionDto;
  records: ApiStudentAttendanceRecordDto[];
  alerts_evaluated: number;
  alerts_created: number;
  alerts_transitioned: number;
  alerts_resolved: number;
  message: string;
}

interface ApiDepartmentReportDto {
  department: string;
  total_students: number;
  average_attendance: number;
  safe_count: number;
  warning_count: number;
  critical_count: number;
}

interface ApiLowAttendanceReportDto extends ApiStudentReportDto {
  shortfall_percentage: number;
}

interface ApiUserDto {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  student_id: number | null;
  student_usn: string | null;
  department: string | null;
  semester: number | null;
  is_active: boolean;
  created_at: string;
}

interface ApiAuthSessionDto {
  access_token: string;
  token_type: "bearer";
  expires_at: string;
  user: ApiUserDto;
}

interface ApiStudentPortalDashboardDto {
  student_id: number;
  usn: string;
  name: string;
  email: string;
  department: string;
  semester: number;
  classes_attended: number;
  total_classes: number;
  attendance_percentage: number;
  severity: AlertSeverity;
  subject_attendance: ApiAttendanceDto[];
  alerts: ApiAlertDto[];
  improvement: {
    safe_threshold: number;
    warning_threshold: number;
    critical_threshold: number;
    is_meeting_safe_threshold: boolean;
    classes_needed_for_safe: number;
    classes_needed_for_non_critical: number;
    guidance_message: string;
  };
}

function mapUser(dto: ApiUserDto): AuthUser {
  return {
    id: dto.id,
    username: dto.username,
    email: dto.email,
    fullName: dto.full_name,
    role: dto.role,
    studentId: dto.student_id,
    studentUsn: dto.student_usn,
    department: dto.department,
    semester: dto.semester,
    isActive: dto.is_active,
    createdAt: dto.created_at,
  };
}

function mapStudent(dto: ApiStudentDto): Student {
  return {
    id: dto.id,
    usn: dto.usn,
    name: dto.name,
    email: dto.email,
    department: dto.department,
    semester: dto.semester,
    section: dto.section ?? "A",
    classesAttended: dto.classes_attended,
    totalClasses: dto.total_classes,
    attendancePercentage: dto.attendance_percentage,
    severity: dto.severity,
    createdAt: dto.created_at,
  };
}

function mapAttendance(dto: ApiAttendanceDto): AttendanceRecord {
  return {
    id: dto.id,
    studentId: dto.student_id,
    studentName: dto.student_name,
    studentUsn: dto.student_usn,
    department: dto.department,
    semester: dto.semester,
    section: dto.section ?? "A",
    subject: dto.subject,
    totalClasses: dto.total_classes,
    classesAttended: dto.classes_attended,
    attendancePercentage: dto.attendance_percentage,
    updatedAt: dto.updated_at,
  };
}

function mapAlert(dto: ApiAlertDto): AlertRecord {
  return {
    id: dto.id,
    studentId: dto.student_id,
    studentName: dto.student_name,
    studentUsn: dto.student_usn,
    department: dto.department,
    semester: dto.semester,
    attendancePercentage: dto.attendance_percentage,
    previousSeverity: dto.previous_severity ?? null,
    severity: dto.severity,
    triggeredRuleId: dto.triggered_rule_id,
    message: dto.message,
    createdAt: dto.created_at,
    status: dto.status,
  };
}

function mapAlertSummary(dto: ApiAlertSummaryDto): AlertSummary {
  return {
    totalAlerts: dto.total_alerts,
    activeAlerts: dto.active_alerts,
    acknowledgedAlerts: dto.acknowledged_alerts,
    resolvedAlerts: dto.resolved_alerts,
    archivedAlerts: dto.archived_alerts ?? 0,
    safeCount: dto.safe_count,
    warningCount: dto.warning_count,
    criticalCount: dto.critical_count,
  };
}

function mapRuleSettings(dto: ApiAlertRuleDto): AlertRuleSettings {
  return {
    id: dto.id,
    minimumAttendancePercentage: dto.safe_threshold,
    warningThreshold: dto.warning_threshold,
    criticalThreshold: dto.critical_threshold,
    enabled: dto.enabled,
    updatedAt: dto.updated_at,
  };
}

function mapStudentReport(dto: ApiStudentReportDto): StudentReportRow {
  return {
    studentId: dto.student_id,
    usn: dto.usn,
    name: dto.name,
    department: dto.department,
    semester: dto.semester,
    email: dto.email,
    classesAttended: dto.classes_attended,
    totalClasses: dto.total_classes,
    attendancePercentage: dto.attendance_percentage,
    severity: dto.severity,
    subjectCount: dto.subject_count,
  };
}

function mapDepartmentReport(dto: ApiDepartmentReportDto): DepartmentMetric {
  return {
    department: dto.department,
    studentCount: dto.total_students,
    averageAttendance: dto.average_attendance,
    safeCount: dto.safe_count,
    warningCount: dto.warning_count,
    criticalCount: dto.critical_count,
  };
}

function mapAttendanceSession(
  dto: ApiAttendanceSessionDto
): AttendanceSessionSummary {
  return {
    id: dto.id,
    department: dto.department,
    semester: dto.semester,
    section: dto.section,
    subject: dto.subject,
    attendanceDate: dto.attendance_date,
    facultyId: dto.faculty_id,
    facultyName: dto.faculty_name,
    totalStudents: dto.total_students,
    presentCount: dto.present_count,
    absentCount: dto.absent_count,
    attendanceRate: dto.attendance_rate,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

function mapStudentAttendanceRecord(
  dto: ApiStudentAttendanceRecordDto
): StudentAttendanceRecord {
  return {
    id: dto.id,
    sessionId: dto.session_id,
    studentId: dto.student_id,
    studentName: dto.student_name,
    studentUsn: dto.student_usn,
    department: dto.department,
    semester: dto.semester,
    section: dto.section,
    status: dto.status,
    classesAttended: dto.classes_attended,
    totalClasses: dto.total_classes,
    attendancePercentage: dto.attendance_percentage,
    severity: dto.severity,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

function mapBulkAttendanceResult(
  dto: ApiBulkAttendanceDto
): BulkAttendanceResult {
  return {
    session: mapAttendanceSession(dto.session),
    records: dto.records.map(mapStudentAttendanceRecord),
    alertsEvaluated: dto.alerts_evaluated,
    alertsCreated: dto.alerts_created,
    alertsTransitioned: dto.alerts_transitioned,
    alertsResolved: dto.alerts_resolved,
    message: dto.message,
  };
}

export type CsvReportType = "overall" | "student" | "department" | "low_attendance";

export const restAttendanceApi = {
  async getDashboardSummary(signal?: AbortSignal): Promise<DashboardSummary> {
    const dto = await apiGet<ApiDashboardSummaryDto>("/dashboard/summary", signal);
    return {
      totalStudents: dto.total_students,
      averageAttendance: dto.average_attendance,
      safeCount: dto.safe_count,
      warningCount: dto.warning_count,
      criticalCount: dto.critical_count,
      recentAlerts: dto.recent_alerts.map(mapAlert),
    };
  },

  async listStudents(
    params?: {
      search?: string;
      department?: string;
      semester?: number;
      section?: string;
    },
    signal?: AbortSignal
  ): Promise<Student[]> {
    const query = new URLSearchParams();
    if (params?.search?.trim()) query.set("search", params.search.trim());
    if (params?.department && params.department !== "ALL") {
      query.set("department", params.department);
    }
    if (params?.semester) query.set("semester", String(params.semester));
    if (params?.section && params.section !== "ALL") {
      query.set("section", params.section);
    }
    const qs = query.toString();
    const list = await apiGet<ApiStudentDto[]>(
      `/students${qs ? `?${qs}` : ""}`,
      signal
    );
    return list.map(mapStudent);
  },

  async createStudent(payload: StudentFormPayload): Promise<Student> {
    const dto = await apiPost<ApiStudentDto>("/students", {
      usn: payload.usn,
      name: payload.name,
      email: payload.email,
      department: payload.department,
      semester: payload.semester,
      ...(payload.section ? { section: payload.section } : {}),
    });
    return mapStudent(dto);
  },

  async updateStudent(id: number, payload: StudentFormPayload): Promise<Student> {
    const dto = await apiPut<ApiStudentDto>(`/students/${id}`, {
      usn: payload.usn,
      name: payload.name,
      email: payload.email,
      department: payload.department,
      semester: payload.semester,
      ...(payload.section ? { section: payload.section } : {}),
    });
    return mapStudent(dto);
  },

  deleteStudent(id: number): Promise<void> {
    return apiDelete<void>(`/students/${id}`);
  },

  async listAttendance(
    params?: { studentId?: number; subject?: string; department?: string },
    signal?: AbortSignal
  ): Promise<AttendanceRecord[]> {
    const query = new URLSearchParams();
    if (params?.studentId) query.set("student_id", String(params.studentId));
    if (params?.subject?.trim()) query.set("subject", params.subject.trim());
    if (params?.department && params.department !== "ALL") {
      query.set("department", params.department);
    }
    const qs = query.toString();
    const list = await apiGet<ApiAttendanceDto[]>(
      `/attendance${qs ? `?${qs}` : ""}`,
      signal
    );
    return list.map(mapAttendance);
  },

  async listStudentAttendance(
    studentId: number,
    signal?: AbortSignal
  ): Promise<AttendanceRecord[]> {
    const list = await apiGet<ApiAttendanceDto[]>(
      `/attendance/student/${studentId}`,
      signal
    );
    return list.map(mapAttendance);
  },

  async createAttendance(
    payload: AttendanceEntryPayload
  ): Promise<AttendanceRecord> {
    const dto = await apiPost<ApiAttendanceDto>("/attendance", {
      student_id: payload.studentId,
      subject: payload.subject,
      total_classes: payload.totalClasses,
      classes_attended: payload.classesAttended,
    });
    return mapAttendance(dto);
  },

  async updateAttendance(
    id: number,
    payload: AttendanceUpdatePayload
  ): Promise<AttendanceRecord> {
    const body: Record<string, unknown> = {};
    if (payload.studentId !== undefined) body.student_id = payload.studentId;
    if (payload.subject !== undefined) body.subject = payload.subject;
    if (payload.totalClasses !== undefined) body.total_classes = payload.totalClasses;
    if (payload.classesAttended !== undefined) {
      body.classes_attended = payload.classesAttended;
    }
    const dto = await apiPut<ApiAttendanceDto>(`/attendance/${id}`, body);
    return mapAttendance(dto);
  },

  deleteAttendance(id: number): Promise<void> {
    return apiDelete<void>(`/attendance/${id}`);
  },

  async getAttendanceOptions(signal?: AbortSignal): Promise<AttendanceOptions> {
    const dto = await apiGet<{
      departments: string[];
      semesters: number[];
      sections: string[];
      subjects: string[];
      subjects_by_department: Record<string, string[]>;
      semesters_by_department: Record<string, number[]>;
      sections_by_class: Record<string, string[]>;
    }>("/attendance/options", signal);
    return {
      departments: dto.departments,
      semesters: dto.semesters,
      sections: dto.sections,
      subjects: dto.subjects,
      subjectsByDepartment: dto.subjects_by_department,
      semestersByDepartment: dto.semesters_by_department,
      sectionsByClass: dto.sections_by_class,
    };
  },

  async submitBulkAttendance(
    payload: BulkAttendancePayload
  ): Promise<BulkAttendanceResult> {
    const dto = await apiPost<ApiBulkAttendanceDto>("/attendance/bulk", {
      department: payload.department,
      semester: payload.semester,
      section: payload.section,
      subject: payload.subject,
      attendance_date: payload.attendanceDate,
      records: payload.records.map((r) => ({
        student_id: r.studentId,
        status: r.status,
      })),
    });
    return mapBulkAttendanceResult(dto);
  },

  async listAttendanceSessions(
    params?: {
      department?: string;
      semester?: number;
      section?: string;
      subject?: string;
      attendanceDate?: string;
    },
    signal?: AbortSignal
  ): Promise<AttendanceSessionSummary[]> {
    const query = new URLSearchParams();
    if (params?.department && params.department !== "ALL") {
      query.set("department", params.department);
    }
    if (params?.semester) query.set("semester", String(params.semester));
    if (params?.section && params.section !== "ALL") {
      query.set("section", params.section);
    }
    if (params?.subject && params.subject !== "ALL") {
      query.set("subject", params.subject);
    }
    if (params?.attendanceDate) {
      query.set("attendance_date", params.attendanceDate);
    }
    const qs = query.toString();
    const list = await apiGet<ApiAttendanceSessionDto[]>(
      `/attendance/sessions${qs ? `?${qs}` : ""}`,
      signal
    );
    return list.map(mapAttendanceSession);
  },

  async getAttendanceSessionDetail(
    sessionId: number,
    signal?: AbortSignal
  ): Promise<AttendanceSessionDetail> {
    const dto = await apiGet<{
      session: ApiAttendanceSessionDto;
      records: ApiStudentAttendanceRecordDto[];
    }>(`/attendance/sessions/${sessionId}`, signal);
    return {
      session: mapAttendanceSession(dto.session),
      records: dto.records.map(mapStudentAttendanceRecord),
    };
  },

  async updateAttendanceSession(
    sessionId: number,
    records: BulkAttendanceRecordInput[]
  ): Promise<BulkAttendanceResult> {
    const dto = await apiPut<ApiBulkAttendanceDto>(
      `/attendance/sessions/${sessionId}`,
      {
        records: records.map((r) => ({
          student_id: r.studentId,
          status: r.status,
        })),
      }
    );
    return mapBulkAttendanceResult(dto);
  },

  async listMyStudentSessions(
    signal?: AbortSignal
  ): Promise<StudentSessionHistoryItem[]> {
    const list = await apiGet<
      Array<{
        id: number;
        session_id: number;
        subject: string;
        attendance_date: string;
        department: string;
        semester: number;
        section: string;
        status: AttendanceMarkStatus;
        faculty_name: string;
        updated_at: string;
      }>
    >("/student/me/sessions", signal);
    return list.map((item) => ({
      id: item.id,
      sessionId: item.session_id,
      subject: item.subject,
      attendanceDate: item.attendance_date,
      department: item.department,
      semester: item.semester,
      section: item.section,
      status: item.status,
      facultyName: item.faculty_name,
      updatedAt: item.updated_at,
    }));
  },

  async listAlerts(
    params?: {
      severity?: string;
      status?: string;
      department?: string;
      studentId?: number;
      search?: string;
    },
    signal?: AbortSignal
  ): Promise<AlertRecord[]> {
    const query = new URLSearchParams();
    if (params?.severity && params.severity !== "ALL") {
      query.set("severity", params.severity);
    }
    if (params?.status && params.status !== "ALL") {
      query.set("status", params.status);
    }
    if (params?.department && params.department !== "ALL") {
      query.set("department", params.department);
    }
    if (params?.studentId) query.set("student_id", String(params.studentId));
    if (params?.search?.trim()) query.set("search", params.search.trim());
    const qs = query.toString();
    const list = await apiGet<ApiAlertDto[]>(
      `/alerts${qs ? `?${qs}` : ""}`,
      signal
    );
    return list.map(mapAlert);
  },

  async getAlertSummary(signal?: AbortSignal): Promise<AlertSummary> {
    const dto = await apiGet<ApiAlertSummaryDto>("/alerts/summary", signal);
    return mapAlertSummary(dto);
  },

  async evaluateAllAlerts(): Promise<BatchEvaluationResult> {
    const dto = await apiPost<ApiBatchEvaluationDto, Record<string, never>>(
      "/alerts/evaluate-all",
      {}
    );
    return {
      evaluatedStudents: dto.evaluated_students,
      alertsCreated: dto.alerts_created,
      alertsTransitioned: dto.alerts_transitioned,
      alertsResolved: dto.alerts_resolved,
      unchangedStudents: dto.unchanged_students,
    };
  },

  async getSettings(signal?: AbortSignal): Promise<AlertRuleSettings> {
    const dto = await apiGet<ApiAlertRuleDto>("/settings/rules", signal);
    return mapRuleSettings(dto);
  },

  async updateSettings(
    payload: AlertRuleUpdatePayload
  ): Promise<AlertRuleSettings> {
    const dto = await apiPut<ApiAlertRuleDto>("/settings/rules", {
      safe_threshold: payload.minimumAttendancePercentage,
      warning_threshold: payload.warningThreshold,
      critical_threshold: payload.criticalThreshold,
      enabled: payload.enabled,
    });
    return mapRuleSettings(dto);
  },

  async getStudentReport(signal?: AbortSignal): Promise<StudentReportRow[]> {
    const list = await apiGet<ApiStudentReportDto[]>("/reports/students", signal);
    return list.map(mapStudentReport);
  },

  async getDepartmentReport(signal?: AbortSignal): Promise<DepartmentMetric[]> {
    const list = await apiGet<ApiDepartmentReportDto[]>(
      "/reports/departments",
      signal
    );
    return list.map(mapDepartmentReport);
  },

  async getLowAttendanceReport(
    signal?: AbortSignal
  ): Promise<LowAttendanceReportRow[]> {
    const list = await apiGet<ApiLowAttendanceReportDto[]>(
      "/reports/low-attendance",
      signal
    );
    return list.map((dto) => ({
      ...mapStudentReport(dto),
      shortfallPercentage: dto.shortfall_percentage,
    }));
  },

  getCsvReportUrl(reportType: CsvReportType): string {
    return `${getApiBaseUrl()}/reports/export?type=${encodeURIComponent(reportType)}`;
  },

  exportReportCsv(reportType: CsvReportType): Promise<string> {
    return apiDownloadBlob(
      `/reports/export?type=${encodeURIComponent(reportType)}`,
      `${reportType}-attendance-report.csv`
    );
  },

  async loginStudent(payload: {
    identifier: string;
    password: string;
    rememberMe: boolean;
  }): Promise<AuthSessionResponse> {
    const dto = await apiPost<ApiAuthSessionDto>("/auth/student/login", {
      identifier: payload.identifier,
      password: payload.password,
      remember_me: payload.rememberMe,
    });
    return {
      accessToken: dto.access_token,
      tokenType: dto.token_type,
      expiresAt: dto.expires_at,
      user: mapUser(dto.user),
    };
  },

  async loginFaculty(payload: {
    identifier: string;
    password: string;
    rememberMe: boolean;
  }): Promise<AuthSessionResponse> {
    const dto = await apiPost<ApiAuthSessionDto>("/auth/faculty/login", {
      identifier: payload.identifier,
      password: payload.password,
      remember_me: payload.rememberMe,
    });
    return {
      accessToken: dto.access_token,
      tokenType: dto.token_type,
      expiresAt: dto.expires_at,
      user: mapUser(dto.user),
    };
  },

  async getMe(signal?: AbortSignal): Promise<AuthUser> {
    const dto = await apiGet<ApiUserDto>("/auth/me", signal);
    return mapUser(dto);
  },

  logout(): Promise<void> {
    return apiPost<void, Record<string, never>>("/auth/logout", {});
  },

  async getSetupStatus(): Promise<boolean> {
    const res = await apiGet<{ needs_initial_faculty_setup: boolean }>(
      "/auth/setup-status"
    );
    return res.needs_initial_faculty_setup;
  },

  async setupInitialFaculty(payload: {
    username: string;
    email: string;
    fullName: string;
    password: string;
  }): Promise<AuthUser> {
    const dto = await apiPost<ApiUserDto>("/auth/setup", {
      username: payload.username,
      email: payload.email,
      full_name: payload.fullName,
      password: payload.password,
    });
    return mapUser(dto);
  },

  async listUsers(): Promise<AuthUser[]> {
    const list = await apiGet<ApiUserDto[]>("/auth/users");
    return list.map(mapUser);
  },

  async createFacultyAccount(payload: {
    username: string;
    email: string;
    fullName: string;
    password: string;
  }): Promise<AuthUser> {
    const dto = await apiPost<ApiUserDto>("/auth/users/faculty", {
      username: payload.username,
      email: payload.email,
      full_name: payload.fullName,
      password: payload.password,
    });
    return mapUser(dto);
  },

  async createStudentAccount(payload: {
    studentId: number;
    username?: string;
    email?: string;
    password: string;
  }): Promise<AuthUser> {
    const dto = await apiPost<ApiUserDto>("/auth/users/student", {
      student_id: payload.studentId,
      ...(payload.username?.trim() ? { username: payload.username.trim() } : {}),
      ...(payload.email?.trim() ? { email: payload.email.trim() } : {}),
      password: payload.password,
    });
    return mapUser(dto);
  },

  async updateUserStatus(userId: number, isActive: boolean): Promise<AuthUser> {
    const dto = await apiPatch<ApiUserDto>(`/auth/users/${userId}/status`, {
      is_active: isActive,
    });
    return mapUser(dto);
  },

  async getStudentPortalDashboard(
    signal?: AbortSignal
  ): Promise<StudentPortalDashboard> {
    const dto = await apiGet<ApiStudentPortalDashboardDto>(
      "/student/me/dashboard",
      signal
    );
    return {
      studentId: dto.student_id,
      usn: dto.usn,
      name: dto.name,
      email: dto.email,
      department: dto.department,
      semester: dto.semester,
      classesAttended: dto.classes_attended,
      totalClasses: dto.total_classes,
      attendancePercentage: dto.attendance_percentage,
      severity: dto.severity,
      subjectAttendance: dto.subject_attendance.map(mapAttendance),
      alerts: dto.alerts.map(mapAlert),
      improvement: {
        safeThreshold: dto.improvement.safe_threshold,
        warningThreshold: dto.improvement.warning_threshold,
        criticalThreshold: dto.improvement.critical_threshold,
        isMeetingSafeThreshold: dto.improvement.is_meeting_safe_threshold,
        classesNeededForSafe: dto.improvement.classes_needed_for_safe,
        classesNeededForNonCritical:
          dto.improvement.classes_needed_for_non_critical,
        guidanceMessage: dto.improvement.guidance_message,
      },
    };
  },

  exportMyStudentReportCsv(): Promise<string> {
    return apiDownloadBlob(
      "/student/me/report/export",
      "my-attendance-report.csv"
    );
  },
};
