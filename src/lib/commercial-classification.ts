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
  if (tokens.includes("PLACES") && tokens.includes("GERAL")) text.add("general");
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
  const signals = Object.fromEntries(levels.map(level => [level, evidence(input[level]?.name)])) as Record<Level, ReturnType<typeof evidence>>;
  const audited = isAuditedMixedPlaces(input.source, input.campaign?.id);
  const ambiguousAd = audited && ambiguousAds.has(input.ad?.id ?? "");
  for (const level of levels) {
    const id = input[level]?.id;
    const confirmed = id && overrides.get(commercialEntityKey(input.source, input.accountId ?? "", level, id));
    if (confirmed) {
      const signal = signals[level];
      const votes = new Set([...signal.explicit, ...signal.text]);
      return { front: confirmed, conflict: votes.size > 0 && (!votes.has(confirmed) || votes.size > 1) } as const;
    }
  }
  const candidates = (level: Level) => signals[level].explicit.size ? signals[level].explicit : signals[level].text;
  const campaign = candidates("campaign");
  const googleException = input.source === "google_ads" && !signals.campaign.explicit.size &&
    /\bFRANQ\s+EM\s+COND\b/i.test(input.campaign?.name ?? "");
  // An audited Places campaign keeps its historical identity even when its name changed.
  const campaignPlaces = audited || signals.campaign.places ||
    (campaign.size > 0 && [...campaign].every(isPlacesMedia));
  if (!audited && (googleException || (!signals.campaign.places && campaign.size === 1 && campaign.has("franchise")))) {
    return { front: "franchise", conflict: false } as const;
  }

  const order: readonly Level[] = campaignPlaces ? levels : ["campaign", "group", "ad"];
  let knownPlaces = campaignPlaces;
  let ambiguousParent = false;
  const votes = new Set<PaidFront>();
  for (const level of order) {
    const signal = signals[level];
    knownPlaces ||= signal.places;
    if (campaignPlaces && ((level === "campaign" && (input.mixed || audited)) || (level !== "ad" && ambiguousAd))) continue;
    const options = new Set(candidates(level));
    if (knownPlaces && options.size > 1 && options.has("franchise")) {
      return { front: "places_unassigned", conflict: true } as const;
    }
    // References to franchisees in Places creatives do not change the campaign's front.
    if (knownPlaces) options.delete("franchise");
    const localVotes = new Set([...signal.explicit, ...signal.text].filter(front => !knownPlaces || front !== "franchise"));
    for (const vote of localVotes) votes.add(vote);
    if (options.size > 1) {
      if (knownPlaces) return { front: "places_unassigned", conflict: true } as const;
      ambiguousParent = true;
      continue;
    }
    if (options.size === 1) {
      const front = [...options][0];
      // Places can intentionally contain several subcategories; retain useful conflict diagnostics.
      if (campaignPlaces) for (const other of levels) {
        if (other === level || (other === "campaign" && (input.mixed || audited)) || (other !== "ad" && ambiguousAd)) continue;
        for (const vote of [...signals[other].explicit, ...signals[other].text]) if (isPlacesMedia(vote)) votes.add(vote);
      }
      return { front, conflict: ambiguousParent || votes.size > 1 } as const;
    }
    if (signal.places && !campaignPlaces && level !== "ad") {
      // A parent identified as Places supplies the front while lower levels can supply its subcategory.
      for (const lower of order.slice(order.indexOf(level) + 1)) {
        const options = [...candidates(lower)].filter(isPlacesMedia);
        if (options.length > 1) return { front: "places_unassigned", conflict: true } as const;
        if (options.length === 1) return { front: options[0], conflict: false } as const;
      }
      return { front: "places_unassigned", conflict: false } as const;
    }
  }
  return { front: knownPlaces ? "places_unassigned" : "unclassified", conflict: ambiguousParent } as const;
}

/** Resource and keyword reports on Google follow the commercial campaign. */
export function classifyFront(name: string | null | undefined): CommercialFront | null {
  const { front } = resolveCommercialFront({ source: "google_ads", campaign: { name } });
  return front === "general" || front === "places_unassigned" || front === "unclassified" ? null : front;
}
