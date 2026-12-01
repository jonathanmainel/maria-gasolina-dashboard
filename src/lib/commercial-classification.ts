import type { Channel, CommercialFront, PaidFront } from "../types";

export const isPlacesMedia = (front: PaidFront) => front !== "franchise" && front !== "unclassified";

type Entity = { id?: string | null; name?: string | null };
type Level = "ad" | "group" | "campaign";
export interface CommercialInput {
  source: Channel;
  accountId?: string;
  ad?: Entity;
  group?: Entity;
  campaign?: Entity;
  mixed?: boolean;
}

const tags: Readonly<Record<string, CommercialFront | "general">> = {
  COND: "condominium", EMP: "company", ACAD: "gym", HOSP: "hospital", FRANQ: "franchise", GERAL: "general",
};
const words: Readonly<Record<string, CommercialFront>> = {
  COND: "condominium", CONDOM: "condominium", CONDOMINIO: "condominium", CONDOMINIOS: "condominium",
  EMPRESA: "company", EMPRESAS: "company", ACADEMIA: "gym", ACADEMIAS: "gym", HOSPITAL: "hospital", HOSPITAIS: "hospital",
  FRANQ: "franchise", FRANQUIA: "franchise", FRANQUIAS: "franchise", FRANQUEADO: "franchise", FRANQUEADOS: "franchise",
};

// Confirmed overrides are scoped to the provider, account and entity identity.
// Only audit-confirmed assignments belong here. Mixed/ambiguous evidence lives below.
const confirmedFronts: ReadonlyMap<string, PaidFront> = new Map();
export const commercialEntityKey = (source: Channel, accountId: string, level: Level, id: string) =>
  JSON.stringify([source, accountId, level, id]);

const mixedPlacesCampaign = "120251512561500114";
const ambiguousAds = new Set(["120251512694450114", "120251512694460114"]);
export const isAuditedMixedPlaces = (source: Channel, campaignId?: string | null) =>
  source === "meta_ads" && campaignId === mixedPlacesCampaign;

function evidence(name?: string | null) {
  const normalized = (name ?? "").normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
  const explicit = new Set<PaidFront>();
  const untagged = normalized.replace(/\[\s*([A-Z]+)\s*\]/g, (match, tag: string) => {
    if (!Object.hasOwn(tags, tag)) return match;
    explicit.add(tags[tag]);
    return " ";
  });
  const tokens: string[] = untagged.match(/[A-Z0-9]+/g) ?? [];
  const text = new Set<PaidFront>(tokens.filter(token => Object.hasOwn(words, token)).map(token => words[token]));
  return { explicit, text, places: tokens.includes("PLACES") };
}

/** Direct evidence is useful for detecting multi-front campaigns before using any fallback. */
export function directCommercialFront(name?: string | null) {
  const { explicit, text } = evidence(name);
  const candidates = explicit.size ? explicit : text;
  return candidates.size === 1 ? [...candidates][0] : undefined;
}

export function resolveCommercialFront(input: CommercialInput, overrides = confirmedFronts) {
  const levels = ["ad", "group", "campaign"] as const;
  const signals = levels.map(level => evidence(input[level]?.name));
  const audited = isAuditedMixedPlaces(input.source, input.campaign?.id);
  const ambiguousAd = audited && ambiguousAds.has(input.ad?.id ?? "");
  const votes = new Set<PaidFront>();
  let knownPlaces = audited || signals.some(signal => signal.places);
  let chosen: PaidFront | undefined;
  let ambiguous = false;
  for (const level of levels) {
    const id = input[level]?.id;
    const confirmed = id && overrides.get(commercialEntityKey(input.source, input.accountId ?? "", level, id));
    if (confirmed) {
      votes.add(confirmed);
      chosen ??= confirmed;
    }
  }

  signals.forEach(({ explicit, text }, index) => {
    const candidates = explicit.size ? explicit : text;
    const inherited = (index === 2 && (input.mixed || audited)) || (index > 0 && ambiguousAd);
    if (candidates.size && [...candidates].every(isPlacesMedia) && index === 2) knownPlaces = true;
    if (!inherited || chosen) for (const vote of [...explicit, ...text]) votes.add(vote);
    if (chosen || ambiguous || inherited || !candidates.size) return;
    if (candidates.size === 1) chosen = [...candidates][0];
    // Preserve the established Google campaign interpretation for FRANQ EM COND.
    else if (input.source === "google_ads" && index === 2 && !explicit.size &&
      /\bFRANQ\s+EM\s+COND\b/i.test(input.campaign?.name ?? "")) chosen = "franchise";
    else {
      ambiguous = true;
      knownPlaces ||= [...candidates].every(isPlacesMedia);
    }
  });
  return {
    front: chosen ?? (knownPlaces ? "places_unassigned" : "unclassified"),
    conflict: ambiguous || votes.size > 1 || (chosen === "franchise" && knownPlaces),
  } as const;
}

/** Resource and keyword reports on Google follow the commercial campaign. */
export function classifyFront(name: string | null | undefined): CommercialFront | null {
  const { front } = resolveCommercialFront({ source: "google_ads", campaign: { name } });
  return front === "general" || front === "places_unassigned" || front === "unclassified" ? null : front;
}
