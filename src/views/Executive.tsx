import { AlertTriangle, BadgeDollarSign, FileSignature, PiggyBank, Target, UserPlus, Wallet, Zap } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnimatedNumber, ChartTip, Delta, Funnel, Kpi, Panel, Segmented } from "../components/ui/primitives";
import { ComparisonReference } from "../components/ui/period-comparison";
import { PeriodTrends } from "../components/PeriodTrends";
import { MonthlyPacing } from "../components/MonthlyPacing";
import type { PaidPacingState } from "../lib/use-paid-pacing-coverage";
import { CampaignTable } from "../components/CampaignTable";
import { CommercialCoverage } from "../components/CommercialCoverage";
import { NetworkHero } from "../components/NetworkHero";
import { isDemoMode } from "../lib/api";
import { compact, conversionCount, dateTime, integer, money, percent, shortDate } from "../lib/format";
import { byChannel, byFront, byPlaces, dailySeries, totals } from "../lib/metrics";
import { reportingDays, shiftReportingDay } from "../lib/reporting-period";
import { useChartColors, type DashboardData } from "../lib/use-dashboard";
import type { AppView, DateRange, FrontDaily } from "../types";

export function executiveDailySeries(rows: FrontDaily[], range: DateRange, metric: "leads" | "spend" | "cpl") {
  return Array.from({ length: reportingDays(range) }, (_, index) => {
    const date = shiftReportingDay(range.start, index);
    const dailyRows = rows.filter(row => row.date === date);
    const value = (frontRows: FrontDaily[]) => {
      if (!frontRows.length) return null;
      const result = totals(frontRows);
      return metric === "leads" ? result.leads : metric === "spend" ? result.spend : result.cpl;
    };
    return { label: shortDate(date), Places: value(byPlaces(dailyRows)), Expansão: value(byFront(dailyRows, "franchise")) };
  });
}

export function ExecutiveView({ data, range, today, onNavigate, showMonthlyPacing = true, pacing }: { data: DashboardData; range: DateRange; today: string; onNavigate: (v: AppView) => void; showMonthlyPacing?: boolean; pacing?: PaidPacingState }) {
  const colors = useChartColors();
  const [metric, setMetric] = useState<"leads" | "spend" | "cpl">("leads");
  const { all, franchise, places, instagram, facebook } = data;
  const placesTable = useRef<HTMLDetailsElement>(null);
  const series = useMemo(() => dailySeries(data.current), [data.current]);
  // Apenas fontes reais entram na visao operacional. Demonstracao exige modo explicito.
  const organicAvailable = data.organicOrigin === "supabase" || isDemoMode;
  const newFollowers = organicAvailable ? instagram.current.new_followers + facebook.current.new_followers : null;
  const prevFollowers = organicAvailable && data.organicPrevRows?.length ? instagram.previous.new_followers + facebook.previous.new_followers : null;
  const sparkSpend = series.map((d) => d.spend);
  const sparkLeads = series.map((d) => d.leads);
  const sparkCpl = series.flatMap((d) => d.cpl == null ? [] : [d.cpl]);
  const orgSpark = useMemo(() => {
    if (!organicAvailable) return [];
    const m = new Map<string, number>();
    data.organicRows.forEach((r) => m.set(r.date, (m.get(r.date) ?? 0) + r.new_followers));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v);
  }, [data.organicRows, organicAvailable]);
  const chartData = executiveDailySeries(data.current, range, metric);
  const fmt = (n: number) => metric === "leads" ? conversionCount(n) : money(n);
  const channelMix = [
    { name: "Meta Ads", channel: "meta_ads" as const, color: colors.meta },
    { name: "Google Ads", channel: "google_ads" as const, color: colors.google },
  ].map(({ name, channel, color }) => {
    const rows = byChannel(data.current, channel);
    return { name, color, result: rows.length ? totals(rows) : null };
  });

  // Vendas. Dois blocos de natureza diferente, que o dashboard não mistura:
  // o resultado do período (contratos e receita, informados) e a foto do kanban
  // (oportunidades paradas em cada etapa hoje). Não existe aqui conversão
  // lead → contrato nem projeção de receita: o estoque do kanban não sustenta
  // nenhuma das duas, e os leads de mídia do período não são o denominador dos
  // contratos fechados nele (quem fechou hoje entrou meses atrás).
  const crmFranchise = data.crm.franchise;
  const crmCondominium = data.crm.condominium;
  const salesContracts = crmFranchise.contracts != null && crmCondominium.contracts != null ? crmFranchise.contracts + crmCondominium.contracts : null;
  const salesRevenue = crmFranchise.revenue != null && crmCondominium.revenue != null ? crmFranchise.revenue + crmCondominium.revenue : null;
  const salesOpen = crmFranchise.open_opportunities != null && crmCondominium.open_opportunities != null ? crmFranchise.open_opportunities + crmCondominium.open_opportunities : null;

  return (
    <div className="view-enter">
      <div className="view-head">
        <div>
          <span className="eyebrow"><i style={{ background: "var(--gold)" }} />Maria Gasolina Express · {shortDate(range.start)} a {shortDate(range.end)}</span>
          <h1>O crescimento da rede, <em>em uma tela</em></h1>
          <p>Expansão de franquias, captação de Places e presença orgânica lado a lado, com o ritmo do mês contra as metas.</p>
        </div>
      </div>

      {isDemoMode && <div className="demo-note" role="status"><AlertTriangle size={16} /><span><b>Modo demonstração.</b> Os indicadores de mídia, orgânico e CRM são ilustrativos.</span></div>}
      {!isDemoMode && data.manualSettingsSaved === false && <p className="manual-foot" role="status">Metas de referência inicial, ainda não confirmadas pela operação em Metas e ajustes.</p>}

      {data.diagnostics && <CommercialCoverage data={data.diagnostics} />}

      <div className="grid grid-4">
        <Kpi label="Investimento em mídia" value={data.current.length ? all.current.spend : null} previous={data.previous.length ? all.previous.spend : null} format={money} accent="red" icon={<Wallet size={17} />} spark={sparkSpend} />
        <Kpi label="Leads gerados (todas as frentes)" value={data.current.length ? all.current.leads : null} previous={data.previous.length ? all.previous.leads : null} format={conversionCount} accent="gold" icon={<Target size={17} />} spark={sparkLeads} />
        <Kpi label="Custo por lead médio" value={all.current.cpl} previous={all.previous.cpl} format={money} accent="green" icon={<Zap size={17} />} lowerIsBetter spark={sparkCpl} />
        <Kpi label="Novos seguidores (IG + FB)" value={newFollowers} previous={prevFollowers} format={integer} accent="violet" icon={<UserPlus size={17} />} spark={orgSpark} hideDelta={!organicAvailable} foot={organicAvailable ? undefined : "Integração orgânica pendente"} />
      </div>

      <div className={showMonthlyPacing ? "grid grid-hero" : "grid"} style={{ marginTop: 14 }}>
        <NetworkHero />
        {showMonthlyPacing && <MonthlyPacing data={data} range={range} pacing={pacing} />}
      </div>

      <div className="grid grid-wide" style={{ marginTop: 14 }}>
        <Panel className="fill-chart" title="Evolução diária por frente" description="Como cada frente respondeu ao longo do período" actions={<Segmented value={metric} onChange={setMetric} options={[{ id: "leads", label: "Leads" }, { id: "spend", label: "Investimento" }, { id: "cpl", label: "CPL" }]} />}>
          <div className="chart-box h-320">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gF" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colors.red} stopOpacity=".45" /><stop offset="100%" stopColor={colors.red} stopOpacity="0" /></linearGradient>
                  <linearGradient id="gC" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colors.gold} stopOpacity=".45" /><stop offset="100%" stopColor={colors.gold} stopOpacity="0" /></linearGradient>
                </defs>
                <CartesianGrid stroke={colors.grid} vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: colors.tick, fontSize: 10.5 }} dy={8} minTickGap={24} />
                <YAxis tickLine={false} axisLine={false} width={54} tick={{ fill: colors.tick, fontSize: 10 }} tickFormatter={(v) => (metric === "leads" ? compact(Number(v)) : money(Number(v)).replace(",00", ""))} />
                <Tooltip content={<ChartTip format={fmt} />} cursor={{ stroke: colors.tick, strokeDasharray: "3 3" }} />
                <Area type="linear" dataKey="Places" stroke={colors.gold} strokeWidth={2.5} fill="url(#gC)" isAnimationActive animationDuration={1400} />
                <Area type="linear" dataKey="Expansão" stroke={colors.red} strokeWidth={2.5} fill="url(#gF)" isAnimationActive animationDuration={1400} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="legend" style={{ marginTop: 8 }}><span><i style={{ background: colors.gold }} />Places</span><span><i style={{ background: colors.red }} />Expansão</span></div>
        </Panel>
        {/* Coluna lateral: os dois painéis se esticam para fechar com a altura do gráfico. */}
        <div className="panel-stack panel-stack-fill">
          <Panel title="Origem dos leads" description="Volume de mídia paga no período">
            <div className="bar-list">
              {channelMix.map(channel => {
                const leads = channel.result?.leads;
                const share = leads != null && all.current.leads > 0 ? leads * 100 / all.current.leads : null;
                return <div className="bar-item" key={channel.name} style={{ "--bc": channel.color } as React.CSSProperties}>
                  <span className="name"><i />{channel.name}</span>
                  <span className="val"><b>{conversionCount(leads)}</b>{share != null && ` · ${percent(share)}`} · {money(channel.result?.spend)}</span>
                  <div className="track"><span style={{ width: `${share ?? 0}%` }} /></div>
                </div>;
              })}
            </div>
            <p className="manual-foot">Total de leads: {data.current.length ? conversionCount(all.current.leads) : "—"}</p>
          </Panel>
          <Panel title="Eficiência por frente" description="Custo por lead em relação às metas estabelecidas.">
            <div className="grid grid-2" style={{ gap: 10 }}>
              <CplGoal label="CPL Places" value={places.current.cpl} previous={places.prevRows.length ? places.previous.cpl : null} goal={data.configuredGoals?.cpl_condominium} accent="var(--gold)" />
              <CplGoal label="CPL Expansão" value={franchise.current.cpl} previous={franchise.prevRows.length ? franchise.previous.cpl : null} goal={data.configuredGoals?.cpl_franchise} accent="var(--red)" />
            </div>
          </Panel>
        </div>
      </div>

      <PeriodTrends range={range} today={today} paidRows={data.paidRows} organicRows={data.organicRows}
        organicAvailable={organicAvailable} onExpansion={() => onNavigate("franchise")}
        onPlaces={() => {
          const table = placesTable.current;
          if (!table) return;
          table.open = true;
          table.querySelector("summary")?.focus();
          table.scrollIntoView({ block: "start" });
        }} />

      <details ref={placesTable} className="unavailable-section" style={{ marginTop: 14 }}>
        <summary><span>Campanhas de Places</span></summary>
        <div className="unavailable-section-content">
          <CampaignTable campaigns={data.placesCampaigns} resetToken={`${range.start}|${range.end}`} />
        </div>
      </details>

      <div className="section-title" style={{ marginTop: 22 }}>
        <div><h2>Vendas</h2><p>Franquias e Condomínios · resultado informado do período e snapshot atual, sem misturar suas naturezas. As demais frentes estão em Vendas.</p></div>
        <span className="badge sky">{isDemoMode ? "Dados comerciais de exemplo" : crmFranchise.snapshot_available || crmCondominium.snapshot_available || crmFranchise.results_available || crmCondominium.results_available ? "Dados inseridos manualmente" : "Aguardando preenchimento manual."}</span>
      </div>
      <div className="grid grid-4">
        <Kpi label="Contratos no período" value={salesContracts} format={integer} hideDelta accent="sky" icon={<FileSignature size={16} />} foot={salesContracts == null ? "Aguardando preenchimento manual." : `${integer(crmFranchise.contracts)} franquias · ${integer(crmCondominium.contracts)} condomínios`} />
        <Kpi label="Receita no período" value={salesRevenue} format={money} accent="green" icon={<BadgeDollarSign size={16} />} hideDelta foot={salesRevenue != null ? "informada nas duas frentes" : "Aguardando preenchimento manual."} />
        <Kpi label="Oportunidades abertas" value={salesOpen} format={integer} accent="gold" icon={<PiggyBank size={16} />} hideDelta foot={salesOpen == null ? !crmFranchise.snapshot_available || !crmCondominium.snapshot_available ? "Aguardando preenchimento manual." : "Dados das etapas incompletos." : undefined} />
        <Kpi label="Ticket médio · Expansão" value={crmFranchise.avg_ticket} format={money} accent="red" icon={<Target size={16} />} hideDelta foot={crmFranchise.avg_ticket_realized ? "realizado: receita ÷ contratos" : crmFranchise.avg_ticket == null ? "Aguardando preenchimento manual." : "referência informada"} />
      </div>
      <div style={{ marginTop: 14 }}><Panel title="Pipeline por etapa · Expansão" description={crmFranchise.snapshot_updated_at ? `Atualizado em ${dateTime(crmFranchise.snapshot_updated_at)}` : "Snapshot comercial"}>
        <p className="manual-foot">Os valores representam o estoque de registros em cada etapa, não a conversão entre etapas.</p>
        {!crmFranchise.snapshot_available && <p className="manual-foot" role="status">Aguardando preenchimento manual.</p>}
        <Funnel stages={crmFranchise.stages} color={colors.red} format={integer} dense showShare={false} />
      </Panel></div>



    </div>
  );
}

export function MiniStat({ label, value, format, accent, previous, lowerIsBetter }: { label: string; value: number | null; format: (n: number) => string; accent?: string; previous?: number | null; lowerIsBetter?: boolean }) {
  return (
    <div style={{ padding: "12px 14px", borderRadius: 12, background: "color-mix(in srgb, var(--bg) 40%, transparent)", border: "1px solid var(--line)", borderLeft: accent ? `3px solid ${accent}` : undefined }}>
      <small style={{ display: "block", color: "var(--muted)", fontSize: 10, textTransform: "uppercase", letterSpacing: ".08em", fontWeight: 800 }}>{label}</small>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, flexWrap: "wrap" }}><b style={{ fontSize: 18, fontWeight: 750, letterSpacing: "-.02em", fontVariantNumeric: "tabular-nums" }}><AnimatedNumber value={value} format={format} /></b><Delta current={value} previous={previous} lowerIsBetter={lowerIsBetter} /></div>
      <ComparisonReference previous={previous} format={format} />
    </div>
  );
}

function CplGoal({ label, value, previous, goal, accent }: { label: string; value: number | null; previous: number | null; goal?: number; accent: string }) {
  const validGoal = goal != null && Number.isFinite(goal) && goal > 0;
  return <div style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid var(--line)", borderLeft: `3px solid ${accent}` }}>
    <small>{label}</small>
    <div><b>{money(value)}</b> <Delta current={value} previous={previous} lowerIsBetter /></div>
    <ComparisonReference previous={previous} format={money} />
    <small className="manual-foot">Meta de CPL: {validGoal ? money(goal) : "—"}</small>
    {value != null && <div style={{ color: validGoal ? value <= goal ? "var(--green-text)" : "var(--red-text)" : "var(--muted)" }}>{!validGoal ? "Meta não definida" : value <= goal ? "Dentro da meta" : "Acima da meta"}</div>}
  </div>;
}
