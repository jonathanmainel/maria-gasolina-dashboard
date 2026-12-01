import type { AnalyticsAcquisitionItem, AnalyticsDailyMetric, AnalyticsEventItem, AnalyticsKpis, AnalyticsLandingPageItem, CursorPage, DateRange, EntityItem, EntityLevel, OverviewResponse, PmaxItem, PmaxLevel, Source } from "../types";
import { analyticsKpis, demoSiteDaily, mockAnalyticsAcquisition, mockAnalyticsEvents, mockAnalyticsLandingPages, mockEntities, mockOverview, mockPmax } from "../data/mock";
import { supabase } from "./supabase";
import { getMetaCreativePreviews } from "./creative-previews";
import { rankedCreativeIds } from "./creatives";
import { organicChannelLabels, summarizeOrganic, summarizePaid, type OrganicAcquisitionDay, type PaidCampaignDay } from "./retaguarda";

export const CLIENT_SLUG = "maria-gasolina";

// Guardado contra ausência de `window` para o módulo poder ser importado fora do
// navegador (testes unitários, ferramentas de build).
export const isDemoMode =
  (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO === "1") &&
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("demo") === "1";

const delay = (ms = 260) => new Promise((resolve) => window.setTimeout(resolve, ms));

export async function getOverview(range: DateRange, previous?: DateRange): Promise<OverviewResponse> {
  if (isDemoMode) {
    await delay();
    return { ...mockOverview, period: { ...mockOverview.period, ...range } };
  }
  if (!supabase) throw new Error("A conexão com o Supabase ainda não foi configurada.");
  const { data, error } = await supabase.rpc("get_dashboard_overview", {
    p_client_slug: CLIENT_SLUG,
    p_start_date: range.start,
    p_end_date: range.end,
    ...(previous && { p_comparison_start_date: previous.start, p_comparison_end_date: previous.end }),
  });
  if (error) throw error;
  return data as OverviewResponse;
}

type Cursor = Record<string, string | number> | null;

// As RPCs de leitura limitam cada página a 100 itens.
const RPC_PAGE_SIZE = 100;
// Teto de segurança contra cursor que nunca termina: 200 páginas = 20 mil itens.
const MAX_PAGES = 200;

export interface AllItems<T> {
  items: T[];
  /** Verdadeiro só se o teto de páginas foi atingido — nunca corta em silêncio. */
  truncated: boolean;
}

/**
 * Percorre o cursor até o fim. O recorte por frente acontece depois da leitura,
 * então buscar só a primeira página descartaria entidades válidas que estão nas
 * páginas seguintes (ordenadas por investimento).
 */
export async function readAllPages<T>(fetchPage: (cursor: Cursor) => Promise<CursorPage<T>>): Promise<AllItems<T>> {
  const items: T[] = [];
  let cursor: Cursor = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await fetchPage(cursor);
    items.push(...result.items);
    if (!result.next_cursor) return { items, truncated: false };
    cursor = result.next_cursor;
  }
  return { items, truncated: true };
}

export async function getEntities(source: Source, level: EntityLevel, range: DateRange, cursor: Cursor = null): Promise<CursorPage<EntityItem>> {
  if (isDemoMode) {
    await delay();
    return mockEntities[`${source === "google_ads" ? "google" : "meta"}_${level}`] ?? { items: [], total_count: 0, next_cursor: null };
  }
  if (!supabase) throw new Error("A conexão com o Supabase ainda não foi configurada.");
  const { data, error } = await supabase.rpc("get_dashboard_entities", {
    p_client_slug: CLIENT_SLUG,
    p_source: source,
    p_level: level,
    p_start_date: range.start,
    p_end_date: range.end,
    p_limit: RPC_PAGE_SIZE,
    p_cursor: cursor,
  });
  if (error) throw error;
  return data as CursorPage<EntityItem>;
}

export async function getPmax(level: PmaxLevel, range: DateRange, cursor: Cursor = null): Promise<CursorPage<PmaxItem>> {
  if (isDemoMode) {
    await delay();
    return mockPmax[level];
  }
  if (!supabase) throw new Error("A conexão com o Supabase ainda não foi configurada.");
  const { data, error } = await supabase.rpc("get_dashboard_pmax", {
    p_client_slug: CLIENT_SLUG,
    p_start_date: range.start,
    p_end_date: range.end,
    p_level: level,
    p_limit: RPC_PAGE_SIZE,
    p_cursor: cursor,
  });
  if (error) throw error;
  return data as CursorPage<PmaxItem>;
}

export const getAllEntities = (source: Source, level: EntityLevel, range: DateRange) =>
  readAllPages((cursor) => getEntities(source, level, range, cursor));

export const getAllPmax = (level: PmaxLevel, range: DateRange) =>
  readAllPages((cursor) => getPmax(level, range, cursor));

function mockPage<T>(items: T[], cursor: Record<string, string | number> | null, limit: number): CursorPage<T> {
  const offset = Number(cursor?.offset ?? 0);
  const page = items.slice(offset, offset + limit);
  const nextOffset = offset + page.length;
  return { items: page, total_count: items.length, next_cursor: nextOffset < items.length ? { offset: nextOffset } : null };
}

export async function getAnalyticsAcquisition(
  range: DateRange,
  cursor: Record<string, string | number> | null = null,
  limit = 10,
): Promise<CursorPage<AnalyticsAcquisitionItem>> {
  if (isDemoMode) {
    await delay();
    return mockPage(mockAnalyticsAcquisition, cursor, limit);
  }
  if (!supabase) throw new Error("A conexão com o Supabase ainda não foi configurada.");
  const { data, error } = await supabase.rpc("get_dashboard_ga4_acquisition", {
    p_client_slug: CLIENT_SLUG,
    p_start_date: range.start,
    p_end_date: range.end,
    p_limit: limit,
    p_cursor: cursor,
  });
  if (error) throw error;
  return data as CursorPage<AnalyticsAcquisitionItem>;
}

export async function getAnalyticsEvents(
  range: DateRange,
  cursor: Record<string, string | number> | null = null,
  limit = 10,
): Promise<CursorPage<AnalyticsEventItem>> {
  if (isDemoMode) {
    await delay();
    return mockPage(mockAnalyticsEvents, cursor, limit);
  }
  if (!supabase) throw new Error("A conexão com o Supabase ainda não foi configurada.");
  const { data, error } = await supabase.rpc("get_dashboard_ga4_events", {
    p_client_slug: CLIENT_SLUG,
    p_start_date: range.start,
    p_end_date: range.end,
    p_limit: limit,
    p_cursor: cursor,
  });
  if (error) throw error;
  return data as CursorPage<AnalyticsEventItem>;
}

export async function getAnalyticsLandingPages(
  range: DateRange,
  cursor: Record<string, string | number> | null = null,
  limit = RPC_PAGE_SIZE,
): Promise<CursorPage<AnalyticsLandingPageItem>> {
  if (isDemoMode) {
    await delay();
    return mockPage(mockAnalyticsLandingPages, cursor, limit);
  }
  if (!supabase) throw new Error("A conexão com o Supabase ainda não foi configurada.");
  const { data, error } = await supabase.rpc("get_dashboard_ga4_landing_pages", {
    p_client_slug: CLIENT_SLUG,
    p_start_date: range.start,
    p_end_date: range.end,
    p_limit: limit,
    p_cursor: cursor,
  });
  if (error) throw error;
  return data as CursorPage<AnalyticsLandingPageItem>;
}

// Rankings, gráficos e insights da aba Site precisam do conjunto completo, não
// da primeira página: um canal com poucas sessões mas boa conversão pode estar
// na terceira página da RPC, que ordena por sessões. `readAllPages` já tem teto
// de segurança (MAX_PAGES) e sinaliza `truncated` em vez de cortar em silêncio.
export const getAllAnalyticsAcquisition = (range: DateRange) =>
  readAllPages((cursor) => getAnalyticsAcquisition(range, cursor, RPC_PAGE_SIZE));

export const getAllAnalyticsEvents = (range: DateRange) =>
  readAllPages((cursor) => getAnalyticsEvents(range, cursor, RPC_PAGE_SIZE));

export const getAllAnalyticsLandingPages = (range: DateRange) =>
  readAllPages((cursor) => getAnalyticsLandingPages(range, cursor, RPC_PAGE_SIZE));

// ---------------------------------------------------------------------------
// v2 — frentes (Meta Ads + Google Ads), orgânico e GA4.
//
// As frentes são lidas direto das tabelas de ingestão (`dashboard_campaign_daily`
// e `dashboard_ad_daily`), que já têm política de SELECT para membros do cliente.
// A leitura é feita em nível diário porque as RPCs de leitura existentes
// (`get_dashboard_entities`) entregam totais agregados do período, e não a série
// por dia que os gráficos de evolução precisam. Nenhuma RPC nova foi criada.
//
// Classificação das frentes a partir das linhas de campanha e de anúncio.
import { demoCampaigns, demoCreatives, demoFrontDaily, demoOrganicDaily, demoOrganicPosts } from "../data/demo";
import { comparisonPeriod } from "./reporting-period";
import { commercialFronts } from "./fronts";
import { allocatePaidMedia, classifiedAdKey, sumPaid, type AdDailyRow, type CampaignDailyRow, type ClassifiedAd, type PaidDiagnostics } from "./paid-allocation";
import type { CampaignRow, Channel, Creative, FrontDaily, OrganicDaily, OrganicPost } from "../types";
import { isPlacesMedia } from "./commercial-classification";
export { classifyFront } from "./commercial-classification";

export interface UnclassifiedSpend {
  campaigns: string[];
  spend: number;
  leads: number;
}

export interface FrontBundle {
  daily: FrontDaily[];
  campaigns: CampaignRow[];
  creatives: Creative[];
  unclassified: UnclassifiedSpend;
  diagnostics?: PaidDiagnostics;
  placesCampaigns?: CampaignRow[];
  classifiedAds?: ClassifiedAd[];
  origin: "supabase" | "demo";
}

function inferFormat(name: string): Creative["format"] {
  const value = name.toUpperCase();
  if (/V[IÍ]DEO|VIDEO|REEL|VSL/.test(value)) return "video";
  if (/CARROSSEL|CAROUSEL|CARD/.test(value)) return "carousel";
  return "image";
}

/** Paleta determinística da marca, para o card do criativo não trocar de cor a cada render. */
const palettes: Array<[string, string]> = [
  ["#9d2a1e", "#d7982b"], ["#324552", "#9d2a1e"], ["#1f2d36", "#d7982b"],
  ["#7a1f16", "#324552"], ["#d7982b", "#324552"], ["#243842", "#9d2a1e"],
];
function paletteFor(id: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return palettes[hash % palettes.length];
}

const PAGE_SIZE = 1000;

/** Lê uma tabela inteira em páginas — o PostgREST corta a resposta em 1000 linhas. */
export async function fetchAllRows<T>(
  table: string,
  columns: string,
  apply: (query: ReturnType<ReturnType<NonNullable<typeof supabase>["from"]>["select"]>) => typeof query,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await apply(supabase!.from(table).select(columns)).range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as unknown as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

let clientIdCache: Promise<number> | null = null;

/** Resolve o id do cliente uma única vez por sessão; um erro limpa o cache para permitir nova tentativa. */
export function getClientId(): Promise<number> {
  if (!supabase) return Promise.reject(new Error("A conexão com o Supabase ainda não foi configurada."));
  if (clientIdCache) return clientIdCache;
  const pending: Promise<number> = (async () => {
    const { data, error } = await supabase!.from("dashboard_clients").select("id").eq("slug", CLIENT_SLUG).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error(`Cliente "${CLIENT_SLUG}" não encontrado ou sem permissão de acesso.`);
    return data.id as number;
  })();
  clientIdCache = pending;
  pending.catch(() => { clientIdCache = null; });
  return pending;
}

export async function getRetaguardaPaid(source: Channel, range: DateRange) {
  if (isDemoMode) return summarizePaid([]);
  const clientId = await getClientId();
  const rows = await fetchAllRows<PaidCampaignDay>(
    "dashboard_campaign_daily",
    "source,account_id,campaign_id,metric_date,impressions,clicks,conversions",
    (query) => query.eq("client_id", clientId).eq("source", source)
      .gte("metric_date", range.start).lte("metric_date", range.end).order("id"),
  );
  return summarizePaid(rows);
}

export async function getRetaguardaOrganic(range: DateRange) {
  if (isDemoMode) return summarizeOrganic([]);
  const clientId = await getClientId();
  const rows = await fetchAllRows<OrganicAcquisitionDay>(
    "dashboard_ga4_acquisition_daily",
    "metric_date,channel_group,sessions",
    (query) => query.eq("client_id", clientId).in("channel_group", Object.keys(organicChannelLabels))
      .gte("metric_date", range.start).lte("metric_date", range.end).order("id"),
  );
  return summarizeOrganic(rows);
}

function demoBundle(range: DateRange): FrontBundle {
  const inPeriod = demoFrontDaily.filter((r) => r.date >= range.start && r.date <= range.end);
  const campaigns = demoCampaigns(inPeriod);
  return {
    daily: demoFrontDaily,
    campaigns,
    placesCampaigns: campaigns.filter(campaign => campaign.front !== "places" && isPlacesMedia(campaign.front)),
    creatives: demoCreatives(inPeriod),
    unclassified: { campaigns: [], spend: 0, leads: 0 },
    origin: "demo",
  };
}

export async function getFrontData(range: DateRange, previous = comparisonPeriod(range).previous): Promise<FrontBundle> {
  if (isDemoMode) {
    await delay(180);
    return demoBundle(range);
  }
  if (!supabase) throw new Error("A conexão com o Supabase ainda não foi configurada.");

  const clientId = await getClientId();

  // Both grains cover exactly the selected and comparison windows from PR #30.
  const dateFilter = `and(metric_date.gte.${previous.start},metric_date.lte.${previous.end}),and(metric_date.gte.${range.start},metric_date.lte.${range.end})`;
  const adDateFilter = `and(source.eq.meta_ads,metric_date.gte.${previous.start},metric_date.lte.${previous.end}),and(metric_date.gte.${range.start},metric_date.lte.${range.end})`;
  const fields = "source,account_id,campaign_id,campaign_name,metric_date,impressions,reach,clicks,link_clicks,conversions,spend";
  const [campaignRows, adRows] = await Promise.all([
    fetchAllRows<CampaignDailyRow>("dashboard_campaign_daily", `${fields},campaign_status`,
      (query) => query.eq("client_id", clientId).or(dateFilter).order("id")),
    fetchAllRows<AdDailyRow>("dashboard_ad_daily", `${fields},adset_id,adset_name,ad_id,ad_name`,
      (query) => query.eq("client_id", clientId).or(adDateFilter).order("id")),
  ]);
  const { daily, campaigns, placesCampaigns, ads, diagnostics } = allocatePaidMedia(campaignRows, adRows, range);

  const creativeSlices = new Map<string, ClassifiedAd[]>();
  for (const ad of ads) {
    if (!Object.hasOwn(commercialFronts, ad.front)) continue;
    const key = classifiedAdKey(ad);
    const group = creativeSlices.get(key) ?? [];
    group.push(ad);
    creativeSlices.set(key, group);
  }
  const creatives: Creative[] = [...creativeSlices].map(([key, rows]) => {
    const ad = rows.reduce((latest, row) => row.date >= latest.date ? row : latest);
    const metrics = sumPaid(rows);
    return {
      id: ad.adId, key, name: ad.adName, front: ad.front, channel: ad.channel, format: inferFormat(ad.adName),
      headline: ad.campaignName, palette: paletteFor(ad.adId), ...metrics,
      cpl: metrics.leads ? metrics.spend / metrics.leads : null,
      ctr: metrics.impressions ? metrics.clicks * 100 / metrics.impressions : null,
      hook_rate: null,
    };
  });

  // Metadados existentes classificam os anúncios antes do ranking; só os Top 9
  // de cada tipo/frente recebem URLs assinadas. A mesma leitura atende os dois
  // grupos, sem downloads de imagem ou chamadas à Meta para descobrir o formato.
  // Todas as métricas acima já estão finais; arte ausente não remove anúncios.
  const metaIds = creatives.filter(c => c.channel === "meta_ads").map(c => c.id);
  const previews = await getMetaCreativePreviews(metaIds, clientId, {
    selectPreviewIds: metadata => rankedCreativeIds(creatives.map(c => ({
      ...c,
      creative_type: metadata.get(c.id)?.creative_type,
      preview_media_type: metadata.get(c.id)?.preview_media_type,
    })), Object.values(commercialFronts).map(front => front.id)),
  }).catch(() => new Map());
  for (const creative of creatives) {
    if (creative.channel !== "meta_ads") continue;
    const preview = previews.get(creative.id);
    if (!preview) continue;
    creative.creative_type = preview.creative_type;
    creative.preview_url = preview.preview_url;
    creative.preview_media_type = preview.preview_media_type;
    creative.refresh_preview = async () => (await getMetaCreativePreviews([creative.id], clientId, { forceRefresh: true }))
      .get(creative.id)?.preview_url ?? null;
  }

  return {
    daily,
    campaigns,
    creatives,
    placesCampaigns,
    classifiedAds: ads.filter(ad => ad.channel === "meta_ads"),
    diagnostics,
    unclassified: {
      campaigns: campaigns.filter(campaign => campaign.front === "unclassified").map(campaign => campaign.name),
      spend: diagnostics.unclassified.spend, leads: diagnostics.unclassified.leads,
    },
    origin: "supabase",
  };
}

export interface OrganicBundle {
  daily: OrganicDaily[];
  posts: OrganicPost[];
  origin: "supabase" | "demo";
}

/**
 * Instagram e Facebook orgânicos ainda não têm ingestão: não existe tabela nem
 * RPC para eles no backend. A tela continua de pé com o gerador de demonstração
 * e um aviso explícito na interface, como manda a direção visual do projeto.
 */
export async function getOrganic(range: DateRange): Promise<OrganicBundle> {
  await delay(160);
  return {
    daily: demoOrganicDaily,
    posts: demoOrganicPosts.filter((post) => post.published_at >= range.start && post.published_at <= range.end),
    origin: "demo",
  };
}

export interface SiteOverviewBundle {
  current: AnalyticsKpis | null;
  previous: AnalyticsKpis | null;
  daily: AnalyticsDailyMetric[];
  origin: "supabase" | "demo";
}

/**
 * KPIs e série diária do GA4. Fica numa consulta separada da aquisição, dos
 * eventos e das landing pages de propósito: cada seção da aba Site tem seu
 * próprio estado de carregamento e de erro, então uma RPC secundária que falhe
 * não derruba os KPIs nem o gráfico principal.
 */
export async function getSiteOverview(range: DateRange, previous?: DateRange): Promise<SiteOverviewBundle> {
  const inRange = (day: AnalyticsDailyMetric, period: DateRange) => day.date >= period.start && day.date <= period.end;
  if (isDemoMode) {
    await delay();
    const comparison = previous ?? comparisonPeriod(range).previous;
    const daily = demoSiteDaily.filter(day => inRange(day, range));
    const previousDaily = demoSiteDaily.filter(day => inRange(day, comparison));
    return { current: analyticsKpis(daily), previous: analyticsKpis(previousDaily), daily, origin: "demo" };
  }
  const overview = await getOverview(range, previous);
  return {
    current: overview.analytics?.current ?? null,
    previous: overview.analytics?.previous ?? null,
    // O recorte por período é defensivo: garante que a série do gráfico nunca
    // inclua dias do período de comparação, qualquer que seja a RPC.
    daily: (overview.analytics?.daily ?? []).filter(day => inRange(day, range)),
    origin: "supabase",
  };
}

/** Último sync bem-sucedido de qualquer fonte, para a pílula "Atualizado" da topbar. */
export async function getLastSync(): Promise<string | null> {
  if (isDemoMode) return new Date(Date.now() - 1000 * 60 * 47).toISOString();
  if (!supabase) return null;
  const clientId = await getClientId();
  const { data, error } = await supabase
    .from("dashboard_sync_runs")
    .select("completed_at")
    .eq("client_id", clientId)
    .eq("status", "success")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data?.completed_at as string | undefined) ?? null;
}
