export interface UiPreferences {
  dateFormat: "DD MMM YYYY" | "DD/MM/YYYY" | "YYYY-MM-DD";
  numberFormat: "en-IN" | "en-US";
  gstDisplayMode: "summary_only" | "hidden";
  defaultPageSize: 10 | 25 | 50;
  aiVerbosity: "concise" | "balanced" | "detailed";
  language: string;
  timeZone: string;
  lowStockThreshold: number;
  financialYear: string;
}

const STORAGE_KEY = "aibos_ui_preferences";

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  dateFormat: "DD MMM YYYY",
  numberFormat: "en-IN",
  gstDisplayMode: "summary_only",
  defaultPageSize: 25,
  aiVerbosity: "balanced",
  language: "English",
  timeZone: "Asia/Kolkata",
  lowStockThreshold: 10,
  financialYear: "2026-2027",
};

export function readUiPreferences(): UiPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_UI_PREFERENCES;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_UI_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UiPreferences>;
    return {
      ...DEFAULT_UI_PREFERENCES,
      ...parsed,
    };
  } catch {
    return DEFAULT_UI_PREFERENCES;
  }
}

export function saveUiPreferences(patch: Partial<UiPreferences>): UiPreferences {
  const next = {
    ...readUiPreferences(),
    ...patch,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private browsing errors cleanly.
    }
  }
  return next;
}
