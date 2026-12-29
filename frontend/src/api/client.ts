const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";

const TOKEN_STORAGE_KEY = "attendguard_auth_token";

let unauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export function getStoredAuthToken(): string | null {
  return (
    window.localStorage.getItem(TOKEN_STORAGE_KEY) ??
    window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
  );
}

export function setStoredAuthToken(token: string, rememberMe: boolean): void {
  clearStoredAuthToken();
  if (rememberMe) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
}

export function clearStoredAuthToken(): void {
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

export class ApiClientError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
  }
}

async function parseErrorDetail(response: Response): Promise<string> {
  let detail = `Request failed with status ${response.status}`;
  try {
    const data = (await response.json()) as {
      detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
    };
    if (typeof data.detail === "string" && data.detail.trim()) {
      detail = data.detail;
    } else if (Array.isArray(data.detail) && data.detail.length > 0) {
      detail = data.detail
        .map((item) => {
          const msg = item.msg ?? "Invalid input";
          return msg.replace(/^Value error,\s*/i, "");
        })
        .join("; ");
    }
  } catch {
    // Fallback to HTTP status message when response body is not JSON.
  }
  return detail;
}

function buildAuthHeaders(extra?: HeadersInit): HeadersInit {
  const token = getStoredAuthToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra ?? {}),
  };
}

export async function apiRequest<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: buildAuthHeaders(options?.headers),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiClientError(
      "Unable to reach the backend API server. Verify FastAPI is running on port 8000.",
      0
    );
  }

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    if (
      response.status === 401 &&
      !endpoint.startsWith("/auth/student/login") &&
      !endpoint.startsWith("/auth/faculty/login")
    ) {
      clearStoredAuthToken();
      unauthorizedHandler?.();
    }
    throw new ApiClientError(detail, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function apiGet<T>(endpoint: string, signal?: AbortSignal): Promise<T> {
  return apiRequest<T>(endpoint, { method: "GET", signal });
}

export function apiPost<T, B = unknown>(endpoint: string, body: B): Promise<T> {
  return apiRequest<T>(endpoint, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function apiPut<T, B = unknown>(endpoint: string, body: B): Promise<T> {
  return apiRequest<T>(endpoint, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function apiPatch<T, B = unknown>(endpoint: string, body: B): Promise<T> {
  return apiRequest<T>(endpoint, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function apiDelete<T = void>(endpoint: string): Promise<T> {
  return apiRequest<T>(endpoint, { method: "DELETE" });
}

export async function apiDownloadBlob(
  endpoint: string,
  fallbackFilename: string
): Promise<string> {
  const token = getStoredAuthToken();
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new ApiClientError(
      "Unable to reach the backend API server for CSV export.",
      0
    );
  }

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    if (response.status === 401) {
      clearStoredAuthToken();
      unauthorizedHandler?.();
    }
    throw new ApiClientError(detail, response.status);
  }

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] ?? fallbackFilename;

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return filename;
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}
