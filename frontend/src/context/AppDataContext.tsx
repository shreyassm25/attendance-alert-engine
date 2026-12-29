import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { restAttendanceApi } from "../api/attendanceApi";
import { ApiClientError } from "../api/client";
import { useAuth } from "./AuthContext";
import type {
  AlertRecord,
  AlertRuleSettings,
  AlertRuleUpdatePayload,
  AlertSummary,
  ApiActionResult,
  AttendanceEntryPayload,
  AttendanceOptions,
  AttendanceRecord,
  AttendanceSessionSummary,
  AttendanceUpdatePayload,
  BatchEvaluationResult,
  BulkAttendancePayload,
  BulkAttendanceRecordInput,
  BulkAttendanceResult,
  DashboardSummary,
  DepartmentMetric,
  LowAttendanceReportRow,
  Student,
  StudentFormPayload,
  StudentReportRow,
} from "../types";

interface AppDataContextValue {
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  attendanceSessions: AttendanceSessionSummary[];
  attendanceOptions: AttendanceOptions;
  alerts: AlertRecord[];
  alertSummary: AlertSummary;
  settings: AlertRuleSettings;
  dashboardSummary: DashboardSummary;
  departmentMetrics: DepartmentMetric[];
  studentReports: StudentReportRow[];
  lowAttendanceReports: LowAttendanceReportRow[];
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  clearError: () => void;
  refreshAll: () => Promise<void>;
  fetchFilteredStudents: (params: {
    search?: string;
    department?: string;
    semester?: number;
    section?: string;
  }) => Promise<Student[]>;
  fetchFilteredAlerts: (params: {
    severity?: string;
    status?: string;
    department?: string;
    search?: string;
  }) => Promise<AlertRecord[]>;
  evaluateAllAlerts: () => Promise<ApiActionResult<BatchEvaluationResult>>;
  addStudent: (payload: StudentFormPayload) => Promise<ApiActionResult<Student>>;
  updateStudent: (
    id: number,
    payload: StudentFormPayload
  ) => Promise<ApiActionResult<Student>>;
  deleteStudent: (id: number) => Promise<ApiActionResult>;
  createAttendance: (
    payload: AttendanceEntryPayload
  ) => Promise<ApiActionResult<AttendanceRecord>>;
  updateAttendance: (
    id: number,
    payload: AttendanceUpdatePayload
  ) => Promise<ApiActionResult<AttendanceRecord>>;
  deleteAttendance: (id: number) => Promise<ApiActionResult>;
  submitBulkAttendance: (
    payload: BulkAttendancePayload
  ) => Promise<ApiActionResult<BulkAttendanceResult>>;
  updateAttendanceSession: (
    sessionId: number,
    records: BulkAttendanceRecordInput[]
  ) => Promise<ApiActionResult<BulkAttendanceResult>>;
  updateSettings: (
    payload: AlertRuleUpdatePayload
  ) => Promise<ApiActionResult<AlertRuleSettings>>;
  resetSettings: () => Promise<ApiActionResult<AlertRuleSettings>>;
}

const EMPTY_DASHBOARD_SUMMARY: DashboardSummary = {
  totalStudents: 0,
  averageAttendance: 0,
  safeCount: 0,
  warningCount: 0,
  criticalCount: 0,
  recentAlerts: [],
};

const EMPTY_ALERT_SUMMARY: AlertSummary = {
  totalAlerts: 0,
  activeAlerts: 0,
  acknowledgedAlerts: 0,
  resolvedAlerts: 0,
  archivedAlerts: 0,
  safeCount: 0,
  warningCount: 0,
  criticalCount: 0,
};

const EMPTY_ATTENDANCE_OPTIONS: AttendanceOptions = {
  departments: [],
  semesters: [],
  sections: [],
  subjects: [],
  subjectsByDepartment: {},
  semestersByDepartment: {},
  sectionsByClass: {},
};

const DEFAULT_SETTINGS_STATE: AlertRuleSettings = {
  minimumAttendancePercentage: 75,
  warningThreshold: 70,
  criticalThreshold: 65,
  enabled: true,
  updatedAt: "",
};

const AppDataContext = createContext<AppDataContextValue | undefined>(undefined);

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const { user, isAuthLoading } = useAuth();
  const [students, setStudents] = useState<Student[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSessionSummary[]>([]);
  const [attendanceOptions, setAttendanceOptions] = useState<AttendanceOptions>(
    EMPTY_ATTENDANCE_OPTIONS
  );
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [alertSummary, setAlertSummary] = useState<AlertSummary>(EMPTY_ALERT_SUMMARY);
  const [settings, setSettings] = useState<AlertRuleSettings>(DEFAULT_SETTINGS_STATE);
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummary>(
    EMPTY_DASHBOARD_SUMMARY
  );
  const [departmentMetrics, setDepartmentMetrics] = useState<DepartmentMetric[]>([]);
  const [studentReports, setStudentReports] = useState<StudentReportRow[]>([]);
  const [lowAttendanceReports, setLowAttendanceReports] = useState<
    LowAttendanceReportRow[]
  >([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);

  const loadAllData = useCallback(async (isInitial = false) => {
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    if (isInitial) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);

    try {
      const [
        summaryRes,
        studentsRes,
        attendanceRes,
        sessionsRes,
        optionsRes,
        alertsRes,
        alertSummaryRes,
        settingsRes,
        studentReportsRes,
        deptReportsRes,
        lowAttendanceRes,
      ] = await Promise.all([
        restAttendanceApi.getDashboardSummary(controller.signal),
        restAttendanceApi.listStudents(undefined, controller.signal),
        restAttendanceApi.listAttendance(undefined, controller.signal),
        restAttendanceApi.listAttendanceSessions(undefined, controller.signal),
        restAttendanceApi.getAttendanceOptions(controller.signal),
        restAttendanceApi.listAlerts(undefined, controller.signal),
        restAttendanceApi.getAlertSummary(controller.signal),
        restAttendanceApi.getSettings(controller.signal),
        restAttendanceApi.getStudentReport(controller.signal),
        restAttendanceApi.getDepartmentReport(controller.signal),
        restAttendanceApi.getLowAttendanceReport(controller.signal),
      ]);

      setDashboardSummary(summaryRes);
      setStudents(studentsRes);
      setAttendanceRecords(attendanceRes);
      setAttendanceSessions(sessionsRes);
      setAttendanceOptions(optionsRes);
      setAlerts(alertsRes);
      setAlertSummary(alertSummaryRes);
      setSettings(settingsRes);
      setStudentReports(studentReportsRes);
      setDepartmentMetrics(deptReportsRes);
      setLowAttendanceReports(lowAttendanceRes);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(
        extractErrorMessage(
          err,
          "Failed to load data from the backend API. Please try again."
        )
      );
    } finally {
      if (activeAbortRef.current === controller) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isAuthLoading) {
      return;
    }
    if (!user || user.role !== "FACULTY") {
      activeAbortRef.current?.abort();
      setStudents([]);
      setAttendanceRecords([]);
      setAttendanceSessions([]);
      setAttendanceOptions(EMPTY_ATTENDANCE_OPTIONS);
      setAlerts([]);
      setAlertSummary(EMPTY_ALERT_SUMMARY);
      setSettings(DEFAULT_SETTINGS_STATE);
      setDashboardSummary(EMPTY_DASHBOARD_SUMMARY);
      setDepartmentMetrics([]);
      setStudentReports([]);
      setLowAttendanceReports([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    void loadAllData(true);
    return () => {
      activeAbortRef.current?.abort();
    };
  }, [isAuthLoading, loadAllData, user]);

  const refreshAll = useCallback(async () => {
    await loadAllData(false);
  }, [loadAllData]);

  const clearError = useCallback(() => setError(null), []);

  const fetchFilteredStudents = useCallback(
    async (params: {
      search?: string;
      department?: string;
      semester?: number;
      section?: string;
    }): Promise<Student[]> => {
      try {
        return await restAttendanceApi.listStudents(params);
      } catch (err) {
        setError(extractErrorMessage(err, "Failed to filter student records."));
        return [];
      }
    },
    []
  );

  const fetchFilteredAlerts = useCallback(
    async (params: {
      severity?: string;
      status?: string;
      department?: string;
      search?: string;
    }): Promise<AlertRecord[]> => {
      try {
        return await restAttendanceApi.listAlerts(params);
      } catch (err) {
        setError(extractErrorMessage(err, "Failed to filter alert records."));
        return [];
      }
    },
    []
  );

  const evaluateAllAlerts = useCallback(async (): Promise<
    ApiActionResult<BatchEvaluationResult>
  > => {
    try {
      const result = await restAttendanceApi.evaluateAllAlerts();
      await refreshAll();
      return { ok: true, data: result };
    } catch (err) {
      const msg = extractErrorMessage(err, "Unable to evaluate alert rules.");
      setError(msg);
      return { ok: false, error: msg };
    }
  }, [refreshAll]);

  const addStudent = useCallback(
    async (payload: StudentFormPayload): Promise<ApiActionResult<Student>> => {
      try {
        const created = await restAttendanceApi.createStudent(payload);
        if (payload.totalClasses && payload.totalClasses > 0) {
          await restAttendanceApi.createAttendance({
            studentId: created.id,
            subject: "General",
            totalClasses: payload.totalClasses,
            classesAttended: payload.classesAttended ?? 0,
          });
        }
        await refreshAll();
        return { ok: true, data: created };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(err, "Unable to create student."),
        };
      }
    },
    [refreshAll]
  );

  const updateStudent = useCallback(
    async (
      id: number,
      payload: StudentFormPayload
    ): Promise<ApiActionResult<Student>> => {
      try {
        const updated = await restAttendanceApi.updateStudent(id, payload);
        await refreshAll();
        return { ok: true, data: updated };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(err, "Unable to update student."),
        };
      }
    },
    [refreshAll]
  );

  const deleteStudent = useCallback(
    async (id: number): Promise<ApiActionResult> => {
      try {
        await restAttendanceApi.deleteStudent(id);
        await refreshAll();
        return { ok: true };
      } catch (err) {
        const msg = extractErrorMessage(err, "Unable to delete student.");
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    [refreshAll]
  );

  const createAttendance = useCallback(
    async (
      payload: AttendanceEntryPayload
    ): Promise<ApiActionResult<AttendanceRecord>> => {
      try {
        const record = await restAttendanceApi.createAttendance(payload);
        await refreshAll();
        return { ok: true, data: record };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(err, "Unable to record attendance."),
        };
      }
    },
    [refreshAll]
  );

  const updateAttendance = useCallback(
    async (
      id: number,
      payload: AttendanceUpdatePayload
    ): Promise<ApiActionResult<AttendanceRecord>> => {
      try {
        const record = await restAttendanceApi.updateAttendance(id, payload);
        await refreshAll();
        return { ok: true, data: record };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(err, "Unable to update attendance record."),
        };
      }
    },
    [refreshAll]
  );

  const deleteAttendance = useCallback(
    async (id: number): Promise<ApiActionResult> => {
      try {
        await restAttendanceApi.deleteAttendance(id);
        await refreshAll();
        return { ok: true };
      } catch (err) {
        const msg = extractErrorMessage(err, "Unable to delete attendance record.");
        setError(msg);
        return { ok: false, error: msg };
      }
    },
    [refreshAll]
  );

  const submitBulkAttendance = useCallback(
    async (
      payload: BulkAttendancePayload
    ): Promise<ApiActionResult<BulkAttendanceResult>> => {
      try {
        const result = await restAttendanceApi.submitBulkAttendance(payload);
        await refreshAll();
        return { ok: true, data: result };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(
            err,
            "Unable to submit class attendance session."
          ),
        };
      }
    },
    [refreshAll]
  );

  const updateAttendanceSession = useCallback(
    async (
      sessionId: number,
      records: BulkAttendanceRecordInput[]
    ): Promise<ApiActionResult<BulkAttendanceResult>> => {
      try {
        const result = await restAttendanceApi.updateAttendanceSession(
          sessionId,
          records
        );
        await refreshAll();
        return { ok: true, data: result };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(
            err,
            "Unable to update attendance session."
          ),
        };
      }
    },
    [refreshAll]
  );

  const updateSettings = useCallback(
    async (
      payload: AlertRuleUpdatePayload
    ): Promise<ApiActionResult<AlertRuleSettings>> => {
      try {
        const updated = await restAttendanceApi.updateSettings(payload);
        await refreshAll();
        return { ok: true, data: updated };
      } catch (err) {
        return {
          ok: false,
          error: extractErrorMessage(err, "Unable to update rule settings."),
        };
      }
    },
    [refreshAll]
  );

  const resetSettings = useCallback(async (): Promise<
    ApiActionResult<AlertRuleSettings>
  > => {
    try {
      const reset = await restAttendanceApi.updateSettings({
        minimumAttendancePercentage: 75,
        warningThreshold: 70,
        criticalThreshold: 65,
        enabled: true,
      });
      await refreshAll();
      return { ok: true, data: reset };
    } catch (err) {
      return {
        ok: false,
        error: extractErrorMessage(err, "Unable to reset rule settings."),
      };
    }
  }, [refreshAll]);

  const value: AppDataContextValue = {
    students,
    attendanceRecords,
    attendanceSessions,
    attendanceOptions,
    alerts,
    alertSummary,
    settings,
    dashboardSummary,
    departmentMetrics,
    studentReports,
    lowAttendanceReports,
    isLoading,
    isRefreshing,
    error,
    clearError,
    refreshAll,
    fetchFilteredStudents,
    fetchFilteredAlerts,
    evaluateAllAlerts,
    addStudent,
    updateStudent,
    deleteStudent,
    createAttendance,
    updateAttendance,
    deleteAttendance,
    submitBulkAttendance,
    updateAttendanceSession,
    updateSettings,
    resetSettings,
  };

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error("useAppData must be used within AppDataProvider");
  }
  return ctx;
}
