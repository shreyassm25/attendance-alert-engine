import type { ReactNode } from "react";
import { motion } from "framer-motion";
import type { AlertSeverity } from "../../types";

export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {children}
    </motion.div>
  );
}

interface CircularProgressRingProps {
  percentage: number;
  severity: AlertSeverity;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

const RING_COLORS: Record<AlertSeverity, { stroke: string; text: string }> = {
  SAFE: { stroke: "#10B981", text: "text-emerald-400" },
  WARNING: { stroke: "#F59E0B", text: "text-amber-400" },
  CRITICAL: { stroke: "#F43F5E", text: "text-rose-400" },
};

export function CircularProgressRing({
  percentage,
  severity,
  size = 168,
  strokeWidth = 12,
  label = "Overall Rate",
}: CircularProgressRingProps) {
  const clamped = Math.min(100, Math.max(0, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const palette = RING_COLORS[severity];

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={palette.stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`font-display text-3xl font-extrabold tracking-tight ${palette.text}`}>
          {clamped.toFixed(1)}%
        </span>
        <span className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
          {label}
        </span>
      </div>
    </div>
  );
}
