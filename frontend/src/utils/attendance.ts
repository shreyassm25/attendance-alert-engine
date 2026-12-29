import type { AlertRuleSettings, AlertSeverity } from "../types";

/**
 * Attendance Percentage = (Classes Attended / Total Classes) * 100
 */
export function calculateAttendancePercentage(
  classesAttended: number,
  totalClasses: number
): number {
  if (totalClasses <= 0) {
    return 0;
  }
  const raw = (classesAttended / totalClasses) * 100;
  return Number(Math.min(100, Math.max(0, raw)).toFixed(2));
}

/**
 * Evaluates alert severity against active rules for live UI form previews.
 */
export function evaluateAttendanceSeverity(
  percentage: number,
  settings: Pick<
    AlertRuleSettings,
    "minimumAttendancePercentage" | "warningThreshold" | "criticalThreshold"
  >
): AlertSeverity {
  if (percentage >= settings.minimumAttendancePercentage) {
    return "SAFE";
  }
  if (percentage < settings.criticalThreshold) {
    return "CRITICAL";
  }
  return "WARNING";
}

export function formatIsoTimestamp(isoValue: string): string {
  if (!isoValue) return "—";
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) {
    return isoValue;
  }
  return parsed.toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
