import { differenceInCalendarDays, getDaysInMonth, parseISO } from "date-fns";
import { isPlacesMedia } from "./commercial-classification";
import type { Channel, DateRange, PaidFront, FrontDaily, FrontTotals, OrganicDaily, OrganicSummary, Platform } from "../types";

export const emptyTotals: FrontTotals = { spend: 0, impressions: 0, reach: null, clicks: 0, linkClicks: null, leads: 0, cpl: null, ctr: null, cpc: null, cpm: null, conv_rate: null };

export function totals(rows: FrontDaily[]): FrontTotals {
  const t = rows.reduce((acc, row) => {
    acc.spend += row.spend;
    acc.impressions += row.impressions;
    acc.clicks += row.clicks;
    acc.leads += row.leads;
    if (row.linkClicks != null) acc.linkClicks = (acc.linkClicks ?? 0) + row.linkClicks;
    return acc;
  }, { spend: 0, impressions: 0, clicks: 0, leads: 0, linkClicks: null as number | null });
  return {
    ...t,
    reach: rows.length === 1 ? rows[0].reach : null,
    cpl: t.leads ? t.spend / t.leads : null,
    ctr: t.impressions ? (t.clicks * 100) / t.impressions : null,
    cpc: t.clicks ? t.spend / t.clicks : null,
    cpm: t.impressions ? (t.spend * 1000) / t.impressions : null,
    conv_rate: t.clicks ? (t.leads * 100) / t.clicks : null,
  };
}

export function inRange<T extends { date: string }>(rows: T[], range: DateRange) {
  return rows.filter((r) => r.date >= range.start && r.date <= range.end);
}

export function byFront(rows: FrontDaily[], front: PaidFront) { return rows.filter((r) => r.front === front); }
export function byPlaces(rows: FrontDaily[]) { return rows.filter((r) => isPlacesMedia(r.front)); }
export function byChannel(rows: FrontDaily[], channel: Channel) { return rows.filter((r) => r.channel === channel); }

export function dailySeries(rows: FrontDaily[]) {
  const map = new Map<string, { date: string; spend: number; leads: number; clicks: number; impressions: number; franchise: number; places: number; meta: number; google: number; spend_franchise: number; spend_places: number }>();
  rows.forEach((r) => {
    const e = map.get(r.date) ?? { date: r.date, spend: 0, leads: 0, clicks: 0, impressions: 0, franchise: 0, places: 0, meta: 0, google: 0, spend_franchise: 0, spend_places: 0 };
    e.spend += r.spend; e.leads += r.leads; e.clicks += r.clicks; e.impressions += r.impressions;
    if (r.front === "franchise") { e.franchise += r.leads; e.spend_franchise += r.spend; }
    if (isPlacesMedia(r.front)) { e.places += r.leads; e.spend_places += r.spend; }
    if (r.channel === "meta_ads") e.meta += r.leads; else e.google += r.leads;
    map.set(r.date, e);
  });
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date)).map((e) => ({ ...e, cpl: e.leads ? e.spend / e.leads : null }));
}

export function weeklySeries(rows: FrontDaily[]) {
  const daily = dailySeries(rows);
  const weeks: Array<{ label: string; spend: number; leads: number; cpl: number | null }> = [];
  for (let i = 0; i < daily.length; i += 7) {
    const chunk = daily.slice(i, i + 7);
    const spend = chunk.reduce((s, d) => s + d.spend, 0);
    const leads = chunk.reduce((s, d) => s + d.leads, 0);
    weeks.push({ label: chunk[0].date.slice(5).split("-").reverse().join("/"), spend, leads, cpl: leads ? spend / leads : null });
  }
  return weeks;
}

// Mapeamento fixo em vez de Intl: o `month: "short"` do pt-BR varia entre
// ambientes ("set." com ponto, às vezes maiúsculo) e o eixo precisa ser estável.
const MONTHS_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Rótulo compacto de um mês de calendário: "2026-09" → "set/26". */
export function monthLabel(key: string) {
  const [year, month] = key.split("-");
  return `${MONTHS_PT[Number(month) - 1]}/${year.slice(2)}`;
}

/**
 * Agrega por mês de calendário (chave YYYY-MM). As linhas já chegam recortadas
 * pelo período e pelo canal, então um mês na borda do período soma só os dias
 * que estão dentro dele. O CPL é investimento do mês / leads do mês — nunca a
 * média dos CPLs diários, que daria o mesmo peso a um dia de 2 leads e a um de 200.
 */
export function monthlySeries(rows: FrontDaily[]) {
  const months = new Map<string, { key: string; spend: number; leads: number }>();
  rows.forEach((r) => {
    const key = r.date.slice(0, 7);
    const m = months.get(key) ?? { key, spend: 0, leads: 0 };
    m.spend += r.spend; m.leads += r.leads;
    months.set(key, m);
  });
  // Ordena pela chave YYYY-MM, não pelo rótulo: "ago/26" viria antes de "jul/26".
  return [...months.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((m) => ({ key: m.key, label: monthLabel(m.key), spend: m.spend, leads: m.leads, cpl: m.leads ? m.spend / m.leads : null }));
}

export function organicSummary(rows: OrganicDaily[], platform: Platform): OrganicSummary {
  const list = rows.filter((r) => r.platform === platform).sort((a, b) => a.date.localeCompare(b.date));
  const first = list[0];
  const last = list[list.length - 1];
  const sum = (k: keyof OrganicDaily) => list.reduce((s, r) => s + (r[k] as number), 0);
  const reach = sum("reach");
  const interactions = sum("likes") + sum("comments") + sum("shares") + sum("saves");
  const followersStart = first ? first.followers - first.new_followers + first.unfollows : 0;
  return {
    platform,
    followers: last?.followers ?? 0,
    followers_start: followersStart,
    new_followers: sum("new_followers"),
    unfollows: sum("unfollows"),
    growth_rate: followersStart ? (((last?.followers ?? 0) - followersStart) * 100) / followersStart : null,
    reach, impressions: sum("impressions"), likes: sum("likes"), comments: sum("comments"), shares: sum("shares"), saves: sum("saves"),
    dms: sum("dms"), profile_visits: sum("profile_visits"),
    engagement_rate: reach ? (interactions * 100) / reach : null,
    posts: sum("posts"), stories: sum("stories"),
  };
}

export function monthProgress(range: DateRange) {
  const end = parseISO(range.end);
  const daysInMonth = getDaysInMonth(end);
  const elapsed = end.getDate();
  return { daysInMonth, elapsed, ratio: elapsed / daysInMonth };
}

export function pacing(actual: number, goal: number, ratio: number) {
  const expected = goal * ratio;
  const projected = ratio > 0 ? actual / ratio : 0;
  return { expected, projected, attainment: goal ? (actual * 100) / goal : null, delta: expected ? ((actual - expected) * 100) / expected : null };
}
