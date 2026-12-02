import type { AdDailyRow, CampaignDailyRow } from "../../src/lib/paid-allocation";

export const auditedCampaignId = "120251512561500114";
export const awarenessCampaignId = "120252454201960114";
export const oldCampaignName = "GT+ | LEAD NATIVO | ABO | CONDOMINIOS - CRIATIVOS NOVOS";
export const currentCampaignName = "GT+ | LEAD NATIVO | ABO | PLACES - CRIATIVOS NOVOS";
export const november = { start: "2026-11-01", end: "2026-11-30" };
const awareness = "GT+ | RECONHECIMENTO | CBO | MORADORES CONDOMINIOS";

const campaign = (date: string, name: string, spend: number, conversions: number, impressions: number, clicks: number, link_clicks: number,
  campaign_id = auditedCampaignId): CampaignDailyRow => ({
  source: "meta_ads", account_id: "audit-fixture", campaign_id, campaign_name: name, campaign_status: "ACTIVE",
  metric_date: date, spend, conversions, impressions, clicks, link_clicks, reach: null,
});

// Actual totals for the two audited name periods, condensed to their end dates.
export const campaignDays = [
  campaign("2026-11-11", oldCampaignName, 496.95, 177, 36308, 855, 579),
  campaign("2026-11-30", currentCampaignName, 767.88, 217, 68862, 1540, 1085),
];
const ad = (parent: CampaignDailyRow, ad_id: string, ad_name: string, adset_id: string, spend: number, conversions: number,
  impressions: number, clicks: number, link_clicks: number): AdDailyRow => ({
  ...parent, ad_id, ad_name, adset_id, adset_name: adset_id === "mixed-group" ? "ADV | DIVERSOS" : "ADV | INSTAGRAM",
  spend, conversions, impressions, clicks, link_clicks,
});
export const adDays = [
  ad(campaignDays[0], "120251512694450114", "AD1 - SEM GASTAR 1 REAL", "generic-group", 82.66, 4, 3736, 37, 24),
  ad(campaignDays[0], "120251512694460114", "AD2 - MINIMERCADO AUTONOMO", "generic-group", 9.65, 3, 237, 10, 6),
  ad(campaignDays[0], "120252681795380114", "AD1 - EMPRESA 01", "mixed-group", 0, 0, 2, 1, 1),
  ad(campaignDays[0], "120252682158180114", "AD3 - HOSPITAL", "mixed-group", 0.14, 0, 9, 0, 0),
  ad(campaignDays[0], "120252682225320114", "AD4 - HOSPITAL", "mixed-group", 219.54, 94, 15687, 441, 300),
  ad(campaignDays[0], "120252682293050114", "AD5 - ACADEMIA", "mixed-group", 0, 0, 1, 0, 0),
  ad(campaignDays[0], "120252846489850114", "AD2 - Indique seu condomínio", "condo-group", 184.96, 76, 16636, 366, 248),
  ad(campaignDays[1], "120252682225320114", "AD4 - HOSPITAL", "mixed-group", 390.94, 108, 29609, 704, 498),
  ad(campaignDays[1], "120252846489850114", "AD2 - Indique seu condomínio", "condo-group", 376.94, 109, 39253, 836, 587),
];

export const awarenessDay = campaign("2026-11-30", awareness, 303.21, 0, 180904, 68, 0, awarenessCampaignId);
export const searchDay: CampaignDailyRow = {
  ...campaignDays[1], source: "google_ads", account_id: "google-fixture", campaign_id: "search-fixture",
  campaign_name: "GT+ | SEARCH | COND", spend: 12.5, conversions: 1.25, link_clicks: null,
};
export const pmaxDay: CampaignDailyRow = {
  ...searchDay, campaign_id: "pmax-fixture", campaign_name: "GT+ | PMAX | FRANQ", spend: 120, conversions: 3.125,
};
export const priorCampaign: CampaignDailyRow = {
  ...campaignDays[0], metric_date: "2026-10-11", spend: 45, conversions: 10, impressions: 100, clicks: 20, link_clicks: 15,
};
export const priorAd = ad(priorCampaign, "120252682225320114", "[HOSP] AD4", "mixed-group", 45, 10, 100, 20, 15);
