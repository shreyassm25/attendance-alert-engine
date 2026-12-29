import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ShieldCheck, UserCheck, UserPlus, UserX } from "lucide-react";
import { restAttendanceApi } from "../api/attendanceApi";
import { ApiClientError } from "../api/client";
import { PageTransition } from "../components/common/MotionPrimitives";
import { ErrorBanner, LoadingState } from "../components/common/StateViews";
import { useAppData } from "../context/AppDataContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import type { AuthUser } from "../types";
import { formatIsoTimestamp } from "../utils/attendance";

export function FacultyAccountsPage() {
  const { user: currentUser } = useAuth();
  const { students } = useAppData();
  const { showToast } = useToast();

  const [accounts, setAccounts] = useState<AuthUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [facId, setFacId] = useState("");
  const [facName, setFacName] = useState("");
  const [facEmail, setFacEmail] = useState("");
  const [facPassword, setFacPassword] = useState("");
  const [isCreatingFaculty, setIsCreatingFaculty] = useState(false);

  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [studentPassword, setStudentPassword] = useState("");
  const [isCreatingStudentAcct, setIsCreatingStudentAcct] = useState(false);

  const loadAccounts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await restAttendanceApi.listUsers();
      setAccounts(list);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load portal accounts."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const linkedStudentIds = new Set(
    accounts.map((a) => a.studentId).filter((id): id is number => id !== null)
  );
  const unlinkedStudents = students.filter((s) => !linkedStudentIds.has(s.id));

  useEffect(() => {
    if (unlinkedStudents.length > 0) {
      if (!unlinkedStudents.some((s) => String(s.id) === selectedStudentId)) {
        setSelectedStudentId(String(unlinkedStudents[0].id));
      }
    } else {
      setSelectedStudentId("");
    }
  }, [selectedStudentId, unlinkedStudents]);

  const handleCreateFaculty = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsCreatingFaculty(true);
    try {
      const created = await restAttendanceApi.createFacultyAccount({
        username: facId.trim(),
        fullName: facName.trim(),
        email: facEmail.trim(),
        password: facPassword,
      });
      showToast({
        tone: "success",
        title: "Faculty Account Created",
        description: `${created.username} (${created.email}) can now sign in.`,
      });
      setFacId("");
      setFacName("");
      setFacEmail("");
      setFacPassword("");
      await loadAccounts();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to create faculty account."
      );
    } finally {
      setIsCreatingFaculty(false);
    }
  };

  const handleCreateStudentAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) return;
    setError(null);
    setIsCreatingStudentAcct(true);
    try {
      const created = await restAttendanceApi.createStudentAccount({
        studentId: Number(selectedStudentId),
        password: studentPassword,
      });
      showToast({
        tone: "success",
        title: "Student Login Provisioned",
        description: `${created.fullName} (${created.username}) linked cleanly.`,
      });
      setStudentPassword("");
      await loadAccounts();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to create student portal account."
      );
    } finally {
      setIsCreatingStudentAcct(false);
    }
  };

  const handleToggleStatus = async (account: AuthUser) => {
    setError(null);
    try {
      const updated = await restAttendanceApi.updateUserStatus(
        account.id,
        !account.isActive
      );
      showToast({
        tone: updated.isActive ? "success" : "warning",
        title: `Account ${updated.isActive ? "Activated" : "Deactivated"}`,
        description: `${updated.username} status updated.`,
      });
      await loadAccounts();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to update account status."
      );
    }
  };

  if (isLoading) {
    return <LoadingState label="Loading portal account management..." />;
  }

  return (
    <PageTransition>
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadAccounts()}
          onDismiss={() => setError(null)}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-6 shadow-lg">
          <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/15 text-[#8B5CF6]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Create Faculty Account
              </h2>
              <p className="text-xs text-slate-400">
                Provision a new administrative faculty login
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleCreateFaculty(e)}
            className="mt-4 space-y-3.5"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Faculty ID *
                </label>
                <input
                  type="text"
                  required
                  value={facId}
                  onChange={(e) => setFacId(e.target.value)}
                  placeholder="FAC002"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm uppercase text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={facName}
                  onChange={(e) => setFacName(e.target.value)}
                  placeholder="Prof. Vikram Shetty"
                  className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Faculty Email *
              </label>
              <input
                type="email"
                required
                value={facEmail}
                onChange={(e) => setFacEmail(e.target.value)}
                placeholder="vikram.shetty@college.edu"
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Initial Password (min 8 chars) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={facPassword}
                onChange={(e) => setFacPassword(e.target.value)}
                placeholder="Secure initial password"
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isCreatingFaculty}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4F8CFF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#3B76E8] disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              {isCreatingFaculty ? "Creating..." : "Create Faculty Account"}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-6 shadow-lg">
          <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Provision Student Login
              </h2>
              <p className="text-xs text-slate-400">
                Create credentials linked 1-to-1 to an enrolled student
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleCreateStudentAccount(e)}
            className="mt-4 space-y-3.5"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Select Enrolled Student Without Login
              </label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                disabled={unlinkedStudents.length === 0}
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white focus:border-[#4F8CFF] focus:outline-none disabled:opacity-50"
              >
                {unlinkedStudents.length === 0 ? (
                  <option value="">
                    All enrolled students already have portal accounts
                  </option>
                ) : (
                  unlinkedStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.usn}) — {s.email}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Student Password (min 8 chars) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                disabled={unlinkedStudents.length === 0}
                value={studentPassword}
                onChange={(e) => setStudentPassword(e.target.value)}
                placeholder="Assign initial student password"
                className="mt-1.5 w-full rounded-xl border border-slate-700/80 bg-[#10172A] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#4F8CFF] focus:outline-none disabled:opacity-50"
              />
            </div>

            <button
              type="submit"
              disabled={unlinkedStudents.length === 0 || isCreatingStudentAcct}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#10172A] px-4 py-2 text-xs font-semibold text-white transition hover:border-emerald-500/40 hover:bg-emerald-600 disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              {isCreatingStudentAcct
                ? "Provisioning..."
                : "Create Student Account"}
            </button>
          </form>
        </section>
      </div>

      {/* Accounts Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#151E32] shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Registered Portal Accounts
            </h2>
            <p className="text-xs text-slate-400">
              Manage active status across Faculty and Student accounts
            </p>
          </div>
          <span className="rounded-lg border border-slate-700 bg-[#10172A] px-3 py-1 text-xs font-semibold text-slate-300">
            {accounts.length} Accounts
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-800 text-sm">
            <thead className="bg-[#10172A] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Username / ID</th>
                <th className="px-4 py-3">Name &amp; Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {accounts.map((acc) => {
                const isSelf = currentUser?.id === acc.id;
                return (
                  <tr key={acc.id} className="hover:bg-[#1A243C]/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-[#7AA8FF]">
                      {acc.username}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">{acc.fullName}</p>
                      <p className="text-xs text-slate-400">{acc.email}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          acc.role === "FACULTY"
                            ? "bg-[#8B5CF6]/15 text-[#C4B5FD] ring-1 ring-[#8B5CF6]/30"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {acc.role}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          acc.isActive
                            ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                            : "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30"
                        }`}
                      >
                        {acc.isActive ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">
                      {formatIsoTimestamp(acc.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => void handleToggleStatus(acc)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          acc.isActive
                            ? "border-rose-500/30 text-rose-300 hover:bg-rose-500/15"
                            : "border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15"
                        }`}
                      >
                        {acc.isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5" />
                            Deactivate
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            Activate
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </PageTransition>
  );
}
