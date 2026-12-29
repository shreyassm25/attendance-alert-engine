import { useEffect, useState, type FormEvent } from "react";
import { RotateCcw, Save, ShieldCheck } from "lucide-react";
import { PageTransition } from "../components/common/MotionPrimitives";
import { ErrorBanner, LoadingState } from "../components/common/StateViews";
import { StatusBadge } from "../components/common/StatusBadge";
import { useAppData } from "../context/AppDataContext";
import { useToast } from "../context/ToastContext";

export function SettingsPage() {
  const {
    settings,
    isLoading,
    error,
    clearError,
    refreshAll,
    updateSettings,
    resetSettings,
  } = useAppData();
  const { showToast } = useToast();

  const [minimumAttendance, setMinimumAttendance] = useState(
    String(settings.minimumAttendancePercentage)
  );
  const [warningThreshold, setWarningThreshold] = useState(
    String(settings.warningThreshold)
  );
  const [criticalThreshold, setCriticalThreshold] = useState(
    String(settings.criticalThreshold)
  );
  const [enabled, setEnabled] = useState<boolean>(settings.enabled);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setMinimumAttendance(String(settings.minimumAttendancePercentage));
    setWarningThreshold(String(settings.warningThreshold));
    setCriticalThreshold(String(settings.criticalThreshold));
    setEnabled(settings.enabled);
  }, [settings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavedMessage(null);

    const minVal = Number(minimumAttendance);
    const warnVal = Number(warningThreshold);
    const critVal = Number(criticalThreshold);

    if (
      Number.isNaN(minVal) ||
      Number.isNaN(warnVal) ||
      Number.isNaN(critVal)
    ) {
      setFormError("All thresholds must be valid numbers.");
      return;
    }
    if (minVal <= 0 || minVal > 100) {
      setFormError("Minimum attendance percentage must be between 1 and 100.");
      return;
    }
    if (warnVal < 0 || critVal < 0) {
      setFormError("Thresholds cannot be negative.");
      return;
    }
    if (warnVal <= 0 || warnVal >= minVal) {
      setFormError(
        "Warning threshold must be greater than 0 and strictly lower than the safe threshold."
      );
      return;
    }
    if (critVal >= warnVal) {
      setFormError(
        "Critical threshold must be strictly lower than the warning threshold."
      );
      return;
    }

    setIsSaving(true);
    const result = await updateSettings({
      minimumAttendancePercentage: minVal,
      warningThreshold: warnVal,
      criticalThreshold: critVal,
      enabled,
    });
    setIsSaving(false);

    if (!result.ok) {
      setFormError(result.error ?? "Invalid threshold configuration.");
      return;
    }

    const msg =
      "Alert rule thresholds saved to SQLite and applied across student summaries.";
    setSavedMessage(msg);
    showToast({
      tone: "success",
      title: "Alert Rules Updated",
      description: `Safe ≥ ${minVal}% · Warning ${warnVal}% · Critical < ${critVal}%`,
    });
  };

  const handleReset = async () => {
    setFormError(null);
    setSavedMessage(null);
    setIsSaving(true);
    const result = await resetSettings();
    setIsSaving(false);
    if (!result.ok) {
      setFormError(result.error ?? "Unable to restore default rules.");
      return;
    }
    const msg =
      "Restored default rules in SQLite (Safe ≥ 75%, Warning 70% / Band ≥ 65%, Critical < 65%).";
    setSavedMessage(msg);
    showToast({
      tone: "info",
      title: "Default Rules Restored",
      description: "Thresholds reset to 75% / 70% / 65%.",
    });
  };

  if (isLoading) {
    return <LoadingState label="Loading rule engine settings..." />;
  }

  return (
    <PageTransition>
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void refreshAll()}
          onDismiss={clearError}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Configuration Form */}
        <section className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-6 shadow-lg">
            <div className="border-b border-slate-800 pb-4">
              <h2 className="font-display text-base font-bold text-white">
                Threshold Configuration
              </h2>
              <p className="text-xs text-slate-400">
                Modify institutional attendance rules persisted in SQLite
              </p>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-5">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
                >
                  {formError}
                </div>
              )}

              {savedMessage && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-300"
                >
                  {savedMessage}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Minimum Attendance Percentage (SAFE ≥ %)
                </label>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Students at or above this percentage satisfy Rule R001 (SAFE).
                </p>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  max={100}
                  value={minimumAttendance}
                  onChange={(e) => setMinimumAttendance(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Warning Threshold (WARNING %)
                </label>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Advisory warning reference point (strictly between Critical and Safe).
                </p>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  max={99}
                  value={warningThreshold}
                  onChange={(e) => setWarningThreshold(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Critical Threshold (CRITICAL &lt; %)
                </label>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Students strictly below this percentage trigger Rule R003 (CRITICAL).
                </p>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={98}
                  value={criticalThreshold}
                  onChange={(e) => setCriticalThreshold(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-800 bg-[#10172A] px-3.5 py-3 text-xs font-medium text-slate-200">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-[#151E32] text-[#4F8CFF] focus:ring-[#4F8CFF]"
                />
                <span>Enable automatic rule-based alert evaluation</span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#10172A] px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Defaults
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#4F8CFF] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#4F8CFF]/20 transition hover:bg-[#3B76E8] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {isSaving ? "Saving..." : "Save Rule Settings"}
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Active Rules Preview */}
        <section className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-6 shadow-lg space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4F8CFF]/30 bg-[#4F8CFF]/15 text-[#4F8CFF]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Active Engine Rules
                </h2>
                <p className="text-xs text-slate-400">
                  Live classification rules R001–R003
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-300">
                      R001
                    </span>
                    <StatusBadge severity="SAFE" size="md" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-emerald-300">
                    Attendance ≥ {settings.minimumAttendancePercentage}%
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-300">
                  Student satisfies institutional attendance criteria. Resolves active shortage warnings.
                </p>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-amber-300">
                      R002
                    </span>
                    <StatusBadge severity="WARNING" size="md" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-amber-300">
                    {settings.criticalThreshold}% ≤ Attendance &lt;{" "}
                    {settings.minimumAttendancePercentage}%
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-300">
                  Student is in the warning band (advisory threshold{" "}
                  {settings.warningThreshold}%). Generates an early shortage advisory.
                </p>
              </div>

              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-rose-300">
                      R003
                    </span>
                    <StatusBadge severity="CRITICAL" size="md" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-rose-300">
                    Attendance &lt; {settings.criticalThreshold}%
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-300">
                  Critical shortage detected. Immediate faculty counseling and guardian notification required.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PageTransition>
  );
}
