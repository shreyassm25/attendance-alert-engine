import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  User,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export function StudentLoginPage() {
  const navigate = useNavigate();
  const { loginStudent } = useAuth();
  const { showToast } = useToast();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || !password) {
      setError("Please enter your USN or registered email and password.");
      return;
    }

    setIsSubmitting(true);
    const result = await loginStudent({
      identifier: identifier.trim(),
      password,
      rememberMe,
    });
    setIsSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? "Invalid student credentials.");
      return;
    }

    showToast({
      tone: "success",
      title: `Welcome back, ${result.data?.fullName ?? "Student"}`,
      description: "Signed in to your Student Portal.",
    });
    navigate("/student/dashboard", { replace: true });
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0B1020] px-4 py-10 text-slate-100">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="animate-aurora-slow absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full opacity-25 blur-[120px]"
          style={{ background: "radial-gradient(circle, #4F8CFF 0%, transparent 70%)" }}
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
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#4F8CFF]/30 bg-[#4F8CFF]/15 text-[#4F8CFF]">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white">
                Student Portal Login
              </h1>
              <p className="text-xs text-slate-400">
                Attendance Intelligence · Personal Academic View
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="student-identifier"
                className="block text-xs font-semibold text-slate-300"
              >
                USN or Registered Email
              </label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="student-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="1MS23CS014 or student@college.edu"
                  className="w-full rounded-xl border border-slate-700/80 bg-[#10172A] py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none focus:ring-2 focus:ring-[#4F8CFF]/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="student-password"
                className="block text-xs font-semibold text-slate-300"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="student-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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
                to="/faculty/login"
                className="text-xs font-medium text-[#7AA8FF] transition hover:text-white"
              >
                Faculty Portal →
              </Link>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4F8CFF] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#4F8CFF]/20 transition hover:bg-[#3B76E8] disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSubmitting ? "Authenticating..." : "Sign In to Student Portal"}
            </button>
          </form>

          <p className="mt-5 border-t border-slate-800 pt-4 text-center text-[11px] text-slate-500">
            Student portal credentials are provisioned by department faculty.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
