import type { LucideIcon } from "lucide-react";

type AccentTone = "blue" | "violet" | "slate" | "green" | "amber" | "red";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle: string;
  icon: LucideIcon;
  tone?: AccentTone;
  onClick?: () => void;
}

const TONE_MAP: Record<
  AccentTone,
  { iconBg: string; iconText: string; ring: string; bar: string }
> = {
  blue: {
    iconBg: "bg-[#4F8CFF]/15 border border-[#4F8CFF]/25",
    iconText: "text-[#4F8CFF]",
    ring: "hover:border-[#4F8CFF]/50",
    bar: "bg-[#4F8CFF]",
  },
  violet: {
    iconBg: "bg-[#8B5CF6]/15 border border-[#8B5CF6]/25",
    iconText: "text-[#8B5CF6]",
    ring: "hover:border-[#8B5CF6]/50",
    bar: "bg-[#8B5CF6]",
  },
  slate: {
    iconBg: "bg-slate-700/40 border border-slate-600/40",
    iconText: "text-slate-300",
    ring: "hover:border-slate-500/50",
    bar: "bg-slate-400",
  },
  green: {
    iconBg: "bg-emerald-500/15 border border-emerald-500/25",
    iconText: "text-emerald-400",
    ring: "hover:border-emerald-500/50",
    bar: "bg-emerald-500",
  },
  amber: {
    iconBg: "bg-amber-500/15 border border-amber-500/25",
    iconText: "text-amber-400",
    ring: "hover:border-amber-500/50",
    bar: "bg-amber-500",
  },
  red: {
    iconBg: "bg-rose-500/15 border border-rose-500/25",
    iconText: "text-rose-400",
    ring: "hover:border-rose-500/50",
    bar: "bg-rose-500",
  },
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "blue",
  onClick,
}: StatCardProps) {
  const styles = TONE_MAP[tone];
  const interactive = Boolean(onClick);

  return (
    <div
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (interactive && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={`group relative overflow-hidden rounded-2xl border border-slate-800/80 bg-[#151E32] p-5 shadow-lg shadow-black/20 transition-all duration-200 ${
        styles.ring
      } ${interactive ? "cursor-pointer hover:-translate-y-0.5 hover:bg-[#182238]" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {title}
          </p>
          <p className="mt-2 font-display text-2xl font-bold tracking-tight text-white">
            {value}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${styles.iconBg} ${styles.iconText}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-400">{subtitle}</p>
    </div>
  );
}
