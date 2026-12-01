import { AlertTriangle, ArrowRight, BadgeDollarSign, FileSignature, PiggyBank, Target, UserPlus, Wallet, Zap } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnimatedNumber, BarList, ChartTip, Delta, Kpi, Pacing, Panel, Segmented, Sparkline, useTilt } from "../components/ui/primitives";
import { CampaignTable } from "../components/CampaignTable";
import { CommercialCoverage } from "../components/CommercialCoverage";
import { NetworkHero } from "../components/NetworkHero";
import { isDemoMode } from "../lib/api";
import { compact, conversionCount, integer, money, percent, shortDate } from "../lib/format";
import { useGoals } from "../lib/goals";
import { byChannel, dailySeries, monthProgress, totals } from "../lib/metrics";
import { frontMeta, useChartColors, type DashboardData } from "../lib/use-dashboard";
import type { AppView, DateRange } from "../types";

export function ExecutiveView({ data, range, onNavigate }: { data: DashboardData; range: DateRange; onNavigate: (v: AppView) => void }) {
  const goals = useGoals();
  const colors = useChartColors();
  const [metric, setMetric] = useState<"leads" | "spend" | "cpl">("leads");
  const organicTilt = useTilt<HTMLElement>(6);
  const { all, franchise, places, instagram, facebook, delivery } = data;
  const placesTable = useRef<HTMLDetailsElement>(null);
  const series = useMemo(() => dailySeries(data.current), [data.current]);
  const month = monthProgress(range);
  const monthRows = useMemo(() => data.current.filter((r) => r.date.slice(0, 7) === range.end.slice(0, 7)), [data.current, range.end]);
  const monthSpend = monthRows.reduce((s, r) => s + r.spend, 0);
  const monthLeadsF = monthRows.filter((r) => r.front === "franchise").reduce((s, r) => s + r.leads, 0);
  const monthLeadsC = monthRows.filter((r) => r.front === "condominium").reduce((s, r) => s + r.leads, 0);
  // Apenas fontes reais entram na visao operacional. Demonstracao exige modo explicito.
  const organicAvailable = data.organicOrigin === "supabase" || isDemoMode;
  const newFollowers = organicAvailable ? instagram.current.new_followers + facebook.current.new_followers : null;
  const prevFollowers = organicAvailable ? instagram.previous.new_followers + facebook.previous.new_followers : null;
  const sparkSpend = series.map((d) => d.spend);
  const sparkLeads = series.map((d) => d.leads);
  const sparkCpl = series.flatMap((d) => d.cpl == null ? [] : [d.cpl]);
  const orgSpark = useMemo(() => {
    if (!organicAvailable) return [];
    const m = new Map<string, number>();
    data.organicRows.forEach((r) => m.set(r.date, (m.get(r.date) ?? 0) + r.new_followers));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v);
  }, [data.organicRows, organicAvailable]);
  const chartData = series.map((d) => ({ label: shortDate(d.date), Franquias: metric === "leads" ? d.franchise : metric === "spend" ? d.spend_franchise : d.franchise ? d.spend_franchise / d.franchise : null, Places: metric === "leads" ? d.places : metric === "spend" ? d.spend_places : d.places ? d.spend_places / d.places : null }));
  const fmt = (n: number) => (metric === "leads" ? conversionCount(n) : money(n));
  const channelMix = [
    { name: "Meta Ads", channel: "meta_ads" as const, color: colors.meta },
    { name: "Google Ads", channel: "google_ads" as const, color: colors.google },
  ].flatMap(({ name, channel, color }) => {
    const rows = byChannel(data.current, channel);
    if (!rows.length) return [];
    const { leads, spend } = totals(rows);
    return [{ name, value: leads, color, hint: money(spend) }];
  });
  if (organicAvailable) channelMix.push({
    name: "Orgânico (DMs + perfil)", value: instagram.current.dms + facebook.current.dms,
    color: colors.violet, hint: "sem custo de mídia",
  });

  // Tendências: metade recente do período contra a metade anterior, para enxergar
  // evolução ou regressão sem esperar a virada do período de comparação completo.
  const split = (values: number[]) => {
    const half = Math.floor(values.length / 2);
    return [values.slice(0, half), values.slice(half)] as const;
  };
  const sum = (a: number[]) => a.length ? a.reduce((s, v) => s + v, 0) : null;
  const costPerLead = (spend: number[], leads: number[]) => {
    const totalLeads = sum(leads);
    return totalLeads ? (sum(spend) ?? 0) / totalLeads : null;
  };
  const [spendA, spendB] = split(sparkSpend);
  const [leadsA, leadsB] = split(sparkLeads);
  const [followA, followB] = split(orgSpark);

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
  const openByStage = crmFranchise.stages.filter((stage) => stage.kind === "commercial" && stage.count != null && stage.count > 0);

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

      <div className="grid grid-hero" style={{ marginTop: 14 }}>
        <NetworkHero />
        <Panel title="Ritmo do mês contra as metas" description={`Dia ${month.elapsed} de ${month.daysInMonth} · metas editáveis em Metas e ajustes`}>
          <div className="pacing-list">
            <Pacing label="Verba de mídia" actual={monthSpend} goal={goals.media_budget} ratio={month.ratio} color="var(--red)" format={money} lowerIsBetter />
            <Pacing label="Leads · Franquias" actual={monthLeadsF} goal={goals.leads_franchise} ratio={month.ratio} color="var(--red)" format={integer} />
            <Pacing label="Leads · Condomínios" actual={monthLeadsC} goal={goals.leads_condominium} ratio={month.ratio} color="var(--gold)" format={integer} />
            <Pacing label="Posts publicados" actual={delivery.posts_published} goal={goals.posts} ratio={month.ratio} color="var(--violet)" format={integer} />
            <Pacing label="Stories publicados" actual={delivery.stories_published} goal={goals.stories} ratio={month.ratio} color="var(--violet)" format={integer} />
          </div>
        </Panel>
      </div>

      <div className="section-title" style={{ marginTop: 22 }}>
        <div><h2>Tendências</h2><p>Metade recente do período contra a metade anterior — evolução ou regressão de cada indicador, sem esperar o fim do mês.</p></div>
      </div>
      {/* Só indicadores com série diária real. Contratos e receita saíram daqui:
          são um número único do período informado, sem histórico mensal no CRM
          para comparar — a série anterior vinha de leads × taxa do funil. */}
      <div className="grid grid-4">
        <Kpi label="Investimento" value={sum(spendB)} previous={sum(spendA)} format={money} accent="red" icon={<Wallet size={15} />} spark={sparkSpend} foot="metade recente vs. anterior" lowerIsBetter />
        <Kpi label="Leads" value={sum(leadsB)} previous={sum(leadsA)} format={conversionCount} accent="gold" icon={<Target size={15} />} spark={sparkLeads} foot="metade recente vs. anterior" />
        <Kpi label="Custo por lead" value={costPerLead(spendB, leadsB)} previous={costPerLead(spendA, leadsA)} format={money} accent="green" icon={<Zap size={15} />} spark={sparkCpl} foot="metade recente vs. anterior" lowerIsBetter />
        <Kpi label="Novos seguidores" value={organicAvailable ? sum(followB) : null} previous={organicAvailable ? sum(followA) : null} format={integer} accent="violet" icon={<UserPlus size={15} />} spark={orgSpark} hideDelta={!organicAvailable} foot={organicAvailable ? "metade recente vs. anterior" : "Integração orgânica pendente"} />
      </div>

      <div className="grid grid-3" style={{ marginTop: 14 }}>
        <FrontCard front="franchise" totals={franchise.current} previous={franchise.previous} spark={dailySeries(franchise.rows).map((d) => d.leads)} onClick={() => onNavigate("franchise")} />
        <FrontCard front="places" totals={places.current} previous={places.previous} spark={dailySeries(places.rows).map((d) => d.leads)} onClick={() => {
          const table = placesTable.current;
          if (!table) return;
          table.open = true;
          table.querySelector("summary")?.focus();
          table.scrollIntoView({ block: "start" });
        }} />
        <article ref={organicTilt.ref} onMouseMove={organicTilt.onMouseMove} onMouseLeave={organicTilt.onMouseLeave} className="front-card tilt organic" onClick={() => onNavigate("organic")} role="link" tabIndex={0}>
          <div className="front-card-head"><h3><i />Orgânico · Instagram e Facebook</h3><ArrowRight size={18} /></div>
          {organicAvailable ? <>
          <div className="front-main"><strong><AnimatedNumber value={instagram.current.followers + facebook.current.followers} format={compact} /></strong><small>seguidores somados</small></div>
          <Sparkline className="front-spark" points={orgSpark} color="#9b7bff" />
          <div className="front-meta">
            <div><small>Novos seguidores</small><b>{newFollowers == null ? "—" : integer(newFollowers)}</b></div>
            <div><small>Engajamento IG</small><b>{percent(instagram.current.engagement_rate)}</b></div>
            <div><small>DMs recebidas</small><b>{integer(instagram.current.dms + facebook.current.dms)}</b></div>
          </div>
          </> : <div className="empty-state" role="status">Integração orgânica pendente. Dados reais de Instagram e Facebook ainda não disponíveis.</div>}
        </article>
      </div>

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
        <Kpi label="Receita no período" value={(salesRevenue != null && salesRevenue > 0) ? salesRevenue : null} format={money} accent="green" icon={<BadgeDollarSign size={16} />} hideDelta foot={(salesRevenue != null && salesRevenue > 0) ? "informada nas duas frentes" : "Aguardando preenchimento manual."} />
        <Kpi label="Oportunidades abertas" value={salesOpen} format={integer} accent="gold" icon={<PiggyBank size={16} />} hideDelta foot={`${integer(crmFranchise.open_opportunities)} franquias · ${integer(crmCondominium.open_opportunities)} condomínios`} />
        <Kpi label="Ticket médio · franquias" value={(crmFranchise.avg_ticket != null && crmFranchise.avg_ticket > 0) ? crmFranchise.avg_ticket : null} format={money} accent="red" icon={<Target size={16} />} hideDelta foot={crmFranchise.avg_ticket_realized ? "realizado: receita ÷ contratos" : crmFranchise.avg_ticket == null ? "Aguardando preenchimento manual." : "referência informada"} />
      </div>
      <div className="grid grid-wide" style={{ marginTop: 14 }}>
        <Panel title="Pipeline aberto por etapa · Franquias" description="Oportunidades paradas em cada coluna do kanban hoje. É estoque: a diferença entre duas colunas não é perda de uma para a outra.">
          {openByStage.length ? (
            <BarList items={openByStage.map((stage) => ({ name: stage.name, value: stage.count!, color: colors.red }))} format={integer} />
          ) : (
            <div className="empty-state">{crmFranchise.snapshot_available ? "Nenhuma oportunidade aberta informada." : "Aguardando preenchimento manual."}</div>
          )}
        </Panel>
        <Panel className="fill-body" title="Resultado do período" description="Contratos fechados e receita informados para o período de referência">
          {(salesContracts != null && salesContracts > 0) || (salesRevenue != null && salesRevenue > 0) ? (
            <div className="proj-compare">
              <div className="proj-bar"><span>Franquias</span><div className="proj-track"><div className="proj-fill won" style={{ width: `${Math.min(100, (salesContracts != null && salesContracts > 0) ? ((crmFranchise.contracts ?? 0) * 100) / salesContracts : 0)}%` }} /></div><b>{integer(crmFranchise.contracts)}</b></div>
              <div className="proj-bar"><span>Condomínios</span><div className="proj-track"><div className="proj-fill won" style={{ width: `${Math.min(100, (salesContracts != null && salesContracts > 0) ? ((crmCondominium.contracts ?? 0) * 100) / salesContracts : 0)}%` }} /></div><b>{integer(crmCondominium.contracts)}</b></div>
              <div className="proj-total"><span>Receita somada no período</span><strong>{money(salesRevenue)}</strong></div>
            </div>
          ) : (
            <div className="empty-state" style={{ flexDirection: "column", gap: 6, textAlign: "center" }}>
              <strong style={{ color: "var(--text-2)", fontSize: 12 }}>{crmFranchise.results_available && crmCondominium.results_available ? "Nenhum resultado informado" : "Aguardando preenchimento manual."}</strong>
              <span>Os resultados comerciais serão exibidos quando houver registros associados. Não são inferidos dos leads de mídia.</span>
            </div>
          )}
        </Panel>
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
                <Area type="monotone" dataKey="Franquias" stroke={colors.red} strokeWidth={2.5} fill="url(#gF)" stackId={metric === "cpl" ? undefined : "a"} connectNulls isAnimationActive animationDuration={1400} />
                <Area type="monotone" dataKey="Places" stroke={colors.gold} strokeWidth={2.5} fill="url(#gC)" stackId={metric === "cpl" ? undefined : "a"} connectNulls isAnimationActive animationDuration={1400} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="legend" style={{ marginTop: 8 }}><span><i style={{ background: colors.red }} />Franquias</span><span><i style={{ background: colors.gold }} />Places</span></div>
        </Panel>
        {/* Coluna lateral: os dois painéis se esticam para fechar com a altura do gráfico. */}
        <div className="panel-stack panel-stack-fill">
          <Panel title="Origem dos leads" description={organicAvailable ? "Volume por canal no período" : "Volume de mídia paga no período"}>
            <BarList items={channelMix} format={conversionCount} />
          </Panel>
          <Panel title="Eficiência por frente" description="CPL e taxa de conversão de clique em lead">
            <div className="grid grid-2" style={{ gap: 10 }}>
              <MiniStat label="CPL franquias" value={franchise.current.cpl} format={money} accent="var(--red)" delta={<Delta current={franchise.current.cpl} previous={franchise.previous.cpl} lowerIsBetter />} />
              <MiniStat label="CPL Places" value={places.current.cpl} format={money} accent="var(--gold)" delta={<Delta current={places.current.cpl} previous={places.previous.cpl} lowerIsBetter />} />
              <MiniStat label="Conversão franquias" value={franchise.current.conv_rate} format={percent} accent="var(--red)" />
              <MiniStat label="Conversão Places" value={places.current.conv_rate} format={percent} accent="var(--gold)" />
            </div>
          </Panel>
        </div>
      </div>

    </div>
  );
}

function FrontCard({ front, totals, previous, spark, onClick }: { front: "franchise" | "places"; totals: DashboardData["franchise"]["current"]; previous: DashboardData["franchise"]["previous"]; spark: number[]; onClick: () => void }) {
  const meta = front === "franchise" ? frontMeta.franchise : { label: "Places", leadWord: "leads" };
  const tilt = useTilt<HTMLElement>(6);
  return (
    <article ref={tilt.ref} onMouseMove={tilt.onMouseMove} onMouseLeave={tilt.onMouseLeave} className={`front-card tilt ${front === "places" ? "condominium" : front}`} onClick={onClick} role="link" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onClick()}>
      <div className="front-card-head"><h3><i />{meta.label}</h3><ArrowRight size={18} /></div>
      <div className="front-main"><strong><AnimatedNumber value={spark.length ? totals.leads : null} format={conversionCount} /></strong><small>{meta.leadWord} no período</small></div>
      <Sparkline className="front-spark" points={spark} color={front === "franchise" ? "#d8443a" : "#e9ad3f"} />
      <div className="front-meta">
        <div><small>Investimento</small><b>{money(spark.length ? totals.spend : null)}</b></div>
        <div><small>CPL</small><b>{money(totals.cpl)}</b></div>
        <div><small>vs. anterior</small><b><Delta current={spark.length ? totals.leads : null} previous={previous.leads} /></b></div>
      </div>
    </article>
  );
}

export function MiniStat({ label, value, format, accent, delta }: { label: string; value: number | null; format: (n: number) => string; accent?: string; delta?: React.ReactNode }) {
  return (
    <div style={{ padding: "12px 14px", borderRadius: 12, background: "color-mix(in srgb, var(--bg) 40%, transparent)", border: "1px solid var(--line)", borderLeft: accent ? `3px solid ${accent}` : undefined }}>
      <small style={{ display: "block", color: "var(--muted)", fontSize: 10, textTransform: "uppercase", letterSpacing: ".08em", fontWeight: 800 }}>{label}</small>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, flexWrap: "wrap" }}><b style={{ fontSize: 18, fontWeight: 750, letterSpacing: "-.02em", fontVariantNumeric: "tabular-nums" }}><AnimatedNumber value={value} format={format} /></b>{delta}</div>
    </div>
  );
}
