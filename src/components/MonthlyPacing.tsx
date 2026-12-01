import type { CSSProperties } from "react";
import { conversionCount, integer, money } from "../lib/format";
import { monthProgress } from "../lib/metrics";
import { monthlyProjection, type PacingCoverage } from "../lib/monthly-pacing";
import type { DashboardData } from "../lib/use-dashboard";
import type { DateRange } from "../types";
import { Pacing, Panel } from "./ui/primitives";

interface MonthlyPacingProps {
  data: DashboardData;
  range: DateRange;
  coverage?: PacingCoverage;
  coverageLoading?: boolean;
  page?: { offset: number; count: number };
}

export function MonthlyPacing({ data, range, coverage, coverageLoading = false, page }: MonthlyPacingProps) {
  const { elapsed, daysInMonth } = monthProgress(range);
  const goals = data.configuredGoals;
  const { delivery, places, franchise } = data;
  const { spend, leads } = coverage ?? {};
  const note = elapsed === 1 ? "O mês ainda não tem dias completos."
    : coverageLoading ? "Verificando a cobertura dos dias encerrados."
    : !spend?.size && !leads?.size ? "Sem dias completos com cobertura de mídia confirmada."
    : "Projeção linear e ritmo usam os dias completos confirmados. O realizado inclui hoje.";
  const absence = elapsed > 1 && !coverageLoading && coverage ? "Dados de mídia ainda não confirmados para este recorte." : "Sem dados de mídia disponíveis.";
  const items = [
    <Pacing key="budget" label="Verba de mídia" actual={data.current.length || spend?.size ? data.all.current.spend : null} goal={goals?.media_budget}
      projection={monthlyProjection(data.current, "spend", spend, daysInMonth, goals?.media_budget)} color="var(--red)" format={money} kind="budget" absence={absence} />,
    <Pacing key="places" label="Leads · Places" actual={places.rows.length || leads?.size ? places.current.leads : null} goal={goals?.leads_condominium}
      projection={monthlyProjection(places.rows, "leads", leads, daysInMonth, goals?.leads_condominium)} color="var(--gold)" format={conversionCount} kind="lead" absence={absence} />,
    <Pacing key="expansion" label="Leads · Expansão" actual={franchise.rows.length || leads?.size ? franchise.current.leads : null} goal={goals?.leads_franchise}
      projection={monthlyProjection(franchise.rows, "leads", leads, daysInMonth, goals?.leads_franchise)} color="var(--red)" format={conversionCount} kind="lead" absence={absence} />,
    <Pacing key="posts" label="Posts publicados" actual={delivery.posts_published} goal={goals?.posts} color="var(--violet)" format={integer} />,
    <Pacing key="stories" label="Stories publicados" actual={delivery.stories_published} goal={goals?.stories} color="var(--violet)" format={integer} />,
  ];
  const visible = page ? items.slice(page.offset, page.offset + page.count) : items;
  return <Panel title={page ? "Ritmo do mês" : "Ritmo do mês contra as metas"} description={`Dia ${elapsed} de ${daysInMonth} · ${note}`}
    className={page ? "presentation-pacing" : undefined} noTilt={Boolean(page)}>
    <div className="pacing-list" style={page ? { "--pacing-rows": Math.ceil(visible.length / 2) } as CSSProperties : undefined}>
      {visible}
    </div>
  </Panel>;
}
