import { CommercialFunnelPanel } from "../components/CommercialFunnelPanel";
import { AlertCircle, ArrowLeftRight, ArrowRight, Eye, MousePointerClick, Target, Wallet, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AnimatedNumber, BarList, ChartTip, Delta, Kpi, Pacing, Panel, Segmented, Skeleton, useTilt } from "../components/ui/primitives";
import { compact, conversionCount, integer, money, percent } from "../lib/format";
import { ComparisonReference } from "../components/ui/period-comparison";
import { byChannel, dailySeries, monthProgress, totals } from "../lib/metrics";
import { CREATIVE_RANKING_LIMIT, CREATIVE_RANKING_PREVIEW, creativeCategory, rankCreatives, type CreativeCategory } from "../lib/creatives";
import { useChartColors, type DashboardData } from "../lib/use-dashboard";
import type { FrontDaily, AppView, CommercialFront, Creative, DateRange } from "../types";
import { commercialFronts, isPlaceFront } from "../lib/fronts";
import { PlaceComparisonView } from "./PlaceComparisonView";
import type { ChannelFilter } from "../lib/detail-rows";
import { DetailExplorer } from "./DetailExplorer";
import { ImageLightbox } from "../components/ImageLightbox";
import { viewableImage } from "../lib/media";
import { previewQuality } from "../lib/preview-quality";
import { completeWeeks, frontPerformanceSeries } from "../lib/front-performance";
import { commercialBudget } from "../lib/commercial-goals";
import { monthlyProjection } from "../lib/monthly-pacing";
import { reportingToday } from "../lib/reporting-period";
import type { PaidPacingState } from "../lib/use-paid-pacing-coverage";
import { FrontPerformanceTooltip } from "../components/FrontPerformanceTooltip";

interface FrontViewProps {
  front: CommercialFront;
  data?: DashboardData;
  range: DateRange;
  today?: string;
  showMonthlyPacing?: boolean;
  pacing?: PaidPacingState;
  onNavigate: (v: AppView) => void;
}

interface FrontControls {
  channelFilter: ChannelFilter;
  onChannelChange: (channel: ChannelFilter) => void;
  onCompare?: () => void;
  compareButton?: RefObject<HTMLButtonElement | null>;
}

export function FrontView({ front, data, range, today = reportingToday(), showMonthlyPacing = false, pacing, onNavigate }: FrontViewProps) {
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [comparisonOrigin, setComparisonOrigin] = useState<CommercialFront | null>(null);
  const compareButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { setComparisonOrigin(null); }, [front]);
  const comparing = comparisonOrigin === front && isPlaceFront(front);
  const controls: FrontControls = { channelFilter, onChannelChange: setChannelFilter, compareButton, onCompare: isPlaceFront(front) ? () => setComparisonOrigin(front) : undefined };
  const blocked = !data || Boolean(data.isError || data.isLoading);
  return <>
    {/* Manter a análise montada preserva escala, detalhamento e demais filtros locais. */}
    <div hidden={comparing || blocked} data-testid="front-individual">
      {data?.[front] ? <ConnectedFrontView front={front} data={data} range={range} today={today} showMonthlyPacing={showMonthlyPacing} pacing={pacing} onNavigate={onNavigate} {...controls} /> : null}
    </div>
    {!comparing && blocked && (data?.isError ? (
      <div className="screen-state error" style={{ minHeight: "60vh" }}><AlertCircle size={30} /><h1>Não foi possível carregar os dados</h1><p>{data.error?.message ?? "Tente novamente em alguns instantes."}</p><button type="button" className="primary-button" onClick={data.refetch}>Tentar novamente</button></div>
    ) : <div className="grid grid-4"><Skeleton height={140} /><Skeleton height={140} /><Skeleton height={140} /><Skeleton height={140} /><Skeleton height={420} className="span-2" /><Skeleton height={420} className="span-2" /></div>)}
    {comparing && isPlaceFront(front) && <PlaceComparisonView key={front} origin={front} data={data} range={range} channelFilter={channelFilter} onChannelChange={setChannelFilter} onClose={() => { setComparisonOrigin(null); requestAnimationFrame(() => compareButton.current?.focus()); }} />}
  </>;
}

function FrontHeader({ front, channelFilter, onChannelChange, onCompare, compareButton }: { front: CommercialFront } & FrontControls) {
  const meta = commercialFronts[front];
  return <div className="view-head">
    <div>
      <span className="eyebrow"><i style={{ background: meta.color }} />{isPlaceFront(front) ? `Places · ${meta.short}` : meta.description}</span>
      <h1>{isPlaceFront(front) ? `Captação de ${({ condominium: "condomínios", company: "empresas", gym: "academias", hospital: "hospitais" } as const)[front]}` : <>{meta.title}{meta.emphasis && <> <em>{meta.emphasis}</em></>}</>}</h1>
      <p>{isPlaceFront(front) ? "Acompanhe os resultados de mídia e o desempenho comercial desta frente." : meta.introduction}</p>
    </div>
    <div className="front-analysis-controls">
      <Segmented value={channelFilter} onChange={onChannelChange} options={[{ id: "all", label: "Visão geral" }, { id: "meta_ads", label: "Meta Ads" }, { id: "google_ads", label: "Google Ads" }]} />
      {onCompare && <button ref={compareButton} type="button" className="secondary-button" onClick={onCompare}><ArrowLeftRight size={16} />Comparar frentes</button>}
    </div>
  </div>;
}


function ConnectedFrontView({ front, data, range, today, showMonthlyPacing, pacing, onNavigate, channelFilter, onChannelChange, onCompare, compareButton }: { front: CommercialFront; data: DashboardData; range: DateRange; today: string; showMonthlyPacing: boolean; pacing?: PaidPacingState; onNavigate: (v: AppView) => void } & FrontControls) {
  const meta = commercialFronts[front];
  const colors = useChartColors();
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

const chartCoverage = useMemo(() => pacing ? pacing.coverage ?? { leads: new Set<string>(), spend: new Set<string>() } : undefined, [pacing?.coverage, Boolean(pacing)]);
const weekly = useMemo(() => completeWeeks(filteredRows, range, today, chartCoverage), [filteredRows, range, today, chartCoverage]);
  const month = monthProgress(range);
  const monthRows = rows;
  const monthLeads = rows.length ? current.leads : null;
  const monthSpend = rows.length ? current.spend : null;
  const monthCpl = current.cpl;
  const hasGoals = showMonthlyPacing && channelFilter === "all";
  const config = data.configuredGoals;
  const individual = data.commercialGoals ?? {};
  const budgets = commercialBudget(config ?? {}, individual);
  const budgetGoal = front === "franchise" ? budgets?.expansion : individual[`${front}_budget`];
  const leadGoal = front === "franchise" ? config?.leads_franchise : individual[`${front}_leads`];
  const cplGoal = front === "franchise" ? config?.cpl_franchise : individual[`${front}_cpl`];
  const campaigns = useMemo(
    () => data.campaigns.filter((c) => c.front === front && (channelFilter === "all" || c.channel === channelFilter)),
    [data.campaigns, front, channelFilter],
  );
  const crm = data.crm[front];
  const accentHex = front === "franchise" ? colors.red : colors.gold;
  const chartData = useMemo(() => frontPerformanceSeries(filteredRows, range, chartMode, chartCoverage, today), [filteredRows, range, chartMode, chartCoverage, today]);
  const hasChartData = chartData.some(point => point.leads != null || point.spend != null);
  const confirmedEmpty = !hasCurrentRows && range.end < today && chartCoverage != null &&
    frontPerformanceSeries(filteredRows, range, "daily", chartCoverage, today).every(point => point.leads != null && point.spend != null);
  const currentAvailable = hasCurrentRows || confirmedEmpty;
  const chartPeriod = { daily: "do dia", weekly: "da semana (segunda a domingo)", monthly: "do mês" }[chartMode];

  return (
    <div className="view-enter" key={front}>
      <FrontHeader front={front} channelFilter={channelFilter} onChannelChange={onChannelChange} onCompare={onCompare} compareButton={compareButton} />

      <div className="grid grid-5">
  <Kpi label="Investimento" value={currentAvailable ? filteredCurrent.spend : null} previous={hasPreviousRows ? filteredPrevious.spend : null} format={money} accent={meta.accent} icon={<Wallet size={16} />} spark={series.map((d) => d.spend)} />
  <Kpi label="Leads" value={currentAvailable ? filteredCurrent.leads : null} previous={hasPreviousRows ? filteredPrevious.leads : null} format={conversionCount} accent={meta.accent} icon={<Target size={16} />} spark={series.map((d) => d.leads)} />
  <Kpi label="Custo por lead" value={filteredCurrent.cpl} previous={filteredPrevious.cpl} format={money} accent="green" icon={<Zap size={16} />} lowerIsBetter spark={series.flatMap((d) => d.cpl == null ? [] : [d.cpl])} />
  <Kpi label="Cliques" value={hasCurrentRows ? filteredCurrent.clicks : null} previous={hasPreviousRows ? filteredPrevious.clicks : null} format={integer} accent="navy" icon={<MousePointerClick size={16} />} spark={series.map((d) => d.clicks)} />
  <Kpi label="Impressões" value={hasCurrentRows ? filteredCurrent.impressions : null} previous={hasPreviousRows ? filteredPrevious.impressions : null} format={compact} accent="navy" icon={<Eye size={16} />} spark={series.map((d) => d.impressions)} />
</div>

      <div className={hasGoals ? "grid grid-hero" : "grid"} style={{ marginTop: 14 }}>
        <Panel title="Leads e investimento ao longo do tempo" description={`Barras são leads, a linha é o investimento ${chartPeriod}`} actions={<Segmented value={chartMode} onChange={setChartMode} options={[{ id: "daily", label: "Diário" }, { id: "weekly", label: "Semanal" }, { id: "monthly", label: "Mensal" }]} />}>
          {!hasChartData ? <div className="empty-state">Dados ainda não disponíveis para esta frente.</div> : <div className="chart-box h-320" data-testid="front-performance-chart"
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
                <Line yAxisId="r" type="linear" dataKey="spend" name="Investimento" stroke={colors.green} strokeWidth={2.5} dot={{ r: 2, fill: colors.green }} isAnimationActive animationDuration={1600} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>}
          <div className="legend" style={{ marginTop: 8 }}><span><i style={{ background: colors.gold }} />Leads</span><span><i style={{ background: colors.green }} />Investimento</span></div>
        </Panel>
        {hasGoals && <Panel title="Metas do mês" description={`Dia ${month.elapsed} de ${month.daysInMonth}`}>
          <div className="pacing-list">
            <Pacing label={`Leads · ${front === "franchise" ? "Expansão" : meta.short}`} actual={monthLeads} goal={leadGoal} projection={monthlyProjection(monthRows, "leads", pacing?.coverage?.leads, month.daysInMonth, leadGoal)} color={meta.color} format={conversionCount} kind="lead" />
            <Pacing label="Custo por lead" actual={monthCpl} goal={cplGoal} color="var(--green)" format={money} kind="limit" />
            <Pacing label="Verba de mídia" actual={monthSpend} goal={budgetGoal} projection={monthlyProjection(monthRows, "spend", pacing?.coverage?.spend, month.daysInMonth, budgetGoal)} color={meta.color} format={money} kind="budget" />
          </div>
        </Panel>}
      </div>

      <div className={channelFilter === "all" ? "grid grid-3" : "grid grid-2"} style={{ marginTop: 14 }}>
        {channelFilter !== "google_ads" && <ChannelCard name="Meta Ads" chip="meta" rows={byChannel(rows, "meta_ads")} previousRows={byChannel(prevRows, "meta_ads")} />}
        {channelFilter !== "meta_ads" && <ChannelCard name="Google Ads" chip="google" rows={byChannel(rows, "google_ads")} previousRows={byChannel(prevRows, "google_ads")} />}
        <Panel title="Leads por semana" description="Semanas completas dentro do período">
          {weekly.weeks.length ? <div className="chart-box h-180">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly.weeks.map((w) => ({ label: w.label, Leads: w.leads }))} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid stroke={colors.grid} vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: colors.tick, fontSize: 10 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: colors.tick, fontSize: 10 }} />
                <Tooltip content={<ChartTip format={conversionCount} />} cursor={{ fill: "rgba(255,255,255,.04)" }} />
                <Bar dataKey="Leads" fill={accentHex} radius={[6, 6, 0, 0]} maxBarSize={30} isAnimationActive animationDuration={1200} />
              </BarChart>
            </ResponsiveContainer>
          </div> : <div className="empty-state">{weekly.hasCompletePeriod ? "Dados insuficientes para calcular as semanas completas." : "Selecione um período com pelo menos uma semana completa para visualizar os resultados semanais."}</div>}
        </Panel>
      </div>

      <DetailExplorer front={front} range={range} channelFilter={channelFilter} campaigns={campaigns} classifiedAds={data.classifiedAds} dataAvailable={hasCurrentRows} />

      {channelFilter !== "google_ads" && <CreativeSection key={`${front}:${range.start}:${range.end}`} front={front} creatives={data.creatives} />}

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
      <ComparisonReference previous={p?.leads} format={conversionCount} />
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
