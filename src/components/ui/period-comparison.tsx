import { createContext, useContext, type ReactNode } from "react";
import { comparisonDateLabel } from "../../lib/format";
import type { DateRange } from "../../types";

const ComparisonContext = createContext<{ enabled: boolean; dateLabel: string | null }>({ enabled: true, dateLabel: null });

export function PeriodComparisonProvider({ enabled, range, previous, children }: { enabled: boolean; range: DateRange; previous: DateRange; children: ReactNode }) {
  return <ComparisonContext.Provider value={{ enabled, dateLabel: enabled ? comparisonDateLabel(previous, range) : null }}>{children}</ComparisonContext.Provider>;
}

export const usePeriodComparison = () => useContext(ComparisonContext);

export function ComparisonReference({ previous, format }: { previous?: number | null; format: (value: number) => string }) {
  const { enabled, dateLabel } = usePeriodComparison();
  if (!enabled || !dateLabel || previous == null) return null;
  return <span className="period-comparison-reference">{format(previous)} {dateLabel}</span>;
}
