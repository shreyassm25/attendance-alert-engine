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
import type { StudentPortalDashboard } from "../types";

interface StudentDataContextValue {
  data: StudentPortalDashboard | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  clearError: () => void;
  refreshStudentData: () => Promise<void>;
}

const StudentDataContext = createContext<StudentDataContextValue | undefined>(
  undefined
);

export function StudentDataProvider({ children }: { children: ReactNode }) {
  const { user, isAuthLoading } = useAuth();
  const [data, setData] = useState<StudentPortalDashboard | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadStudentData = useCallback(async (isInitial = false) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (isInitial) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);

    try {
      const res = await restAttendanceApi.getStudentPortalDashboard(
        controller.signal
      );
      setData(res);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load your student dashboard."
      );
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user || user.role !== "STUDENT") {
      abortRef.current?.abort();
      setData(null);
      setError(null);
      setIsLoading(false);
      return;
    }

    void loadStudentData(true);
    return () => {
      abortRef.current?.abort();
    };
  }, [isAuthLoading, loadStudentData, user]);

  const refreshStudentData = useCallback(async () => {
    await loadStudentData(false);
  }, [loadStudentData]);

  const clearError = useCallback(() => setError(null), []);

  return (
    <StudentDataContext.Provider
      value={{
        data,
        isLoading,
        isRefreshing,
        error,
        clearError,
        refreshStudentData,
      }}
    >
      {children}
    </StudentDataContext.Provider>
  );
}

export function useStudentData(): StudentDataContextValue {
  const ctx = useContext(StudentDataContext);
  if (!ctx) {
    throw new Error("useStudentData must be used within StudentDataProvider");
  }
  return ctx;
}
