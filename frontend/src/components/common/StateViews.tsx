import { AlertCircle, Inbox, RefreshCw, type LucideIcon } from "lucide-react";

export function LoadingState({
  label = "Loading attendance intelligence...",
}: {
  label?: string;
}) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-2xl border border-slate-800/80 bg-[#151E32] p-5"
          >
            <div className="h-3 w-24 rounded bg-slate-700/60" />
            <div className="mt-4 h-7 w-20 rounded bg-slate-700/60" />
            <div className="mt-4 h-2.5 w-32 rounded bg-slate-800" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center rounded-2xl border border-slate-800/80 bg-[#151E32] py-14 text-sm text-slate-400">
        <RefreshCw className="mr-2.5 h-4 w-4 animate-spin text-[#4F8CFF]" />
        {label}
      </div>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700/80 bg-[#151E32]/60 px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-700/70 bg-[#10172A] text-slate-400">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-3.5 text-sm font-semibold text-slate-100">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-400">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-xl bg-[#4F8CFF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#3B76E8]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}

export function ErrorBanner({ message, onRetry, onDismiss }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
        <span className="text-xs font-medium">{message}</span>
      </div>
      <div className="flex items-center gap-2">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-rose-500"
          >
            Retry
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg px-2 py-1 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
