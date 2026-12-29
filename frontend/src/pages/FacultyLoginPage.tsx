import { useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { restAttendanceApi } from "../api/attendanceApi";
import { ApiClientError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export function FacultyLoginPage() {
  const navigate = useNavigate();
  const { loginFaculty } = useAuth();
  const { showToast } = useToast();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [setupMode, setSetupMode] = useState(false);
  const [setupUsername, setSetupUsername] = useState("");
  const [setupEmail, setSetupEmail] = useState("");
  const [setupFullName, setSetupFullName] = useState("");
  const [setupPassword, setSetupPassword] = useState("");
  const [setupSuccess, setSetupSuccess] = useState<string | null>(null);

  useEffect(() => {
    void restAttendanceApi
      .getSetupStatus()
      .then((needed) => {
        setNeedsInitialSetup(needed);
        if (needed) setSetupMode(true);
      })
      .catch(() => {
        // Handled on form submission
      });
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSetupSuccess(null);

    if (!identifier.trim() || !password) {
      setError("Please enter your faculty email or faculty ID and password.");
      return;
    }

    setIsSubmitting(true);
    const result = await loginFaculty({
      identifier: identifier.trim(),
      password,
      rememberMe,
    });
    setIsSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? "Invalid faculty credentials.");
      return;
    }

    showToast({
      tone: "success",
      title: `Welcome, ${result.data?.fullName ?? "Faculty"}`,
      description: "Signed in to Faculty Command Portal.",
    });
    navigate("/faculty/dashboard", { replace: true });
  };

  const handleInitialSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSetupSuccess(null);
    setIsSubmitting(true);
    try {
      const created = await restAttendanceApi.setupInitialFaculty({
        username: setupUsername.trim(),
        email: setupEmail.trim(),
        fullName: setupFullName.trim(),
        password: setupPassword,
      });
      setNeedsInitialSetup(false);
      setSetupMode(false);
      setIdentifier(created.email);
      setPassword("");
      setSetupSuccess(
        `Initial faculty account ${created.username} created. Please sign in.`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to complete initial faculty setup."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0B1020] px-4 py-10 text-slate-100">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="animate-aurora-slow absolute -bottom-24 -right-24 h-[440px] w-[440px] rounded-full opacity-25 blur-[120px]"
          style={{ background: "radial-gradient(circle, #8B5CF6 0%, transparent 70%)" }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 w-full max-w-md space-y-6"
      >
        <Link
          to="/login"
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Attendance Intelligence
        </Link>

        <div className="rounded-2xl border border-slate-800/90 bg-[#151E32]/90 p-7 shadow-2xl shadow-black/40 backdrop-blur-xl">
          <div className="flex items-center gap-3.5 border-b border-slate-800 pb-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/15 text-[#8B5CF6]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white">
                {setupMode ? "Initial Faculty Setup" : "Faculty Portal Login"}
              </h1>
              <p className="text-xs text-slate-400">
                {setupMode
                  ? "Provision the initial administrator account"
                  : "Attendance Intelligence · Administrative Console"}
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
            >
              {error}
            </div>
          )}

          {setupSuccess && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-300"
            >
              {setupSuccess}
            </div>
          )}

          {setupMode && needsInitialSetup ? (
            <form
              onSubmit={(e) => void handleInitialSetup(e)}
              className="mt-6 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Faculty ID
                </label>
                <input
                  type="text"
                  required
                  value={setupUsername}
                  onChange={(e) => setSetupUsername(e.target.value)}
                  placeholder="FAC001"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#8B5CF6] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={setupFullName}
                  onChange={(e) => setSetupFullName(e.target.value)}
                  placeholder="Dr. Anjali Rao"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#8B5CF6] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Faculty Email
                </label>
                <input
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  placeholder="faculty@college.edu"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#8B5CF6] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Password (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Strong password"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#8B5CF6] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#8B5CF6] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#8B5CF6]/20 transition hover:bg-[#7C3AED] disabled:opacity-50"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {isSubmitting ? "Creating Account..." : "Complete Initial Setup"}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleLogin(e)} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="faculty-identifier"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Faculty Email or Faculty ID
                </label>
                <div className="relative mt-1.5">
                  <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="faculty-identifier"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="faculty@college.edu or FAC001"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="faculty-password"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="faculty-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter faculty password"
                    className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] py-2.5 pl-9 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-600 bg-[#10172A] text-[#4F8CFF] focus:ring-[#4F8CFF]"
                  />
                  Remember me
                </label>
                <Link
                  to="/student/login"
                  className="text-xs font-medium text-[#7AA8FF] transition hover:text-white"
                >
                  Student Portal →
                </Link>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4F8CFF] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#4F8CFF]/20 transition hover:bg-[#3B76E8] disabled:opacity-50"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {isSubmitting ? "Authenticating..." : "Sign In to Faculty Portal"}
              </button>
            </form>
          )}

          <p className="mt-5 border-t border-slate-800 pt-4 text-center text-[11px] text-slate-500">
            Restricted administrative portal. Public registration is disabled.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
