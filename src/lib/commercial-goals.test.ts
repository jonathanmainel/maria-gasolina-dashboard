import { describe, expect, it } from "vitest";
import { commercialBudget, normalizeCommercialGoals, validateCommercialBudget } from "./commercial-goals";
import { normalize } from "./manual-inputs";

describe("metas e orçamento comercial", () => {
  it("preserva metas legadas e inicia metas individuais ausentes", () => {
    const data = normalize({ goals: { media_budget: 10000, leads_condominium: 200, cpl_condominium: 85, leads_franchise: 42, cpl_franchise: 65 } }, false);
    expect(data.goals).toMatchObject({ media_budget: 10000, leads_condominium: 200, cpl_condominium: 85, leads_franchise: 42, cpl_franchise: 65 });
    expect(data.commercialGoals).toEqual({});
  });
  it("calcula a divisão em centavos e conserva a reserva", () => {
    expect(commercialBudget({ media_budget: 10000 }, { places_percent: 30, condominium_budget: 1200, company_budget: 600, gym_budget: 600, hospital_budget: 400 }))
      .toEqual({ places: 3000, expansion: 7000, distributed: 2800, remaining: 200 });
    expect(commercialBudget({ media_budget: 1.01 }, { places_percent: 30 })).toMatchObject({ places: .3, expansion: .71 });
  });
  it("impede percentual inválido e distribuição excedente", () => {
    expect(() => validateCommercialBudget({ media_budget: 100 }, { places_percent: 101 })).toThrow();
    expect(() => validateCommercialBudget({ media_budget: 100 }, { places_percent: 30, company_budget: 31 })).toThrow();
    expect(() => validateCommercialBudget({}, { company_budget: 1 })).toThrow();
  });
  it("mantém dados opcionais ausentes e valores zero explicitamente informados", () => {
    expect(normalizeCommercialGoals({ places_percent: 0, company_budget: 0, gym_budget: null, hospital_cpl: -1 })).toEqual({ places_percent: 0, company_budget: 0 });
    expect(normalize({ commercialGoals: { places_percent: 40, gym_leads: 12 } }, false).commercialGoals).toEqual({ places_percent: 40, gym_leads: 12 });
  });
});
