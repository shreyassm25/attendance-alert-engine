import type { AlertSeverity } from "../../types";

interface StatusBadgeProps {
  severity: AlertSeverity;
  size?: "sm" | "md";
}

const SEVERITY_STYLES: Record<AlertSeverity, string> = {
  SAFE: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30",
  WARNING: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30",
  CRITICAL: "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/35",
};

const DOT_STYLES: Record<AlertSeverity, string> = {
  SAFE: "bg-emerald-400",
  WARNING: "bg-amber-400",
  CRITICAL: "bg-rose-400",
};

export function StatusBadge({ severity, size = "sm" }: StatusBadgeProps) {
  const sizeClass =
    size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-[11px]";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold tracking-wide ${sizeClass} ${SEVERITY_STYLES[severity]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[severity]}`} />
      {severity}
    </span>
  );
}
