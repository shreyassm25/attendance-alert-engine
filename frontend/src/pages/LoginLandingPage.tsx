import { motion } from "framer-motion";
import { ArrowRight, GraduationCap, ShieldCheck, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";

export function LoginLandingPage() {
  const navigate = useNavigate();

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#0B1020] text-slate-100">
      {/* Subtle abstract animated ambient background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="animate-aurora-slow absolute -left-32 -top-32 h-[480px] w-[480px] rounded-full opacity-25 blur-[120px]"
          style={{ background: "radial-gradient(circle, #4F8CFF 0%, transparent 70%)" }}
        />
        <div
          className="animate-aurora-slow absolute -bottom-36 -right-32 h-[520px] w-[520px] rounded-full opacity-20 blur-[130px]"
          style={{
            background: "radial-gradient(circle, #8B5CF6 0%, transparent 70%)",
            animationDelay: "-6s",
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
      </div>

      {/* Top Navigation Bar */}
      <header className="relative z-10 border-b border-slate-800/80 bg-[#0B1020]/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#4F8CFF] to-[#8B5CF6] text-white shadow-lg shadow-[#4F8CFF]/20">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-tight text-white">
                Attendance Intelligence
              </p>
              <p className="text-[11px] text-slate-400">
                Smart Academic Monitoring Platform
              </p>
            </div>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#151E32]/90 px-3 py-1 text-xs font-medium text-slate-300 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Role-Protected Portals
          </span>
        </div>
      </header>

      {/* Hero + Portal Cards */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-[#4F8CFF]/30 bg-[#4F8CFF]/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#7AA8FF]">
            <Sparkles className="h-3.5 w-3.5" />
            Smart Academic Monitoring Platform
          </span>
          <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            ATTENDANCE INTELLIGENCE
          </h1>
          <p className="mt-3.5 text-sm leading-relaxed text-slate-400 sm:text-base">
            Intelligent Attendance Monitoring &amp; Alert System — automated compliance
            tracking, rule-driven shortage detection, and role-isolated analytics.
          </p>
        </motion.div>

        <div className="mt-11 grid w-full grid-cols-1 gap-6 md:grid-cols-2">
          {/* Student Portal Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            whileHover={{ y: -4 }}
            className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-800/90 bg-[#151E32]/85 p-7 shadow-2xl shadow-black/30 backdrop-blur-xl transition-colors duration-200 hover:border-[#4F8CFF]/60"
          >
            <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#4F8CFF]/10 blur-2xl transition-opacity group-hover:opacity-100" />
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#4F8CFF]/30 bg-[#4F8CFF]/15 text-[#4F8CFF] transition-colors group-hover:bg-[#4F8CFF] group-hover:text-white">
                <GraduationCap className="h-6 w-6" />
              </div>
              <h2 className="mt-5 font-display text-xl font-bold text-white">
                Student Portal
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Inspect your personal attendance percentage, subject-level breakdown,
                active shortage advisories, and classes needed to stay compliant.
              </p>
              <ul className="mt-5 space-y-2 text-xs text-slate-400">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4F8CFF]" />
                  Circular attendance visualization &amp; subject breakdown
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4F8CFF]" />
                  Personal warning/critical alerts &amp; recovery targets
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4F8CFF]" />
                  Individual attendance summary &amp; CSV download
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => navigate("/student/login")}
              className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4F8CFF] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#4F8CFF]/20 transition hover:bg-[#3B76E8]"
            >
              Student Login
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>
          </motion.div>

          {/* Faculty Portal Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.14 }}
            whileHover={{ y: -4 }}
            className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-800/90 bg-[#151E32]/85 p-7 shadow-2xl shadow-black/30 backdrop-blur-xl transition-colors duration-200 hover:border-[#8B5CF6]/60"
          >
            <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#8B5CF6]/10 blur-2xl transition-opacity group-hover:opacity-100" />
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/15 text-[#8B5CF6] transition-colors group-hover:bg-[#8B5CF6] group-hover:text-white">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="mt-5 font-display text-xl font-bold text-white">
                Faculty Portal
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Full administrative command center for student rosters, Present/Absent
                attendance marking, alert rule evaluation, and department analytics.
              </p>
              <ul className="mt-5 space-y-2 text-xs text-slate-400">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#8B5CF6]" />
                  Executive analytics, trends &amp; at-risk student insights
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#8B5CF6]" />
                  Alert Command Center &amp; threshold configuration
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#8B5CF6]" />
                  Student/faculty account provisioning &amp; CSV/print reports
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => navigate("/faculty/login")}
              className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#10172A] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:border-[#8B5CF6] hover:bg-[#8B5CF6]"
            >
              Faculty Login
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>
          </motion.div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-slate-800/80 py-4 text-center text-xs text-slate-500">
        Attendance Intelligence · Smart Academic Monitoring Platform
      </footer>
    </div>
  );
}
