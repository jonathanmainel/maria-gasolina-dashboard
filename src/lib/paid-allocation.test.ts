import { describe, expect, it } from "vitest";
import { adDays, awarenessDay, auditedCampaignId, campaignDays, currentCampaignName, november, pmaxDay, priorAd, priorCampaign, searchDay } from "../../tests/fixtures/commercial-audit";
import { classifiedMetaDetail } from "./detail-rows";
import { frontPerformanceSeries } from "./front-performance";
import { byFront, byPlaces, dailySeries, inRange, totals } from "./metrics";
import { allocatePaidMedia } from "./paid-allocation";
import { comparisonPeriod } from "./reporting-period";

describe("conciliação das frentes de mídia", () => {
  it("mantém o total da campanha de Expansão e classifica seus anúncios na mesma frente", () => {
    const campaign = { ...campaignDays[0], campaign_id: "franchise-test", campaign_name: "GT+ | LEAD NATIVO | CBO | FRANQUIA - TESTE DE NOVOS CRIATIVOS", spend: 100, conversions: 10 };
    const ad = { ...adDays[0], campaign_id: campaign.campaign_id, campaign_name: campaign.campaign_name, ad_name: "AD3 - 150 CONDOMINIOS", spend: 90, conversions: 8 };
    const result = allocatePaidMedia([campaign], [ad], november);
    expect(result.campaigns).toMatchObject([{ front: "franchise", spend: 100, leads: 10 }]);
    expect(result.ads).toMatchObject([{ front: "franchise", adName: "AD3 - 150 CONDOMINIOS" }]);
    expect(result.diagnostics.conflicts).toEqual([]);
    expect(result.diagnostics.differences).toHaveLength(1);
    expect(result.daily).toHaveLength(1);
  });

  it("preserva os totais de campanha do Google sem segmentar por anúncio", () => {
    const campaign = { ...searchDay, campaign_id: "google-franchise", campaign_name: "FRANQUIA", spend: 100, conversions: 4.5 };
    const ad = { ...adDays[0], source: "google_ads" as const, account_id: campaign.account_id, campaign_id: campaign.campaign_id,
      campaign_name: campaign.campaign_name, metric_date: campaign.metric_date, ad_name: "CONDOMINIOS", spend: 80, conversions: 3 };
    const result = allocatePaidMedia([campaign], [ad], november);
    expect(result.campaigns).toMatchObject([{ front: "franchise", spend: 100, leads: 4.5 }]);
    expect(result.ads).toMatchObject([{ front: "franchise" }]);
    expect(result.daily).toHaveLength(1);
  });
  it("reproduz os valores auditados, mantém zero observado e consolida a campanha uma vez", () => {
    const result = allocatePaidMedia(campaignDays, adDays, november);
    expect(result.diagnostics.differences).toEqual([]);
    expect(result.campaigns.map(({ front, spend, leads }) => [front, Math.round(spend * 100), leads]).sort()).toEqual([
      ["company", 0, 0], ["condominium", 56190, 185], ["gym", 0, 0], ["hospital", 61062, 202], ["places_unassigned", 9231, 7],
    ]);
    expect(result.placesCampaigns).toHaveLength(1);
    expect(result.placesCampaigns[0]).toMatchObject({ id: auditedCampaignId, name: currentCampaignName, leads: 394,
      impressions: 105170, clicks: 2395, linkClicks: 1664, objective: "Leads" });
    expect(result.placesCampaigns[0].spend).toBeCloseTo(1264.83);
    expect(totals(byPlaces(result.daily)).reach).toBeNull();
    expect(result.diagnostics.placesUnassigned).toMatchObject({ spend: 92.31, leads: 7 });
  });

  it("conjuntos mistos, cards, gráficos, campanhas e criativos usam as mesmas parcelas", () => {
    const result = allocatePaidMedia(campaignDays, adDays, november);
    const hospital = byFront(result.daily, "hospital");
    const chart = frontPerformanceSeries(hospital, november, "daily");
    expect(chart.map(({ leads }) => leads).filter(value => value !== null)).toEqual([94, 108]);
    expect(dailySeries(result.daily).map(day => day.places)).toEqual([177, 217]);
    const card = totals(hospital);
    expect(card.cpl).toBeCloseTo(610.62 / 202);
    expect(card.cpc).toBeCloseTo(610.62 / 1145);
    expect(card.ctr).toBeCloseTo(1145 * 100 / 45305);
    expect(card.cpm).toBeCloseTo(610.62 * 1000 / 45305);
    expect(card.linkClicks).toBe(798);
    expect(classifiedMetaDetail(result.ads, "hospital", "group")).toMatchObject([{ item_id: "mixed-group", results: 202 }]);
    expect(classifiedMetaDetail(result.ads, "company", "group")).toMatchObject([{ item_id: "mixed-group", results: 0, impressions: 2 }]);
    expect(classifiedMetaDetail(result.ads, "hospital", "ad").map(row => row.item_name)).toEqual(["AD3 - HOSPITAL", "AD4 - HOSPITAL"]);
    expect(classifiedMetaDetail(result.ads, "gym", "ad").map(row => row.item_name)).toEqual(["AD5 - ACADEMIA"]);
  });

  it("distingue lacunas e sobras por métrica, mantém a parcela com evidência e evita resíduos proporcionais", () => {
    const result = allocatePaidMedia([campaignDays[0]], [
      { ...adDays[4], spend: 600, conversions: 94 },
      { ...adDays[7], campaign_id: "metacampaign-with-no-campaign-daily", campaign_name: "PLACES" },
    ], november);
    const difference = result.diagnostics.differences.find(issue => issue.kind === "different");
    expect(difference).toMatchObject({ difference: { spend: -103.05, leads: 83 }, residual: { spend: 0, leads: 83 } });
    expect(result.diagnostics.differences.some(issue => issue.kind === "missing-campaign")).toBe(true);
    expect(result.diagnostics.placesUnassigned).toMatchObject({ spend: 0, leads: 83 });
    expect(totals(byFront(result.daily, "hospital")).spend).toBeCloseTo(990.94);
    const missingAds = allocatePaidMedia([campaignDays[0]], [], november);
    expect(missingAds.diagnostics.differences[0].kind).toBe("missing-ads");
    expect(missingAds.diagnostics.placesUnassigned).toMatchObject({ spend: 496.95, leads: 177 });
  });

  it("retém valores observados no anúncio quando o campo não veio na campanha", () => {
    const parent = { ...campaignDays[0], campaign_id: "hospital-campaign", campaign_name: "HOSPITAL", spend: null,
      conversions: 94, impressions: 15687, clicks: 441, link_clicks: 300 };
    const hospital = { ...adDays[4], campaign_id: parent.campaign_id, campaign_name: parent.campaign_name };
    const result = allocatePaidMedia([parent], [hospital], november);
    expect(totals(byFront(result.daily, "hospital")).spend).toBe(219.54);
    expect(result.diagnostics.differences[0].kind).toBe("incomplete-metrics");
  });

  it("inclui Geral em Places e distingue mídia sem categoria conhecida", () => {
    const general = { ...campaignDays[0], campaign_id: "general", campaign_name: "[GERAL] Tráfego" };
    const unknown = { ...campaignDays[0], campaign_id: "unknown", campaign_name: "Institucional" };
    const result = allocatePaidMedia([general, unknown], [], november);
    expect(totals(byPlaces(result.daily)).leads).toBe(177);
    expect(result.diagnostics.general.leads).toBe(177);
    expect(result.diagnostics.unclassified.leads).toBe(177);
    expect(result.diagnostics.placesUnassigned.leads).toBe(0);
  });

  it("preserva Search e PMax, separa reconhecimento de frente e agrupa por plataforma e conta", () => {
    const repeatId = { ...searchDay, campaign_id: auditedCampaignId };
    const otherAccount = { ...repeatId, account_id: "google-other" };
    const result = allocatePaidMedia([...campaignDays, awarenessDay, repeatId, otherAccount, pmaxDay], adDays, november);
    expect(result.campaigns.find(c => c.id === awarenessDay.campaign_id)).toMatchObject({ front: "condominium", objective: "Reconhecimento", spend: 303.21, leads: 0 });
    expect(result.campaigns.filter(c => c.id === auditedCampaignId && c.channel === "google_ads")).toHaveLength(2);
    expect(result.campaigns.find(c => c.id === pmaxDay.campaign_id)).toMatchObject({ front: "franchise", objective: "Performance Max", leads: 3.125 });
    expect(result.campaigns.find(c => c.channel === "google_ads" && c.id === auditedCampaignId)).toMatchObject({ objective: "Rede de Pesquisa", leads: 1.25 });
    expect(result.placesCampaigns.filter(c => c.id === auditedCampaignId)).toHaveLength(3);
  });

  it("preserva a atribuição histórica em MTD e períodos personalizados", () => {
    const result = allocatePaidMedia([priorCampaign, ...campaignDays], [priorAd, ...adDays], november);
    const priorMtd = comparisonPeriod(november, "mtd").previous;
    const fixed = { start: "2026-11-12", end: "2026-11-30" };
    expect(totals(inRange(byFront(result.daily, "hospital"), priorMtd)).leads).toBe(10);
    expect(totals(inRange(byFront(result.daily, "hospital"), comparisonPeriod(fixed).previous)).leads).toBe(94);
    expect(totals(inRange(byFront(result.daily, "hospital"), fixed)).leads).toBe(108);
    expect(allocatePaidMedia([campaignDays[0]], adDays.filter(ad => ad.metric_date === campaignDays[0].metric_date), november)
      .daily.map(row => row.front)).toEqual(result.daily.filter(row => row.date === campaignDays[0].metric_date).map(row => row.front));
  });
});
