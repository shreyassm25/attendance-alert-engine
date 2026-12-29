import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { DashboardSummary } from "../../types";

interface AttendanceDistributionChartProps {
  summary: DashboardSummary;
}

const COLORS = {
  Safe: "#10B981",
  Warning: "#F59E0B",
  Critical: "#F43F5E",
};

export function AttendanceDistributionChart({
  summary,
}: AttendanceDistributionChartProps) {
  const data = [
    { name: "Safe", value: summary.safeCount },
    { name: "Warning", value: summary.warningCount },
    { name: "Critical", value: summary.criticalCount },
  ];

  const total = summary.totalStudents;

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#151E32] p-5 shadow-lg shadow-black/20">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-sm font-bold text-white">
            Attendance Distribution
          </h3>
          <p className="text-xs text-slate-400">
            Student classification across Safe, Warning, and Critical rules
          </p>
        </div>
        <span className="rounded-lg border border-slate-700 bg-[#10172A] px-2.5 py-1 text-xs font-semibold text-slate-300">
          {total} Students
        </span>
      </div>

      {total === 0 ? (
        <div className="flex h-64 items-center justify-center text-xs text-slate-500">
          No student records available for chart preview.
        </div>
      ) : (
        <div className="relative mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="46%"
                innerRadius={58}
                outerRadius={88}
                paddingAngle={4}
                dataKey="value"
                stroke="none"
              >
                {data.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={COLORS[entry.name as keyof typeof COLORS]}
                  />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number, name: string) => [
                  `${value} student${value === 1 ? "" : "s"}`,
                  name,
                ]}
                contentStyle={{
                  backgroundColor: "#10172A",
                  borderRadius: "12px",
                  borderColor: "#334155",
                  color: "#F8FAFC",
                  fontSize: "12px",
                }}
              />
              <Legend
                verticalAlign="bottom"
                height={30}
                iconType="circle"
                wrapperStyle={{ fontSize: "12px", color: "#CBD5E1" }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
