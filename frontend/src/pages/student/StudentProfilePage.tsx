import { GraduationCap, Mail, ShieldCheck, User } from "lucide-react";
import { PageTransition } from "../../components/common/MotionPrimitives";
import { ErrorBanner, LoadingState } from "../../components/common/StateViews";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useAuth } from "../../context/AuthContext";
import { useStudentData } from "../../context/StudentDataContext";
import { formatIsoTimestamp } from "../../utils/attendance";

export function StudentProfilePage() {
  const { user } = useAuth();
  const { data, isLoading, error, clearError, refreshStudentData } =
    useStudentData();

  if (isLoading || (!data && !error)) {
    return <LoadingState label="Loading your student profile..." />;
  }

  if (error && !data) {
    return (
      <ErrorBanner
        message={error}
        onRetry={() => void refreshStudentData()}
        onDismiss={clearError}
      />
    );
  }

  if (!data) return null;

  return (
    <PageTransition>
      <div className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-6 shadow-lg space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4F8CFF] to-[#8B5CF6] text-white shadow-lg shadow-[#4F8CFF]/20">
              <GraduationCap className="h-7 w-7" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {data.name}
              </h2>
              <p className="font-mono text-xs font-semibold text-slate-400">
                {data.usn}
              </p>
            </div>
          </div>
          <StatusBadge severity={data.severity} size="md" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <Mail className="h-3.5 w-3.5 text-[#4F8CFF]" /> Registered Email
            </p>
            <p className="text-sm font-semibold text-white">{data.email}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <User className="h-3.5 w-3.5 text-[#8B5CF6]" /> Portal Username
            </p>
            <p className="font-mono text-sm font-semibold text-white">
              {user?.username ?? data.usn}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4 space-y-1">
            <p className="text-xs font-medium text-slate-400">
              Department &amp; Semester
            </p>
            <p className="text-sm font-semibold text-white">
              {data.department} · Semester {data.semester}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#10172A] p-4 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Account Status
            </p>
            <p className="text-sm font-semibold text-emerald-400">
              {user?.isActive ? "Active Student Account" : "Inactive"}
              {user?.createdAt
                ? ` · Joined ${formatIsoTimestamp(user.createdAt)}`
                : ""}
            </p>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
