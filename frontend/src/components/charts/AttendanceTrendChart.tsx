import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AttendanceRecord } from "../../types";

interface AttendanceTrendChartProps {
  records: AttendanceRecord[];
  safeThreshold: number;
}

export function AttendanceTrendChart({
  records,
  safeThreshold,
}: AttendanceTrendChartProps) {
  // Build chronological cumulative attendance progression from real DB records
  const sorted = [...records].sort(
    (a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
  );

  let cumulativeAttended = 0;
  let cumulativeTotal = 0;
  const chartData = sorted.map((rec, index) => {
    cumulativeAttended += rec.classesAttended;
    cumulativeTotal += rec.totalClasses;
    const runningAvg =
      cumulativeTotal > 0
        ? Number(((cumulativeAttended / cumulativeTotal) * 100).toFixed(2))
        : 0;
    const shortSubject =
      rec.subject.length > 12 ? `${rec.subject.slice(0, 12)}…` : rec.subject;
    return {
      step: `#${index + 1} ${shortSubject}`,
      subject: rec.subject,
      student: `${rec.studentName} (${rec.studentUsn})`,
      entryRate: rec.attendancePercentage,
      runningAvg,
    };
  });

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-5 shadow-lg shadow-black/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-white">
            Attendance Trend Progression
          </h3>
          <p className="text-xs text-slate-400">
            Cumulative attendance rate across recorded sessions vs {safeThreshold}% target
          </p>
        </div>
        <span className="rounded-lg border border-[#8B5CF6]/30 bg-[#8B5CF6]/15 px-2.5 py-1 text-xs font-semibold text-[#C4B5FD]">
          {chartData.length} Sessions
        </span>
      </div>

      {chartData.length === 0 ? (
        <div className="flex h-64 items-center justify-center text-xs text-slate-500">
          Record attendance entries to visualize institutional trends.
        </div>
      ) : (
        <div className="mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{ top: 10, right: 16, left: -14, bottom: 6 }}
            >
              <defs>
                <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4F8CFF" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(148, 163, 184, 0.12)"
                vertical={false}
              />
              <XAxis
                dataKey="step"
                tick={{ fontSize: 10, fill: "#94A3B8" }}
                axisLine={{ stroke: "#334155" }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: "#94A3B8" }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <Tooltip
                formatter={(value: number, name: string) => [
                  `${value.toFixed(2)}%`,
                  name === "runningAvg" ? "Cumulative Avg" : "Session Rate",
                ]}
                labelFormatter={(_label, payload) => {
                  const p = payload?.[0]?.payload;
                  return p ? `${p.student} — ${p.subject}` : "";
                }}
                contentStyle={{
                  backgroundColor: "#10172A",
                  borderRadius: "12px",
                  borderColor: "#334155",
                  color: "#F8FAFC",
                  fontSize: "12px",
                }}
              />
              <ReferenceLine
                y={safeThreshold}
                stroke="#8B5CF6"
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
              <Area
                type="monotone"
                dataKey="runningAvg"
                stroke="#4F8CFF"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#trendFill)"
                isAnimationActive={true}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
