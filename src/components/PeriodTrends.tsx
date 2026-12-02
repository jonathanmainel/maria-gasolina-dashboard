import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, Target, UserPlus, Wallet, Zap } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { AnimatedNumber, Delta, Kpi, Sparkline, useTilt } from "./ui/primitives";
import { comparisonDateLabel, conversionCount, integer, money } from "../lib/format";
import { leadTrend, periodTrends, type TrendMetric } from "../lib/period-trends";
import type { DateRange, FrontDaily, OrganicDaily } from "../types";

const insufficientData = "Dados insuficientes para calcular tendências no período selecionado.";

interface PeriodTrendsProps {
  range: DateRange;
  today: string;
  paidRows: FrontDaily[];
  organicRows: OrganicDaily[];
  organicAvailable: boolean;
  onPlaces: () => void;
  onExpansion: () => void;
}

export function PeriodTrends({ range, today, paidRows, organicRows, organicAvailable, onPlaces, onExpansion }: PeriodTrendsProps) {
  const trends = periodTrends(range, today, paidRows, organicAvailable ? organicRows : []);
  if (!trends) return (
    <section className="period-trends" aria-labelledby="period-trends-title">
      <div className="section-title"><h2 id="period-trends-title">Tendências no período</h2></div>
      <div className="empty-state trends-empty" role="status">
        <strong>Período insuficiente para análise de tendências</strong>
        <span>Selecione um intervalo de pelo menos 4 dias completos para analisar a evolução dos indicadores.</span>
      </div>
    </section>
  );

  const { windows, general, places, expansion, followers } = trends;
  const earlier = comparisonDateLabel(windows.earlier, windows.recent);
  const recent = comparisonDateLabel(windows.recent, windows.earlier);
  const metrics = [general.spend, general.leads, general.cpl, followers];
  const hasValues = metrics.some(metric => metric.recent != null || metric.earlier != null);
  const hasComparison = metrics.some(metric => metric.recent != null && metric.earlier != null);

  return (
    <section className="period-trends" aria-labelledby="period-trends-title">
      <div className="section-title">
        <div><h2 id="period-trends-title">Tendências no período</h2><p>Comparação {recent} com {comparisonDateLabel(windows.earlier, windows.recent, false)}.</p></div>
      </div>
      {!hasComparison && <div className="empty-state trends-empty" role="status">{insufficientData}</div>}
      {hasValues && <>
        {hasComparison && trends.paidCoverageIncomplete && <p className="trends-coverage" role="status">Há dias sem registros de mídia. Os totais de mídia dessas janelas estão indisponíveis.</p>}
        <div className="grid grid-4">
          <TrendKpi label="Investimento" metric={general.spend} format={money} accent="red" icon={<Wallet size={15} />} earlier={earlier} lowerIsBetter />
          <TrendKpi label="Leads gerados" metric={general.leads} format={conversionCount} accent="gold" icon={<Target size={15} />} earlier={earlier} />
          <TrendKpi label="Custo por lead" metric={general.cpl} format={money} accent="green" icon={<Zap size={15} />} earlier={earlier} lowerIsBetter />
          <TrendKpi label="Novos seguidores" metric={followers} format={integer} accent="violet" icon={<UserPlus size={15} />} earlier={earlier} unavailable={organicAvailable ? undefined : "Integração orgânica pendente"} />
        </div>
        <h3 className="trends-front-title">Tendências por frente</h3>
        <div className="grid grid-2">
          <TrendFrontCard front="condominium" label="Places" onClick={onPlaces}>
            <PaidFrontTrends data={places} color="var(--gold)" earlier={earlier} />
          </TrendFrontCard>
          <TrendFrontCard front="franchise" label="Expansão" onClick={onExpansion}>
            <PaidFrontTrends data={expansion} color="var(--red)" earlier={earlier} />
          </TrendFrontCard>
        </div>
      </>}
    </section>
  );
}

type TrendKpiProps = Pick<ComponentProps<typeof Kpi>, "label" | "format" | "accent" | "icon" | "lowerIsBetter"> & {
  metric: TrendMetric;
  earlier: string;
  unavailable?: string;
};

function TrendKpi({ metric, earlier, unavailable, ...props }: TrendKpiProps) {
  return <Kpi {...props} comparison="internal" value={metric.recent} previous={metric.earlier} spark={metric.points}
    foot={unavailable ?? previousValue(metric.earlier, props.format, earlier)} />;
}

function previousValue(value: TrendMetric["earlier"], format: (n: number) => string, earlier: string) {
  return value == null ? `Referência indisponível ${earlier}` : `${format(value)} ${earlier}`;
}

function TrendFrontCard({ front, label, onClick, children }: { front: "condominium" | "franchise"; label: string; onClick: () => void; children: ReactNode }) {
  const tilt = useTilt<HTMLElement>(6);
  return (
    <article ref={tilt.ref} onMouseMove={tilt.onMouseMove} onMouseLeave={tilt.onMouseLeave}
      className={`front-card tilt ${front}`} onClick={onClick} aria-label={label} role="link" tabIndex={0}
      onKeyDown={event => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        onClick();
      }}>
      <div className="front-card-head"><h4><i />{label}</h4><ArrowRight size={18} /></div>
      {children}
    </article>
  );
}

function PaidFrontTrends({ data, color, earlier }: { data: { leads: TrendMetric; spend: TrendMetric; cpl: TrendMetric }; color: string; earlier: string }) {
  const { leads } = data;
  const trend = leadTrend(leads.recent, leads.earlier);
  const labels = { growth: "Em crescimento", stable: "Estável", decline: "Em queda", unavailable: "Indisponível" };
  const TrendIcon = trend.status === "growth" ? ArrowUpRight : trend.status === "decline" ? ArrowDownRight : Minus;
  return <>
    <div className="front-main">
      <strong><AnimatedNumber value={leads.recent} format={conversionCount} /></strong>
      <small>Leads</small>
    </div>
    <small className="trends-front-reference">{previousValue(leads.earlier, conversionCount, earlier)}</small>
    <Sparkline className="front-spark" points={leads.points} color={color} />
    <div className="front-meta trends-front-meta">
      <FrontCostMetric label="Investimento" metric={data.spend} lowerIsBetter />
      <FrontCostMetric label="CPL" metric={data.cpl} lowerIsBetter />
      <div>
        <small>Tendência de leads</small>
        <b className={`lead-trend ${trend.status}`}>{trend.status !== "unavailable" && <TrendIcon size={14} aria-hidden="true" />}{labels[trend.status]}</b>
        {trend.change != null && <small className="trends-front-reference">{trend.change > 0 ? "+" : ""}{trend.change.toFixed(1).replace(".", ",")}%</small>}
        {trend.status === "growth" && trend.change == null && <small className="trends-front-reference">Percentual indisponível</small>}
      </div>
    </div>
  </>;
}

function FrontCostMetric({ label, metric, lowerIsBetter }: { label: string; metric: TrendMetric; lowerIsBetter?: boolean }) {
  return <div>
    <small>{label}</small>
    <span className="trends-front-value"><b>{money(metric.recent)}</b><Delta current={metric.recent} previous={metric.earlier} comparison="internal" lowerIsBetter={lowerIsBetter} /></span>
    <small className="trends-front-reference">{metric.earlier == null ? "Anterior indisponível" : `Anterior ${money(metric.earlier)}`}</small>
  </div>;
}
