import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { restAttendanceApi } from "../api/attendanceApi";
import {
  ApiClientError,
  clearStoredAuthToken,
  getStoredAuthToken,
  registerUnauthorizedHandler,
  setStoredAuthToken,
} from "../api/client";
import type { ApiActionResult, AuthUser } from "../types";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthLoading: boolean;
  loginStudent: (payload: {
    identifier: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<ApiActionResult<AuthUser>>;
  loginFaculty: (payload: {
    identifier: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<ApiActionResult<AuthUser>>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function extractAuthError(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null);
    });
  }, []);

  const refreshMe = useCallback(async () => {
    const token = getStoredAuthToken();
    if (!token) {
      setUser(null);
      setIsAuthLoading(false);
      return;
    }

    try {
      const me = await restAttendanceApi.getMe();
      setUser(me);
    } catch {
      clearStoredAuthToken();
      setUser(null);
    } finally {
      setIsAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const loginStudent = useCallback(
    async (payload: {
      identifier: string;
      password: string;
      rememberMe: boolean;
    }): Promise<ApiActionResult<AuthUser>> => {
      try {
        const session = await restAttendanceApi.loginStudent(payload);
        setStoredAuthToken(session.accessToken, payload.rememberMe);
        setUser(session.user);
        return { ok: true, data: session.user };
      } catch (err) {
        return {
          ok: false,
          error: extractAuthError(err, "Unable to sign in to Student Portal."),
        };
      }
    },
    []
  );

  const loginFaculty = useCallback(
    async (payload: {
      identifier: string;
      password: string;
      rememberMe: boolean;
    }): Promise<ApiActionResult<AuthUser>> => {
      try {
        const session = await restAttendanceApi.loginFaculty(payload);
        setStoredAuthToken(session.accessToken, payload.rememberMe);
        setUser(session.user);
        return { ok: true, data: session.user };
      } catch (err) {
        return {
          ok: false,
          error: extractAuthError(err, "Unable to sign in to Faculty Portal."),
        };
      }
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      if (getStoredAuthToken()) {
        await restAttendanceApi.logout();
      }
    } catch {
      // Clear client state even if session was already expired or revoked
    } finally {
      clearStoredAuthToken();
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthLoading,
        loginStudent,
        loginFaculty,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
