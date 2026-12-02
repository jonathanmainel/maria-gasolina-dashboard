import { describe, expect, it } from "vitest";
import { commercialEntityKey, resolveCommercialFront } from "./commercial-classification";
import { auditedCampaignId, oldCampaignName } from "../../tests/fixtures/commercial-audit";

const meta = { source: "meta_ads", accountId: "test-account" } as const;

describe("resolução de frente", () => {
  it.each([
    ["AD2 - Indique seu condomínio", "condominium"], ["CONDOMÍNIOS", "condominium"], ["AD/COND.", "condominium"],
    ["AD4 - HOSPITAL", "hospital"], ["[hosp]_AD4", "hospital"], ["grupos para Hospitais", "hospital"],
    ["AD1 - EMPRESA 01", "company"], ["[EMP] AD1 - Vídeo", "company"], ["AD-EMPRESAS", "company"],
    ["AD5 - ACADEMIA", "gym"], ["ad|ACADEMIAS", "gym"], ["[ACAD] AD2 - Estático", "gym"],
    ["[COND] AD3", "condominium"], ["[FRANQ] AD3", "franchise"], ["Franqueado, conheça", "franchise"],
    ["FRANQUIAS", "franchise"], ["[GERAL] AD8", "general"], ["#PLACES | Diversos", "places_unassigned"],
  ])("classifica %s como %s", (name, front) => {
    expect(resolveCommercialFront({ ...meta, ad: { name } }).front).toBe(front);
  });

  it.each(["recondicionado", "superempresa", "prefranqueados", "ACADEMIA123", "HOSPITALAR", "WORKPLACES", "[CONDO]", "condicional"])(
    "evita falso positivo em %s", name => {
      expect(resolveCommercialFront({ ...meta, ad: { name } }).front).toBe("unclassified");
    },
  );

  it("prioriza anúncio, depois conjunto e campanha, e sinaliza conflito", () => {
    const campaign = { name: "[COND] Tráfego" };
    const group = { name: "[EMP] Grupo" };
    expect(resolveCommercialFront({ ...meta, campaign, group, ad: { name: "HOSPITAL" } })).toEqual({ front: "hospital", conflict: true });
    expect(resolveCommercialFront({ ...meta, campaign, group: { name: "EMPRESA" }, ad: { name: "Criativo" } }).front).toBe("company");
    expect(resolveCommercialFront({ ...meta, campaign, group: { name: "Sem segmento" } }).front).toBe("condominium");
    const places = { name: "PLACES - CRIATIVOS NOVOS" };
    expect(resolveCommercialFront({ ...meta, campaign: places, ad: { name: "[FRANQ]" } })).toEqual({ front: "franchise", conflict: true });
    expect(resolveCommercialFront({ ...meta, campaign: places, ad: { name: "[HOSP]" } })).toEqual({ front: "hospital", conflict: false });
  });

  it("protege uma associação confirmada e limita o ID à conta e ao tipo", () => {
    const confirmed = new Map([[commercialEntityKey("meta_ads", "test-account", "ad", "123"), "gym" as const]]);
    const ad = { id: "123", name: "[COND] antigo" };
    expect(resolveCommercialFront({ ...meta, ad }, confirmed)).toEqual({ front: "gym", conflict: true });
    expect(resolveCommercialFront({ ...meta, accountId: "other", ad }, confirmed).front).toBe("condominium");
    expect(resolveCommercialFront({ ...meta, campaign: ad }, confirmed).front).toBe("condominium");
  });

  it("colchetes prevalecem sobre palavras e dois identificadores em conflito ficam para revisão", () => {
    expect(resolveCommercialFront({ ...meta, ad: { name: "[EMP] HOSPITAL" } })).toEqual({ front: "company", conflict: true });
    expect(resolveCommercialFront({ ...meta, ad: { name: "[EMP] [HOSP]" }, campaign: { name: "[COND]" } })).toEqual({ front: "places_unassigned", conflict: true });
  });

  it("a campanha auditada e seus anúncios ambíguos nunca herdam o nome histórico de Condomínios", () => {
    const campaign = { id: auditedCampaignId, name: oldCampaignName };
    expect(resolveCommercialFront({ ...meta, campaign }).front).toBe("places_unassigned");
    expect(resolveCommercialFront({ ...meta, campaign, group: { name: "[COND]" }, ad: {
      id: "120251512694450114", name: "AD1 - SEM GASTAR 1 REAL",
    } }).front).toBe("places_unassigned");
    expect(resolveCommercialFront({ ...meta, campaign, ad: { name: "AD4 - HOSPITAL" } }).front).toBe("hospital");
  });
});
