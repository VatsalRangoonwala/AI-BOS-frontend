import type { LucideIcon } from "lucide-react";

import { AnalyticsControls } from "@/components/analytics/analytics-controls";
import { ComparisonChart, RevenueChart } from "@/components/charts";
import {
  Breadcrumbs,
  ChartCard,
  DataExplorer,
  PageHeader,
  StatCard,
  type DataColumn,
  type DataRow,
  type FilterOption,
} from "@/components/shared";
import type { AnalyticsGranularity } from "@/types";

export type DetailStat = {
  label: string;
  value: string;
  change?: number;
  comparison?: string;
  icon: LucideIcon;
  tone?: "primary" | "success" | "warning" | "danger" | "info";
};

export type AnalyticsDetailProps = {
  title: string;
  description: string;
  sectionLabel: string;
  stats: DetailStat[];
  chartTitle: string;
  chartDescription: string;
  chartType?: "line" | "bar";
  chartData: Array<{
    label: string;
    revenue?: number;
    previous?: number;
    primary?: number;
    secondary?: number;
  }>;
  primaryLabel?: string;
  secondaryLabel?: string;
  valueFormat?: "currency" | "number";
  granularity?: AnalyticsGranularity;
  onGranularityChange?: (granularity: AnalyticsGranularity) => void;
  tableTitle: string;
  tableDescription: string;
  rows: DataRow[];
  columns: DataColumn[];
  searchKeys: string[];
  filters?: FilterOption[];
  viewBasePath?: string;
  emptyTitle?: string;
  emptyDescription?: string;
};

export function AnalyticsDetail({
  title,
  description,
  sectionLabel,
  stats,
  chartTitle,
  chartDescription,
  chartType = "bar",
  chartData,
  primaryLabel,
  secondaryLabel,
  valueFormat = "number",
  granularity,
  onGranularityChange,
  tableTitle,
  tableDescription,
  rows,
  columns,
  searchKeys,
  filters,
  viewBasePath,
  emptyTitle,
  emptyDescription,
}: AnalyticsDetailProps) {
  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: "Analytics", href: "/analytics" },
            { label: sectionLabel },
          ]}
        />
        <PageHeader
          eyebrow="Detailed report"
          title={title}
          description={description}
        >
          <AnalyticsControls />
        </PageHeader>
      </div>
      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label={`${sectionLabel} metrics`}
      >
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </section>
      <ChartCard
        title={chartTitle}
        description={chartDescription}
        className="overflow-hidden"
      >
        {chartData.length > 0 ? (
          <div className="overflow-x-auto pb-2">
            {chartType === "line" ? (
              <RevenueChart
                data={chartData.map((item) => ({
                  label: item.label,
                  revenue: item.revenue ?? item.primary ?? 0,
                  previous: item.previous ?? item.secondary,
                }))}
                granularity={granularity}
                onGranularityChange={onGranularityChange}
              />
            ) : (
              <ComparisonChart
                data={chartData.map((item) => ({
                  label: item.label,
                  primary: item.primary ?? item.revenue ?? 0,
                  secondary: item.secondary ?? item.previous,
                }))}
                primaryLabel={primaryLabel}
                secondaryLabel={secondaryLabel}
                valueFormat={valueFormat}
              />
            )}
          </div>
        ) : (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No chart activity recorded for this range yet.
          </p>
        )}
      </ChartCard>
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-semibold tracking-tight">{tableTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {tableDescription}
          </p>
        </div>
        <DataExplorer
          rows={rows}
          columns={columns}
          searchKeys={searchKeys}
          filters={filters}
          viewBasePath={viewBasePath}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          pageSize={8}
        />
      </section>
    </div>
  );
}
