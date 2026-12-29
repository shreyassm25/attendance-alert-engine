import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DepartmentMetric } from "../../types";

interface DepartmentAttendanceChartProps {
  metrics: DepartmentMetric[];
  safeThreshold: number;
}

export function DepartmentAttendanceChart({
  metrics,
  safeThreshold,
}: DepartmentAttendanceChartProps) {
  const chartData = metrics.map((item) => ({
    ...item,
    shortName:
      item.department.length > 13
        ? `${item.department.slice(0, 13)}…`
        : item.department,
  }));

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-5 shadow-lg shadow-black/20">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-sm font-bold text-white">
            Department Comparison
          </h3>
          <p className="text-xs text-slate-400">
            Mean attendance percentage vs {safeThreshold}% minimum policy
          </p>
        </div>
        <span className="rounded-lg border border-[#4F8CFF]/30 bg-[#4F8CFF]/15 px-2.5 py-1 text-xs font-semibold text-[#7AA8FF]">
          Target ≥ {safeThreshold}%
        </span>
      </div>

      {chartData.length === 0 ? (
        <div className="flex h-64 items-center justify-center text-xs text-slate-500">
          No department data available.
        </div>
      ) : (
        <div className="mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 16, left: -12, bottom: 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(148, 163, 184, 0.12)"
                vertical={false}
              />
              <XAxis
                dataKey="shortName"
                tick={{ fontSize: 11, fill: "#94A3B8" }}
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
                formatter={(value: number) => [`${value.toFixed(2)}%`, "Avg Attendance"]}
                labelFormatter={(_label, payload) =>
                  payload?.[0]?.payload?.department ?? ""
                }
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
              <Bar
                dataKey="averageAttendance"
                fill="#4F8CFF"
                radius={[8, 8, 0, 0]}
                maxBarSize={44}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
