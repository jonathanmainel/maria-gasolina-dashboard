// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { comparisonDateLabel, money } from "../../lib/format";
import { comparisonPeriod } from "../../lib/reporting-period";
import { PeriodComparisonProvider } from "./period-comparison";
import { Kpi } from "./primitives";

afterEach(cleanup);

it("renders only applicable historical comparisons and keeps current sparks, operational and internal indicators", () => {
  const range = { start: "2026-12-01", end: "2026-12-15" };
  const { previous } = comparisonPeriod(range, "mtd");
  const tree = (enabled: boolean) => <PeriodComparisonProvider enabled={enabled} range={range} previous={previous}>
    <Kpi label="Verba" value={7664.57} previous={9463.75} format={money} spark={[1, 2]} foot="Rodapé operacional" />
    <Kpi label="Tendências" value={12} previous={10} format={String} comparison="internal" foot="Metades do recorte" />
    <Kpi label="Zero observado" value={20} previous={0} format={String} />
    <Kpi label="Sem base de referência" value={10} format={String} />
  </PeriodComparisonProvider>;

  const { container, rerender } = render(tree(true));
  expect(screen.getByText(/9\.463,75 de 01\/11 a 15\/11/)).toBeTruthy();
  expect(screen.getByText("0 de 01/11 a 15/11")).toBeTruthy();
  expect(container.querySelectorAll(".delta")).toHaveLength(2);
  rerender(tree(false));
  expect(container.querySelectorAll(".period-comparison-reference")).toHaveLength(0);
  expect(container.querySelectorAll(".delta")).toHaveLength(1);
  expect(container.querySelector(".kpi-spark")).toBeTruthy();
  expect(screen.getByText("Rodapé operacional")).toBeTruthy();
  expect(screen.getByText("Metades do recorte")).toBeTruthy();
});

it.each([
  [{ start: "2026-12-31", end: "2026-12-31" }, { start: "2026-12-30", end: "2026-12-30" }, "em 30/12"],
  [{ start: "2026-11-10", end: "2026-11-20" }, { start: "2026-10-30", end: "2026-11-09" }, "de 30/10 a 09/11"],
  [{ start: "2027-01-05", end: "2027-01-05" }, { start: "2026-12-31", end: "2027-01-02" }, "de 31/12/2026 a 02/01/2027"],
  [{ start: "2027-01-01", end: "2027-01-01" }, { start: "2026-12-31", end: "2026-12-31" }, "em 31/12/2026"],
] as const)("formats the actual comparison interval %#", (range, previous, label) => {
  expect(comparisonDateLabel(previous, range)).toBe(label);
});
