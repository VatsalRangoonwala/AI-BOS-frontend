"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type ComparisonPoint = { label: string; primary: number; secondary?: number };

function formatChartTick(value: number, format: "currency" | "number"): string {
  if (format === "currency") {
    if (Math.abs(value) >= 100_000) {
      return `₹${(value / 100_000).toFixed(1)}L`;
    }
    if (Math.abs(value) >= 1_000) {
      return `₹${Math.round(value / 1_000)}k`;
    }
    return `₹${Math.round(value)}`;
  }
  return String(value);
}

export function ComparisonChart({
  data,
  primaryLabel = "Sales",
  secondaryLabel = "Orders",
  height = 280,
  valueFormat = "number",
}: {
  data: ComparisonPoint[];
  primaryLabel?: string;
  secondaryLabel?: string;
  height?: number;
  valueFormat?: "currency" | "number";
}) {
  return (
    <div style={{ height }} className="min-w-[520px] md:min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 6, right: 8, bottom: 0, left: -14 }}
          barGap={4}
        >
          <CartesianGrid
            stroke="var(--border)"
            vertical={false}
            strokeDasharray="4 4"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            dy={8}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            tickFormatter={(value: number) =>
              formatChartTick(value, valueFormat)
            }
            width={valueFormat === "currency" ? 56 : 40}
          />
          <Tooltip
            formatter={(value) => {
              const numeric = Number(value ?? 0);
              return valueFormat === "currency"
                ? `₹${numeric.toLocaleString("en-IN")}`
                : numeric;
            }}
            contentStyle={{
              borderRadius: 12,
              borderColor: "var(--border)",
              background: "var(--surface)",
              fontSize: 12,
            }}
          />
          <Bar
            dataKey="primary"
            name={primaryLabel}
            fill="var(--primary)"
            radius={[6, 6, 2, 2]}
            maxBarSize={30}
          />
          {data.some((item) => item.secondary !== undefined) ? (
            <Bar
              dataKey="secondary"
              name={secondaryLabel}
              fill="var(--secondary)"
              radius={[6, 6, 2, 2]}
              maxBarSize={30}
            />
          ) : null}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
