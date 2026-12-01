import { CommercialFunnelPanel } from "../components/CommercialFunnelPanel";
import { AlertCircle, ArrowLeftRight, ArrowRight, ChevronDown, Eye, Info, MousePointerClick, Percent, Target, Wallet, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnimatedNumber, BarList, ChartTip, Delta, Kpi, Pacing, Panel, Segmented, Skeleton, useTilt } from "../components/ui/primitives";
import { compact, conversionCount, integer, money, percent } from "../lib/format";
import { useGoals } from "../lib/goals";
import { byChannel, dailySeries, monthProgress, totals, weeklySeries } from "../lib/metrics";
import { CREATIVE_RANKING_LIMIT, CREATIVE_RANKING_PREVIEW, creativeCategory, rankCreatives, type CreativeCategory } from "../lib/creatives";
import { useChartColors, type DashboardData } from "../lib/use-dashboard";
import type { FrontDaily, AppView, CommercialFront, Creative, DateRange, AdditionalPlaceFront } from "../types";
import { commercialFronts, isAdditionalPlaceFront, isPlaceFront } from "../lib/fronts";
import { PlaceComparisonView } from "./PlaceComparisonView";
import type { ChannelFilter } from "../lib/detail-rows";
import { DetailExplorer } from "./DetailExplorer";
import { ImageLightbox } from "../components/ImageLightbox";
import { viewableImage } from "../lib/media";
import { previewQuality } from "../lib/preview-quality";
import { MiniStat } from "./Executive";
import { frontPerformanceSeries } from "../lib/front-performance";
import { FrontPerformanceTooltip } from "../components/FrontPerformanceTooltip";

interface FrontViewProps {
  front: CommercialFront;
  data?: DashboardData;
  range: DateRange;
  onNavigate: (v: AppView) => void;
}

interface FrontControls {
  channelFilter: ChannelFilter;
  onChannelChange: (channel: ChannelFilter) => void;
  onCompare?: () => void;
  compareButton?: RefObject<HTMLButtonElement | null>;
}

export function FrontView({ front, data, range, onNavigate }: FrontViewProps) {
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [comparisonOrigin, setComparisonOrigin] = useState<CommercialFront | null>(null);
  const compareButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { setComparisonOrigin(null); }, [front]);
  const comparing = comparisonOrigin === front && isPlaceFront(front);
  const controls: FrontControls = { channelFilter, onChannelChange: setChannelFilter, compareButton, onCompare: isPlaceFront(front) ? () => setComparisonOrigin(front) : undefined };
  if (!isAdditionalPlaceFront(front) && !data) throw new Error("Uma frente conectada precisa dos dados do dashboard.");
  const available = !!data?.[front]?.rows.length || !!data?.[front]?.prevRows.length;
  const showUnavailable = isAdditionalPlaceFront(front) && !available;
  const blocked = !showUnavailable && Boolean(data?.isError || data?.isLoading);
  return <>
    {/* Manter a análise montada preserva escala, detalhamento e demais filtros locais. */}
    <div hidden={comparing || blocked} data-testid="front-individual">
      {showUnavailable ? <UnavailableFrontView key={front} front={front} range={range} summary={data?.crm?.[front]} source={data} {...controls} /> : data?.[front] ? <ConnectedFrontView front={front} data={data} range={range} onNavigate={onNavigate} {...controls} /> : null}
    </div>
    {!comparing && blocked && (data?.isError ? (
      <div className="screen-state error" style={{ minHeight: "60vh" }}><AlertCircle size={30} /><h1>Não foi possível carregar os dados</h1><p>{data.error?.message ?? "Tente novamente em alguns instantes."}</p><button type="button" className="primary-button" onClick={data.refetch}>Tentar novamente</button></div>
    ) : <div className="grid grid-4"><Skeleton height={140} /><Skeleton height={140} /><Skeleton height={140} /><Skeleton height={140} /><Skeleton height={420} className="span-2" /><Skeleton height={420} className="span-2" /></div>)}
    {comparing && isPlaceFront(front) && <PlaceComparisonView key={front} origin={front} data={data} range={range} channelFilter={channelFilter} onChannelChange={setChannelFilter} onClose={() => { setComparisonOrigin(null); requestAnimationFrame(() => compareButton.current?.focus()); }} />}
  </>;
}

function FrontHeader({ front, channelFilter, onChannelChange, onCompare, compareButton, available }: { front: CommercialFront; available?: boolean } & FrontControls) {
  const meta = commercialFronts[front];
  return <div className="view-head">
    <div>
      <span className="eyebrow"><i style={{ background: meta.color }} />{meta.description}</span>
      <h1>{meta.title}{meta.emphasis && <> <em>{meta.emphasis}</em></>}</h1>
      <p>{available && isAdditionalPlaceFront(front) ? "Campanhas, anúncios e indicadores desta frente no período." : meta.introduction}</p>
    </div>
    <div className="front-analysis-controls">
      <Segmented value={channelFilter} onChange={onChannelChange} options={[{ id: "all", label: "Visão geral" }, { id: "meta_ads", label: "Meta Ads" }, { id: "google_ads", label: "Google Ads" }]} />
      {onCompare && <button ref={compareButton} type="button" className="secondary-button" onClick={onCompare}><ArrowLeftRight size={16} />Comparar frentes</button>}
    </div>
  </div>;
}

function UnavailableFrontView({ front, range, channelFilter, onChannelChange, onCompare, compareButton, summary, source }: { front: AdditionalPlaceFront; range: DateRange; summary?: import("../types").CrmSummary; source?: DashboardData } & FrontControls) {
  const [chartMode, setChartMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const meta = commercialFronts[front];
  const empty = <div className="empty-state">Dados ainda não disponíveis para esta frente.</div>;
  return <div className="view-enter" data-testid="unavailable-front" data-front={front}>
    <FrontHeader front={front} channelFilter={channelFilter} onChannelChange={onChannelChange} onCompare={onCompare} compareButton={compareButton} />
    <div className="demo-note" role="status"><Info size={15} />
      {source?.isError ? <span>Falha ao consultar os dados de mídia desta frente. <button type="button" className="secondary-button" onClick={source.refetch}>Tentar novamente</button></span>
        : <span>{source?.isLoading ? "Carregando os dados de mídia desta frente." : "Dados ainda não disponíveis para esta frente."}</span>}
    </div>
    <div className="unavailable-sections">
      <details className="unavailable-section">
        <summary><span>Indicadores de mídia<small>Sem dados associados · expandir para consultar as seções</small></span><ChevronDown size={16} aria-hidden /></summary>
        <div className="unavailable-section-content">
          <div className="grid grid-6 kpi-grid-empty">
            <Kpi label="Investimento" value={null} format={money} accent={meta.accent} icon={<Wallet size={16} />} hideDelta foot="Sem dados associados" />
            <Kpi label="Leads" value={null} format={conversionCount} accent={meta.accent} icon={<Target size={16} />} hideDelta foot="Sem dados associados" />
            <Kpi label="Custo por lead" value={null} format={money} accent="green" icon={<Zap size={16} />} hideDelta foot="Sem dados associados" />
            <Kpi label="Conversão clique → lead" value={null} format={percent} accent="sky" icon={<Percent size={16} />} hideDelta foot="Sem dados associados" />
            <Kpi label="Cliques" value={null} format={integer} accent="navy" icon={<MousePointerClick size={16} />} hideDelta foot="Sem dados associados" />
            <Kpi label="Impressões" value={null} format={compact} accent="navy" icon={<Eye size={16} />} hideDelta foot="Sem dados associados" />
          </div>
          <div className="grid grid-hero" style={{ marginTop: 14 }}>
            <Panel title="Leads e investimento ao longo do tempo" actions={<Segmented value={chartMode} onChange={setChartMode} options={[{ id: "daily", label: "Diário" }, { id: "weekly", label: "Semanal" }, { id: "monthly", label: "Mensal" }]} />}><div className="chart-box empty-chart">{empty}</div></Panel>
            <Panel title="Metas do mês">{empty}</Panel>
          </div>
          <div className="grid grid-3" style={{ marginTop: 14 }}>
            <Panel title="Meta Ads" badge={<span className="chip meta">Meta</span>}>{empty}</Panel>
            <Panel title="Google Ads" badge={<span className="chip google">Google</span>}>{empty}</Panel>
            <Panel title="Leads por semana">{empty}</Panel>
          </div>
        </div>
      </details>
      <details className="unavailable-section">
        <summary><span>Campanhas e detalhamento<small>Níveis e filtros disponíveis · sem campanhas vinculadas</small></span><ChevronDown size={16} aria-hidden /></summary>
        <div className="unavailable-section-content">
          <DetailExplorer front={front} range={range} channelFilter={channelFilter} campaigns={[]} />
        </div>
      </details>
      <details className="unavailable-section">
        <summary><span>Criativos<small>Sem anúncios associados a esta frente</small></span><ChevronDown size={16} aria-hidden /></summary>
        <div className="unavailable-section-content">
          <CreativeSection key={front} creatives={[]} />
        </div>
      </details>
    </div>
    <div style={{ marginTop: 24 }}><CommercialFunnelPanel front={front} summary={summary} /></div>
  </div>;
}

function ConnectedFrontView({ front, data, range, onNavigate, channelFilter, onChannelChange, onCompare, compareButton }: { front: CommercialFront; data: DashboardData; range: DateRange; onNavigate: (v: AppView) => void } & FrontControls) {
  const meta = commercialFronts[front];
  const colors = useChartColors();
  const goals = useGoals();
  const bundle = data[front];
  const { current, rows, prevRows } = bundle;
  const [chartMode, setChartMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [chartTooltipTrigger, setChartTooltipTrigger] = useState<"hover" | "click">("hover");
  const filteredRows = useMemo(
  () =>
    channelFilter === "all"
      ? rows
      : rows.filter((r) => r.channel === channelFilter),
  [rows, channelFilter],
);

const filteredPrevRows = useMemo(
  () =>
    channelFilter === "all"
      ? prevRows
      : prevRows.filter((r) => r.channel === channelFilter),
  [prevRows, channelFilter],
);

const hasCurrentRows = filteredRows.length > 0;
const hasPreviousRows = filteredPrevRows.length > 0;

const filteredCurrent = useMemo(
  () => totals(filteredRows),
  [filteredRows],
);

const filteredPrevious = useMemo(
  () => totals(filteredPrevRows),
  [filteredPrevRows],
);
const series = useMemo(
  () => dailySeries(filteredRows),
  [filteredRows],
);

const weeks = useMemo(
  () => weeklySeries(filteredRows),
  [filteredRows],
);

  const month = monthProgress(range);
  const monthRows = filteredRows.filter(
    (r) => r.date.slice(0, 7) === range.end.slice(0, 7),
  );
  const monthLeads = monthRows.reduce((s, r) => s + r.leads, 0);
  const monthSpend = monthRows.reduce((s, r) => s + r.spend, 0);
  const monthCpl = monthLeads ? monthSpend / monthLeads : null;
  const hasGoals = front === "franchise" || front === "condominium";
  const metaLinkClicks = totals(byChannel(filteredRows, "meta_ads")).linkClicks;
  const previousMetaLinkClicks = totals(byChannel(filteredPrevRows, "meta_ads")).linkClicks;
  const campaigns = useMemo(
    () => data.campaigns.filter((c) => c.front === front && (channelFilter === "all" || c.channel === channelFilter)),
    [data.campaigns, front, channelFilter],
  );
  const crm = data.crm[front];
  const accentHex = front === "franchise" ? colors.red : colors.gold;
  const chartData = useMemo(() => frontPerformanceSeries(filteredRows, range, chartMode), [filteredRows, range, chartMode]);
  const chartPeriod = { daily: "do dia", weekly: "da semana (segunda a domingo)", monthly: "do mês" }[chartMode];

  return (
    <div className="view-enter" key={front}>
      <FrontHeader front={front} channelFilter={channelFilter} onChannelChange={onChannelChange} onCompare={onCompare} compareButton={compareButton} available />

      <div className="grid grid-6">
  <Kpi label="Investimento" value={hasCurrentRows ? filteredCurrent.spend : null} previous={hasPreviousRows ? filteredPrevious.spend : null} format={money} accent={meta.accent} icon={<Wallet size={16} />} spark={series.map((d) => d.spend)} />
  <Kpi label={meta.leadWord === "leads" ? "Leads" : `Leads (${meta.leadWord})`} value={hasCurrentRows ? filteredCurrent.leads : null} previous={hasPreviousRows ? filteredPrevious.leads : null} format={conversionCount} accent={meta.accent} icon={<Target size={16} />} spark={series.map((d) => d.leads)} />
  <Kpi label="Custo por lead" value={filteredCurrent.cpl} previous={filteredPrevious.cpl} format={money} accent="green" icon={<Zap size={16} />} lowerIsBetter spark={series.flatMap((d) => d.cpl == null ? [] : [d.cpl])} />
  <Kpi label="Conversão clique → lead" value={filteredCurrent.conv_rate} previous={filteredPrevious.conv_rate} format={percent} accent="sky" icon={<Percent size={16} />} />
  <Kpi label="Cliques" value={hasCurrentRows ? filteredCurrent.clicks : null} previous={hasPreviousRows ? filteredPrevious.clicks : null} format={integer} accent="navy" icon={<MousePointerClick size={16} />} spark={series.map((d) => d.clicks)} />
  <Kpi label="Impressões" value={hasCurrentRows ? filteredCurrent.impressions : null} previous={hasPreviousRows ? filteredPrevious.impressions : null} format={compact} accent="navy" icon={<Eye size={16} />} spark={series.map((d) => d.impressions)} />
</div>

      <div className="grid grid-hero" style={{ marginTop: 14 }}>
        <Panel title="Leads e investimento ao longo do tempo" description={`Barras são leads, a linha é o investimento ${chartPeriod}`} actions={<Segmented value={chartMode} onChange={setChartMode} options={[{ id: "daily", label: "Diário" }, { id: "weekly", label: "Semanal" }, { id: "monthly", label: "Mensal" }]} />}>
          <div className="chart-box h-320" data-testid="front-performance-chart"
            onPointerDown={(event) => setChartTooltipTrigger(event.pointerType === "touch" ? "click" : "hover")}
            onPointerMove={(event) => { if (event.pointerType === "mouse") setChartTooltipTrigger("hover"); }}
            onKeyDown={() => setChartTooltipTrigger("hover")}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={colors.grid} vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: colors.tick, fontSize: 10.5 }} dy={8} minTickGap={22} />
                <YAxis yAxisId="l" allowDecimals={false} tickLine={false} axisLine={false} width={40} tick={{ fill: colors.tick, fontSize: 10 }} />
                <YAxis yAxisId="r" orientation="right" tickLine={false} axisLine={false} width={58} tick={{ fill: colors.tick, fontSize: 10 }} tickFormatter={(v) => money(Number(v)).replace(",00", "")} />
                <Tooltip trigger={chartTooltipTrigger} content={<FrontPerformanceTooltip />} cursor={{ fill: "rgba(255,255,255,.04)" }} />
                <Bar yAxisId="l" dataKey="leads" name="Leads" fill={colors.gold} radius={[6, 6, 0, 0]} maxBarSize={26} isAnimationActive animationDuration={1200} />
                <Line yAxisId="r" type="monotone" dataKey="spend" name="Investimento" stroke={colors.green} strokeWidth={2.5} dot={chartData.length === 1 ? { r: 4, fill: colors.green } : false} isAnimationActive animationDuration={1600} connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="legend" style={{ marginTop: 8 }}><span><i style={{ background: colors.gold }} />Leads</span><span><i style={{ background: colors.green }} />Investimento</span></div>
        </Panel>
        <Panel title={hasGoals ? "Metas do mês" : "Eficiência de mídia"} description={hasGoals ? `Dia ${month.elapsed} de ${month.daysInMonth} · projeção linear` : undefined}>
          {hasGoals && <div className="pacing-list">
            <Pacing label={`Leads · ${meta.short}`} actual={monthLeads} goal={front === "franchise" ? goals.leads_franchise : goals.leads_condominium} ratio={month.ratio} color={meta.color} format={integer} />
            <Pacing label="CPL (quanto menor, melhor)" actual={monthCpl} goal={front === "franchise" ? goals.cpl_franchise : goals.cpl_condominium} ratio={1} color="var(--green)" format={money} lowerIsBetter />
            <Pacing label="Fatia da verba total" actual={monthSpend} goal={goals.media_budget * (front === "franchise" ? 0.7 : 0.3)} ratio={month.ratio} color={meta.color} format={money} lowerIsBetter />
          </div>}
          <div className="grid grid-2" style={{ gap: 10, marginTop: 16 }}>
            <MiniStat
              label="CPC"
              value={filteredCurrent.cpc}
              format={money}
              delta={
                <Delta
                  current={filteredCurrent.cpc}
                  previous={filteredPrevious.cpc}
                  lowerIsBetter
                />
              }
            />

            <MiniStat
              label="CTR"
              value={filteredCurrent.ctr}
              format={percent}
              delta={
                <Delta
                  current={filteredCurrent.ctr}
                  previous={filteredPrevious.ctr}
                />
              }
            />
            <MiniStat label="CPM" value={filteredCurrent.cpm} format={money} delta={<Delta lowerIsBetter current={filteredCurrent.cpm} previous={filteredPrevious.cpm} />} />
            {channelFilter !== "google_ads" && <MiniStat label="Cliques no link · Meta" value={metaLinkClicks ?? null} format={integer} delta={<Delta current={metaLinkClicks} previous={previousMetaLinkClicks} />} />}
          </div>
        </Panel>
      </div>

      <div className="grid grid-3" style={{ marginTop: 14 }}>
        <ChannelCard name="Meta Ads" chip="meta" rows={byChannel(rows, "meta_ads")} previousRows={byChannel(prevRows, "meta_ads")} />
        <ChannelCard name="Google Ads" chip="google" rows={byChannel(rows, "google_ads")} previousRows={byChannel(prevRows, "google_ads")} />
        <Panel title="Leads por semana" description="Semanas completas dentro do período">
          <div className="chart-box h-180">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeks.map((w) => ({ label: w.label, Leads: w.leads }))} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid stroke={colors.grid} vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: colors.tick, fontSize: 10 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: colors.tick, fontSize: 10 }} />
                <Tooltip content={<ChartTip format={conversionCount} />} cursor={{ fill: "rgba(255,255,255,.04)" }} />
                <Bar dataKey="Leads" fill={accentHex} radius={[6, 6, 0, 0]} maxBarSize={30} isAnimationActive animationDuration={1200} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <DetailExplorer front={front} range={range} channelFilter={channelFilter} campaigns={campaigns} classifiedAds={data.classifiedAds} dataAvailable />

      <CreativeSection key={`${front}:${range.start}:${range.end}`} front={front} creatives={data.creatives} />

      <div className="grid grid-wide" style={{ marginTop: 28 }}>
        <CommercialFunnelPanel front={front} summary={crm} />
        <Panel className="fill-body" title="Onde os leads entram" description="Participação de cada origem no funil">
          <BarList items={crm.sources.map((s, i) => ({ name: s.name, value: s.leads, color: [colors.meta, colors.google, colors.instagram, colors.gold][i] }))} format={integer} />
          <button type="button" className="secondary-button" style={{ marginTop: 16, width: "100%" }} onClick={() => onNavigate("crm")}>Abrir Vendas <ArrowRight size={15} /></button>
        </Panel>
      </div>
    </div>
  );
}

export function CreativeSection({ creatives, front }: { creatives: Creative[]; front?: CommercialFront }) {
  const rankings = useMemo(() => ({
    video: front ? rankCreatives(creatives, front, "video") : [],
    static: front ? rankCreatives(creatives, front, "static") : [],
  }), [creatives, front]);
  // The parent keys this section by front + period, so context changes reset
  // synchronously and cannot flash the previous front/category/expanded list.
  const [selected, setSelected] = useState<CreativeCategory | null>(null);
  const category = selected ?? (rankings.video.length ? "video" : rankings.static.length ? "static" : "video");
  return <section className="creative-section" aria-label="Criativos que mais geram leads" data-category={category}>
    <div className="section-title creative-section-head">
      <div><h2>Criativos que mais geram leads</h2><p>Ranking das peças de Meta Ads por leads no período.</p></div>
      <Segmented value={category} onChange={setSelected} options={[{ id: "video", label: "Vídeos" }, { id: "static", label: "Estáticos" }]} />
    </div>
    <CreativeRanking key={category} creatives={rankings[category]} emptyLabel={category === "video" ? "Nenhum vídeo de Meta Ads com dados nesta frente e período." : "Nenhum criativo estático de Meta Ads com dados nesta frente e período."} />
  </section>;
}

export function CreativeRanking({ creatives, emptyLabel = "Nenhum criativo de Meta Ads com dados neste período." }: { creatives: Creative[]; emptyLabel?: string }) {
  const [expanded, setExpanded] = useState(false);
  const visible = creatives.slice(0, expanded ? CREATIVE_RANKING_LIMIT : CREATIVE_RANKING_PREVIEW);

  if (!creatives.length) return <div className="empty-state">{emptyLabel}</div>;

  return (
    <div className="creative-ranking">
      <div id="creative-ranking-grid" className="creative-grid">
        {visible.map((creative, index) => (
          <CreativeCard
            key={creative.key ?? creative.id}
            c={creative}
            rank={index + 1}
            revealed={index >= CREATIVE_RANKING_PREVIEW}
          />
        ))}
      </div>
      {creatives.length > CREATIVE_RANKING_PREVIEW && (
        <div className="creative-ranking-actions">
          <button
            type="button"
            className="secondary-button creative-ranking-toggle"
            aria-expanded={expanded}
            aria-controls="creative-ranking-grid"
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? "Mostrar menos" : "Ver mais criativos"}
          </button>
        </div>
      )}
    </div>
  );
}

function ChannelCard({ name, chip, rows, previousRows }: { name: string; chip: string; rows: FrontDaily[]; previousRows: FrontDaily[] }) {
  const t = rows.length ? totals(rows) : null;
  const p = previousRows.length ? totals(previousRows) : null;
  return (
    <Panel className="channel-card" title={name} badge={<span className={`chip ${chip}`}>{chip === "meta" ? "Meta" : "Google"}</span>}>
      <div className="front-main" style={{ marginTop: 4 }}><strong style={{ fontSize: 32 }}><AnimatedNumber value={t?.leads} format={conversionCount} /></strong><small>leads</small><span style={{ marginLeft: "auto" }}><Delta current={t?.leads} previous={p?.leads} /></span></div>
      <div className="front-meta" style={{ marginTop: 14 }}>
        <div><small>Investimento</small><b>{money(t?.spend)}</b></div>
        <div><small>CPL</small><b style={{ color: chip === "meta" ? "var(--sky-text)" : "var(--green-text)" }}>{money(t?.cpl)}</b></div>
        <div><small>CTR</small><b>{percent(t?.ctr)}</b></div>
      </div>
    </Panel>
  );
}

export function CreativeCard({ c, rank, revealed = false }: { c: Creative; rank: number; revealed?: boolean }) {
  const tilt = useTilt<HTMLElement>(7);
  const [imageFailed, setImageFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [source, setSource] = useState(c.preview_url);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const retried = useRef(false);
  const imageGeneration = useRef(0);
  useEffect(() => { imageGeneration.current++; setImageFailed(false); setSource(c.preview_url); setDimensions({ width: 0, height: 0 }); retried.current = false;
    return () => { imageGeneration.current++; };
  }, [c.preview_url, c.id]);
  const image = c.channel === "meta_ads" && !imageFailed ? viewableImage(source ?? null) : null;
  const quality = previewQuality(dimensions.width, dimensions.height);
  const recoverImage = async () => {
    const generation = imageGeneration.current;
    if (!retried.current && c.refresh_preview) {
      retried.current = true;
      try { const renewed = await c.refresh_preview(); if (generation !== imageGeneration.current) return;
        if (renewed && renewed !== source) { setSource(renewed); return; } } catch { /* Keep metrics when artwork fails. */ }
    }
    if (generation !== imageGeneration.current) return;
    setImageFailed(true); setZoomed(false);
  };
  const format = c.channel === "meta_ads" ? c.creative_type : null;
  const category = creativeCategory(c);
  const formatLabel = format === "dynamic" ? c.preview_media_type === "video" ? "Dinâmico · Vídeo" : "Dinâmico"
    : format === "video" ? "Vídeo"
    : format === "carousel" ? "Carrossel"
    : format === "image" ? "Estático"
    : c.format === "video" ? "Vídeo" : c.format === "carousel" ? "Carrossel" : "Estático";
  return (
    <>
    <article ref={tilt.ref} onMouseMove={tilt.onMouseMove} onMouseLeave={tilt.onMouseLeave} className={`creative tilt ${rank <= 3 ? "creative-top" : "creative-secondary"}${revealed ? " creative-reveal" : ""}`} style={{ "--c1": c.palette[0], "--c2": c.palette[1] } as React.CSSProperties}>
      <div className={`creative-art${image ? " creative-art-preview" : ""}${category === "video" ? " creative-art-vertical creative-art-video" : " creative-art-static"}${quality.limited ? " creative-art-limited" : ""}`}>
        {image && <button type="button" className="creative-zoom" aria-label={`Ampliar imagem: ${c.name}`} onClick={() => setZoomed(true)}>
          <img src={image} alt="" style={category === "static" && dimensions.width > 0 ? { maxWidth: dimensions.width, maxHeight: dimensions.height } : quality.limited ? { maxWidth: dimensions.width * 2, maxHeight: dimensions.height * 2 } : undefined}
            onLoad={(event) => setDimensions({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
            onError={() => { void recoverImage(); }} />
        </button>}
        <span className="format">{formatLabel}</span>
        <span className={`rank${rank > 3 ? " rank-secondary" : ""}`}>{rank}</span>
        {!image && <h4>{c.headline}</h4>}
      </div>
      <div className="creative-body">
        <div className="creative-status">
        {image && quality.limited && <p className="creative-resolution creative-resolution-limited">
          Miniatura de baixa resolução
        </p>}
        {!image && <p className="creative-resolution" role="status">Imagem indisponível no momento</p>}
        </div>
        <div className="creative-copy">
          <strong title={c.name}>{c.name}</strong>
          <small title={c.headline}>{c.headline}</small>
        </div>
        <div className="creative-stats">
          <div><b>{conversionCount(c.leads)}</b><span>leads</span></div>
          <div><b>{money(c.cpl).replace(",00", "")}</b><span>CPL</span></div>
          <div><b>{c.hook_rate != null ? percent(c.hook_rate) : percent(c.ctr)}</b><span>{c.hook_rate != null ? "hook" : "CTR"}</span></div>
        </div>
      </div>
    </article>
    {zoomed && image && <ImageLightbox src={image} label={c.name} refreshSrc={c.refresh_preview} onClose={() => setZoomed(false)} />}
    </>
  );
}
