import type { CommercialGoals, Goals } from "../types";

export const placeBudgetFronts = ["condominium", "company", "gym", "hospital"] as const;
export const commercialGoalKeys = [
  "places_percent",
  ...placeBudgetFronts.flatMap(front => [`${front}_budget`, `${front}_leads`, `${front}_cpl`]),
] as const;

export function normalizeCommercialGoals(value: unknown): CommercialGoals {
  const input = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return Object.fromEntries(commercialGoalKeys.flatMap(key => {
    const number = input[key];
    return typeof number === "number" && Number.isFinite(number) && number >= 0 && (key !== "places_percent" || number <= 100)
      ? [[key, number]] : [];
  }));
}

export function commercialBudget(goals: Partial<Goals>, commercial: CommercialGoals) {
  const budget = goals.media_budget;
  const percentage = commercial.places_percent;
  if (budget == null || percentage == null || !Number.isFinite(budget) || budget < 0 || percentage < 0 || percentage > 100) return null;
  const total = Math.round(budget * 100);
  const places = Math.round(total * percentage / 100);
  const distributed = placeBudgetFronts.reduce((sum, front) => sum + Math.round((commercial[`${front}_budget`] ?? 0) * 100), 0);
  return { places: places / 100, expansion: (total - places) / 100, distributed: distributed / 100, remaining: (places - distributed) / 100 };
}

export function validateCommercialBudget(goals: Partial<Goals>, commercial: CommercialGoals) {
  if (Object.values(commercial).some(value => value == null || !Number.isFinite(value) || value < 0)) throw new Error("Informe valores comerciais válidos e iguais ou maiores que zero.");
  if (goals.media_budget != null && (!Number.isFinite(goals.media_budget) || goals.media_budget < 0)) throw new Error("Informe uma verba geral válida.");
  if (commercial.places_percent != null && (commercial.places_percent < 0 || commercial.places_percent > 100)) throw new Error("O percentual de Places deve estar entre 0% e 100%.");
  const result = commercialBudget(goals, commercial);
  if (!result && placeBudgetFronts.some(front => commercial[`${front}_budget`] != null)) throw new Error("Informe a verba geral e o percentual de Places antes de distribuir a verba.");
  if (result && result.remaining < 0) throw new Error("A soma das verbas das subcategorias supera a verba de Places.");
}
