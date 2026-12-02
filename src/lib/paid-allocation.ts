import type { CampaignRow, Channel, DateRange, FrontDaily, PaidFront } from "../types";
import { directCommercialFront, isPlacesMedia, isAuditedMixedPlaces, resolveCommercialFront, type CommercialInput } from "./commercial-classification";
import { inRange, totals } from "./metrics";

export type MetricRow = {
  metric_date: string;
  source: Channel;
  account_id: string;
  campaign_id: string;
  campaign_name: string | null;
  spend: number | string | null;
  impressions: number | string | null;
  reach: number | string | null;
  clicks: number | string | null;
  link_clicks: number | string | null;
  conversions: number | string | null;
};
export type CampaignDailyRow = MetricRow & { campaign_status: string | null };
export type AdDailyRow = MetricRow & {
  ad_id: string;
  ad_name: string | null;
  adset_id: string | null;
  adset_name: string | null;
};
export type PaidMetrics = Pick<FrontDaily, "spend" | "impressions" | "clicks" | "leads"> & { linkClicks: number | null };

export interface CoverageDifference {
  key: string;
  campaign: string;
  accountId: string;
  source: Channel;
  date: string;
  kind: "missing-campaign" | "missing-ads" | "incomplete-metrics" | "different";
  difference: PaidMetrics;
  residual: PaidMetrics | null;
}

export interface PaidDiagnostics {
  placesUnassigned: PaidMetrics;
  general: PaidMetrics;
  unclassified: PaidMetrics;
  differences: CoverageDifference[];
  conflicts: Array<{ key: string; campaign: string; entity: string; accountId: string }>;
}

type Contribution = FrontDaily & PaidMetrics & { campaignKey: string };
export type ClassifiedAd = PaidMetrics & {
  front: PaidFront; channel: Channel; accountId: string; campaignKey: string; campaignName: string;
  date: string; adId: string; adName: string; groupId: string | null; groupName: string | null;
};

const zero: PaidMetrics = { spend: 0, leads: 0, impressions: 0, clicks: 0, linkClicks: null };
const keys = ["spend", "leads", "impressions", "clicks", "linkClicks"] as const;
const sourceMetrics = ["spend", "conversions", "impressions", "clicks", "link_clicks"] as const;
const precision = 1_000_000;
// The ingestion schema stores monetary amounts and conversions with six decimal places.
const round = (value: number) => Math.round(value * precision) / precision;
const num = (value: number | string | null | undefined) => value == null || !Number.isFinite(Number(value)) ? null : Number(value);
const values = (row: MetricRow): PaidMetrics => ({
  spend: num(row.spend) ?? 0, leads: num(row.conversions) ?? 0, impressions: num(row.impressions) ?? 0,
  clicks: num(row.clicks) ?? 0, linkClicks: num(row.link_clicks),
});
export const paidKey = (...parts: string[]) => JSON.stringify(parts);
const campaignKey = (row: MetricRow) => paidKey(row.source, row.account_id, row.campaign_id);
export const classifiedAdKey = (ad: ClassifiedAd) => paidKey(ad.campaignKey, ad.adId, ad.front);

export function sumPaid(items: readonly PaidMetrics[]): PaidMetrics {
  const result = { ...zero };
  for (const item of items) {
    for (const key of keys) {
      if (key === "linkClicks") {
        if (item[key] != null) result[key] = (result[key] ?? 0) + item[key];
      } else result[key] += item[key];
    }
  }
  return { ...result, spend: round(result.spend), leads: round(result.leads) };
}

function difference(campaign: CampaignDailyRow | undefined, ads: PaidMetrics): PaidMetrics {
  if (!campaign) return { spend: -ads.spend, leads: -ads.leads, impressions: -ads.impressions,
    clicks: -ads.clicks, linkClicks: ads.linkClicks == null ? null : -ads.linkClicks };
  return {
    spend: campaign.spend == null ? 0 : round(Number(campaign.spend) - ads.spend),
    leads: campaign.conversions == null ? 0 : round(Number(campaign.conversions) - ads.leads),
    impressions: campaign.impressions == null ? 0 : Number(campaign.impressions) - ads.impressions,
    clicks: campaign.clicks == null ? 0 : Number(campaign.clicks) - ads.clicks,
    linkClicks: campaign.link_clicks == null ? null : Number(campaign.link_clicks) - (ads.linkClicks ?? 0),
  };
}

const positive = (metric: PaidMetrics): PaidMetrics => ({
  spend: Math.max(0, metric.spend), leads: Math.max(0, metric.leads), impressions: Math.max(0, metric.impressions),
  clicks: Math.max(0, metric.clicks), linkClicks: metric.linkClicks == null ? null : Math.max(0, metric.linkClicks),
});
const nonzero = (metric: PaidMetrics) => keys.some(key => Boolean(metric[key]));

function input(row: MetricRow, name: string | null, ad?: AdDailyRow): CommercialInput {
  return { source: row.source, accountId: row.account_id, campaign: { id: row.campaign_id, name },
    ...(ad && { ad: { id: ad.ad_id, name: ad.ad_name }, group: { id: ad.adset_id, name: ad.adset_name } }) };
}

function normalizeStatus(status: string | null | undefined): CampaignRow["status"] {
  const value = status?.toUpperCase();
  if (value === "ACTIVE" || value === "ENABLED") return "ACTIVE";
  if (value === "REMOVED" || value === "DELETED" || value === "ARCHIVED") return "REMOVED";
  return value === "LEARNING" ? "LEARNING" : "PAUSED";
}

function objective(name: string, channel: Channel) {
  const value = name.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
  if (/\b(RECONHECIMENTO|AWARENESS)\b/.test(value)) return "Reconhecimento";
  if (/\b(RMKT|REMARKETING|RETARGET)\b/.test(value)) return "Remarketing";
  if (/\b(PERFORMANCE ?MAX|PMAX)\b/.test(value)) return "Performance Max";
  if (/\b(SEARCH|PESQUISA)\b/.test(value)) return "Rede de Pesquisa";
  if (/\bDISPLAY\b/.test(value)) return "Display";
  if (/\b(LEADS?|FORMULARIO)\b/.test(value)) return "Leads";
  return channel === "google_ads" ? "Google Ads" : "Meta Ads";
}

type CampaignDay = { campaign?: CampaignDailyRow; ads: AdDailyRow[] };
export function allocatePaidMedia(campaignRows: CampaignDailyRow[], adRows: AdDailyRow[], range: DateRange) {
  const days = new Map<string, CampaignDay>();
  const timestamps = new Map<string, MetricRow>();
  const metadata = new Map<string, CampaignDailyRow>();
  const getDay = (row: MetricRow) => {
    const key = paidKey(campaignKey(row), row.metric_date);
    const bucket = days.get(key) ?? { ads: [] };
    days.set(key, bucket);
    return bucket;
  };
  for (const row of campaignRows) {
    const key = campaignKey(row);
    getDay(row).campaign = row;
    if (!metadata.has(key) || row.metric_date >= metadata.get(key)!.metric_date) metadata.set(key, row);
  }
  for (const row of adRows) {
    const key = campaignKey(row);
    getDay(row).ads.push(row);
    if (!timestamps.has(key) || row.metric_date >= timestamps.get(key)!.metric_date) timestamps.set(key, row);
  }

  const contributions: Contribution[] = [];
  const adsInRange: ClassifiedAd[] = [];
  const differences: CoverageDifference[] = [];
  const conflicts = new Map<string, PaidDiagnostics["conflicts"][number]>();
  for (const [dayKey, { campaign, ads }] of days) {
    const sample = campaign ?? ads[0];
    if (!sample) continue;
    const key = campaignKey(sample);
    const date = sample.metric_date;
    const inCurrent = date >= range.start && date <= range.end;
    const latest = metadata.get(key);
    const label = latest?.campaign_name ?? timestamps.get(key)?.campaign_name ?? sample.campaign_name ?? sample.campaign_id;
    const name = campaign?.campaign_name ?? sample.campaign_name;
    const meta = sample.source === "meta_ads";
    // Determine the grain from evidence on this day. Changing reporting
    // windows must not change a day's attribution.
    const named = directCommercialFront(name);
    const fronts = new Set(named ? [named] : []);
    if (meta) for (const ad of ads) {
      const front = directCommercialFront(ad.ad_name) ?? directCommercialFront(ad.adset_name);
      if (front) fronts.add(front);
    }
    const parentInput = input(sample, name);
    const parent = resolveCommercialFront(parentInput);
    const mixed = isAuditedMixedPlaces(sample.source, sample.campaign_id) ||
      (meta && parent.front !== "franchise" && fronts.size > 1 && [...fronts].every(isPlacesMedia));
    const campaignResolution = resolveCommercialFront({ ...parentInput, mixed });
    const category = campaignResolution.front;
    const add = (front: PaidFront, metrics: PaidMetrics, reach: number | null = null) =>
      contributions.push({ date, channel: sample.source, accountId: sample.account_id, campaignKey: key, front, reach, ...metrics });
    const reportConflict = (id: string, entity: string) => {
      if (inCurrent) conflicts.set(paidKey(key, id), { key: paidKey(key, id), campaign: label, entity, accountId: sample.account_id });
    };
    if (campaignResolution.conflict) reportConflict(sample.campaign_id, name ?? label);
    const classified = ads.map(ad => {
      const adInput = meta ? input(ad, name ?? ad.campaign_name, ad) : parentInput;
      const resolution = resolveCommercialFront({ ...adInput, mixed });
      if (meta && resolution.conflict) reportConflict(ad.ad_id, ad.ad_name ?? ad.ad_id);
      const front = resolution.front === "unclassified" && category === "places_unassigned" ? category : resolution.front;
      return { ...values(ad), front, channel: ad.source, accountId: ad.account_id, campaignKey: key, campaignName: label,
        date, adId: ad.ad_id, adName: ad.ad_name ?? ad.ad_id, groupId: ad.adset_id || null, groupName: ad.adset_name };
    });
    if (inCurrent) adsInRange.push(...classified);

    // Campaign totals remain authoritative for Google (Search and Performance Max).
    // Missing fields in a Meta campaign can still have observations on the ads.
    const missingCampaignValue = !!campaign && sourceMetrics.some(field =>
      campaign[field] == null && ads.some(ad => ad[field] != null));
    const missingAdValue = !!campaign && sourceMetrics.some(field =>
      campaign[field] != null && ads.some(ad => ad[field] == null));
    const split = meta && !(campaign && category === "franchise") &&
      (mixed || !campaign || missingCampaignValue || classified.some(ad => ad.front !== category));
    if (split && ads.length) {
      classified.forEach(ad => add(ad.front, ad));
    } else if (campaign) {
      add(category, values(campaign), split ? null : num(campaign.reach));
    }

    const delta = difference(campaign, sumPaid(classified));
    const residual = split && campaign && ads.length ? positive(delta) : null;
    const residualFront = category === "general" || category === "unclassified" ? category : isPlacesMedia(category) ? "places_unassigned" : "unclassified";
    if (residual && nonzero(residual)) add(residualFront, residual);
    if (inCurrent && (meta || !campaign) && (!campaign || !ads.length || missingCampaignValue || missingAdValue || nonzero(delta))) {
      differences.push({ key: dayKey, campaign: label, accountId: sample.account_id, source: sample.source,
        date, kind: !campaign ? "missing-campaign" : !ads.length ? "missing-ads"
          : missingCampaignValue || missingAdValue ? "incomplete-metrics" : "different",
        difference: delta, residual });
    }
  }

  const current = inRange(contributions, range);
  const campaignSlices = new Map<string, Contribution[]>();
  const placesSlices = new Map<string, Contribution[]>();
  for (const row of current) {
    const key = paidKey(row.campaignKey, row.front);
    const group = campaignSlices.get(key) ?? [];
    group.push(row);
    campaignSlices.set(key, group);
    if (isPlacesMedia(row.front)) {
      const places = placesSlices.get(row.campaignKey) ?? [];
      places.push(row);
      placesSlices.set(row.campaignKey, places);
    }
  }
  const summarize = (key: string, rows: Contribution[], front = rows[0].front as CampaignRow["front"]): CampaignRow => {
    const first = rows[0];
    const campaign = metadata.get(first.campaignKey) ?? timestamps.get(first.campaignKey)!;
    const name = campaign.campaign_name ?? campaign.campaign_id;
    const metrics = totals(rows);
    return { id: campaign.campaign_id, key, name, channel: first.channel, front,
      objective: objective(name, first.channel), status: normalizeStatus("campaign_status" in campaign ? campaign.campaign_status as string | null : null),
      spend: metrics.spend, impressions: metrics.impressions, clicks: metrics.clicks, leads: metrics.leads,
      linkClicks: metrics.linkClicks, cpl: metrics.cpl, cpc: metrics.cpc, ctr: metrics.ctr };
  };
  const campaigns = [...campaignSlices].map(([key, rows]) => summarize(key, rows));
  const placesCampaigns = [...placesSlices].map(([key, rows]) => summarize(key, rows, "places"));
  const forFront = (front: PaidFront) => sumPaid(current.filter(row => row.front === front));
  const diagnostics: PaidDiagnostics = { differences, conflicts: [...conflicts.values()],
    placesUnassigned: forFront("places_unassigned"), general: forFront("general"), unclassified: forFront("unclassified") };
  return { daily: contributions, campaigns, placesCampaigns, ads: adsInRange, diagnostics };
}
