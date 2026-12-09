"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type AnalyticsRangeId =
  | "today"
  | "last-7-days"
  | "last-30-days"
  | "this-month"
  | "this-year"
  | "custom";

export const analyticsRangeOptions: Array<{
  value: AnalyticsRangeId;
  label: string;
}> = [
  { value: "today", label: "Today" },
  { value: "last-7-days", label: "Last 7 days" },
  { value: "last-30-days", label: "Last 30 days" },
  { value: "this-month", label: "This month" },
  { value: "this-year", label: "This year" },
  { value: "custom", label: "Custom range" },
];

export type AnalyticsExportHandler = () => void | boolean;

type AnalyticsRangeContextValue = {
  range: AnalyticsRangeId;
  setRange: (range: AnalyticsRangeId) => void;
  customStart: string;
  setCustomStart: (date: string) => void;
  customEnd: string;
  setCustomEnd: (date: string) => void;
  from: string | undefined;
  to: string | undefined;
  label: string;
  customRangeValid: boolean;
  registerExport: (handler: AnalyticsExportHandler | null) => void;
  triggerExport: () => boolean;
};

const AnalyticsRangeContext = createContext<AnalyticsRangeContextValue | null>(
  null
);

export function formatLocalDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(date: Date, delta: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + delta);
  return copy;
}

function inclusiveDays(start: string, end: string): number {
  const startDate = new Date(`${start}T00:00:00.000Z`);
  const endDate = new Date(`${end}T00:00:00.000Z`);
  if (Number.isNaN(startDate.valueOf()) || Number.isNaN(endDate.valueOf())) {
    return 0;
  }
  return Math.floor((endDate.valueOf() - startDate.valueOf()) / 86_400_000) + 1;
}

export function resolveDateBounds(
  range: AnalyticsRangeId,
  customStart: string,
  customEnd: string,
  referenceDate: Date = new Date()
): { from: string | undefined; to: string | undefined; customRangeValid: boolean } {
  const customDays = inclusiveDays(customStart, customEnd);
  const customRangeValid = customDays > 0 && customDays <= 3660;
  const todayIso = formatLocalDateISO(referenceDate);

  switch (range) {
    case "today":
      return { from: todayIso, to: todayIso, customRangeValid };
    case "last-7-days":
      return {
        from: formatLocalDateISO(addDays(referenceDate, -6)),
        to: todayIso,
        customRangeValid,
      };
    case "last-30-days":
      return {
        from: formatLocalDateISO(addDays(referenceDate, -29)),
        to: todayIso,
        customRangeValid,
      };
    case "this-month":
      return {
        from: formatLocalDateISO(
          new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1)
        ),
        to: todayIso,
        customRangeValid,
      };
    case "this-year":
      return {
        from: `${referenceDate.getFullYear()}-01-01`,
        to: todayIso,
        customRangeValid,
      };
    case "custom":
      return customRangeValid
        ? { from: customStart, to: customEnd, customRangeValid: true }
        : { from: undefined, to: undefined, customRangeValid: false };
  }
}

export function AnalyticsRangeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [range, setRange] = useState<AnalyticsRangeId>("last-30-days");
  const [customStart, setCustomStart] = useState(() =>
    formatLocalDateISO(addDays(new Date(), -29))
  );
  const [customEnd, setCustomEnd] = useState(() => formatLocalDateISO(new Date()));
  const exportHandlerRef = useRef<AnalyticsExportHandler | null>(null);

  const registerExport = useCallback((handler: AnalyticsExportHandler | null) => {
    exportHandlerRef.current = handler;
  }, []);

  const triggerExport = useCallback(() => {
    if (!exportHandlerRef.current) {
      return false;
    }
    const res = exportHandlerRef.current();
    return res !== false;
  }, []);

  const value = useMemo<AnalyticsRangeContextValue>(() => {
    const { from, to, customRangeValid } = resolveDateBounds(
      range,
      customStart,
      customEnd
    );
    const optionLabel =
      analyticsRangeOptions.find((option) => option.value === range)?.label ??
      "Last 30 days";
    const label =
      range === "custom" && customRangeValid
        ? `${customStart} to ${customEnd}`
        : optionLabel;

    return {
      range,
      setRange,
      customStart,
      setCustomStart,
      customEnd,
      setCustomEnd,
      from,
      to,
      label,
      customRangeValid,
      registerExport,
      triggerExport,
    };
  }, [customEnd, customStart, range, registerExport, triggerExport]);

  return (
    <AnalyticsRangeContext.Provider value={value}>
      {children}
    </AnalyticsRangeContext.Provider>
  );
}

export function useAnalyticsRange() {
  const value = useContext(AnalyticsRangeContext);
  if (!value) {
    throw new Error(
      "useAnalyticsRange must be used within AnalyticsRangeProvider"
    );
  }
  return value;
}

export function useOptionalAnalyticsRange() {
  return useContext(AnalyticsRangeContext);
}

export function useRegisterAnalyticsExport(
  handler: AnalyticsExportHandler | null
) {
  const { registerExport } = useAnalyticsRange();

  useEffect(() => {
    registerExport(handler);
    return () => registerExport(null);
  }, [handler, registerExport]);
}
