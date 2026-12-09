"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useOptionalAnalyticsRange } from "@/components/analytics/analytics-range-provider";
import type { AnalyticsGranularity } from "@/types";

export type RevenuePoint = {
  label: string;
  revenue: number;
  previous?: number;
};

type RevenueChartProps = {
  data: RevenuePoint[];
  height?: number;
  showComparison?: boolean;
  granularity?: AnalyticsGranularity;
  onGranularityChange?: (granularity: AnalyticsGranularity) => void;
};

const rangeOptions: Array<{
  label: "Daily" | "Weekly" | "Monthly";
  granularity: AnalyticsGranularity;
}> = [
  { label: "Daily", granularity: "day" },
  { label: "Weekly", granularity: "week" },
  { label: "Monthly", granularity: "month" },
];

function CompactCurrency({ value }: { value: number }) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 10_000_000) {
    return <>{sign}₹{(abs / 10_000_000).toFixed(1)}Cr</>;
  }
  if (abs >= 100_000) {
    return <>{sign}₹{(abs / 100_000).toFixed(1)}L</>;
  }
  if (abs >= 1_000) {
    return <>{sign}₹{Math.round(abs / 1_000)}k</>;
  }
  return <>{sign}₹{Math.round(abs)}</>;
}

function aggregatePoints(
  data: RevenuePoint[],
  granularity: AnalyticsGranularity
): RevenuePoint[] {
  if (granularity === "day" || data.length <= 1) return data;
  const chunkSize = granularity === "week" ? 7 : data.length;
  const groups: RevenuePoint[] = [];
  for (let index = 0; index < data.length; index += chunkSize) {
    const points = data.slice(index, index + chunkSize);
    groups.push({
      label:
        granularity === "month"
          ? "Period total"
          : `Week ${groups.length + 1}`,
      revenue: points.reduce((sum, point) => sum + point.revenue, 0),
      previous: points.some((point) => point.previous !== undefined)
        ? points.reduce((sum, point) => sum + (point.previous ?? 0), 0)
        : undefined,
    });
  }
  return groups;
}

export function RevenueChart({
  data,
  height = 290,
  showComparison = true,
  granularity,
  onGranularityChange,
}: RevenueChartProps) {
  const [internalGranularity, setInternalGranularity] =
    useState<AnalyticsGranularity>("day");
  const analyticsRange = useOptionalAnalyticsRange();

  const activeGranularity = granularity ?? internalGranularity;
  const handleSelect = (next: AnalyticsGranularity) => {
    if (onGranularityChange) {
      onGranularityChange(next);
    } else {
      setInternalGranularity(next);
    }
  };

  const displayData = useMemo(() => {
    if (onGranularityChange || granularity !== undefined) {
      return data;
    }
    return aggregatePoints(data, activeGranularity);
  }, [activeGranularity, data, granularity, onGranularityChange]);

  const activeLabel =
    rangeOptions.find((item) => item.granularity === activeGranularity)?.label ??
    "Daily";

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-primary" />
            Current period
          </span>
          {showComparison ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-border-strong" />
              Previous period
            </span>
          ) : null}
        </div>
        <div
          className="flex rounded-xl bg-muted p-1"
          aria-label="Chart aggregation"
          role="group"
        >
          {rangeOptions.map((item) => (
            <button
              key={item.granularity}
              type="button"
              onClick={() => handleSelect(item.granularity)}
              aria-pressed={activeGranularity === item.granularity}
              className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${
                activeGranularity === item.granularity
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        Showing {activeLabel.toLowerCase()} chart data
        {analyticsRange ? ` for ${analyticsRange.label}` : ""}.
      </p>
      <div style={{ height }} className="min-w-[560px] md:min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={displayData}
            margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
          >
            <defs>
              <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.2} />
                <stop
                  offset="100%"
                  stopColor="var(--primary)"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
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
              dy={10}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted)", fontSize: 11 }}
              tickFormatter={(value: number) =>
                value >= 1000 ? `${Math.round(value / 1000)}k` : String(value)
              }
              width={54}
            />
            <Tooltip
              cursor={{ stroke: "var(--border-strong)", strokeDasharray: "4 4" }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-xl border border-border bg-card p-3 text-xs shadow-lg">
                    <p className="mb-2 font-semibold">{label}</p>
                    {payload.map((entry) => (
                      <p
                        key={String(entry.dataKey)}
                        className="mt-1 flex min-w-36 justify-between gap-4 text-muted-foreground"
                      >
                        <span>{entry.name}</span>
                        <strong className="text-foreground">
                          <CompactCurrency value={Number(entry.value)} />
                        </strong>
                      </p>
                    ))}
                  </div>
                ) : null
              }
            />
            {showComparison ? (
              <Area
                type="monotone"
                dataKey="previous"
                name="Previous"
                stroke="var(--border-strong)"
                strokeWidth={2}
                strokeDasharray="5 5"
                fill="transparent"
                dot={false}
                activeDot={false}
              />
            ) : null}
            <Area
              type="monotone"
              dataKey="revenue"
              name="Revenue"
              stroke="var(--primary)"
              strokeWidth={2.5}
              fill="url(#revenueFill)"
              dot={false}
              activeDot={{
                r: 4,
                fill: "var(--surface)",
                stroke: "var(--primary)",
                strokeWidth: 2.5,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
