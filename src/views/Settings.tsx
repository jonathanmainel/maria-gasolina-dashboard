import { Database, HardDrive } from "lucide-react";
import { useCallback, useState } from "react";
import { NetworkUnitsPanel } from "../components/NetworkUnitsPanel";
import { ManualNumbersPanel } from "../components/ui/editable";
import { Segmented } from "../components/ui/primitives";
import {
  deliveryToValues, goalFields, publicationFields, valuesToDelivery, valuesToGoals,
} from "../lib/manual-fields";
import { useManualData, useSaveManualData } from "../lib/manual-inputs";
import { NETWORK_UNITS_IMPORT_READY } from "../lib/network-import-access";
import { commercialBudget, placeBudgetFronts, validateCommercialBudget } from "../lib/commercial-goals";
import { money } from "../lib/format";
import type { CommercialAccess } from "../lib/commercial-access";
import type { ManualBusinessData } from "../types";

/** Aviso de onde os dados manuais estão sendo gravados de fato. */
export function ManualStorageNote({ storage, reason, hasSavedRecord = true }: { storage: "supabase" | "local"; reason?: string; hasSavedRecord?: boolean }) {
  if (storage === "supabase") {
    return (
      <div className="storage-note ok">
        <Database size={16} />
        <span>{hasSavedRecord ? <>Os dados manuais estão salvos no Supabase (<code>dashboard_manual_inputs</code>) e valem para todo o time.</> : "Nenhuma configuração manual salva. As metas exibidas são referências iniciais; confirme os valores antes de salvar. Publicações não informadas permanecem indisponíveis."}</span>
      </div>
    );
  }
  return (
    <div className="storage-note warn">
      <HardDrive size={16} />
      <span>
        <b>Salvo apenas neste navegador.</b> {reason ? `${reason}. ` : ""}
        Aplique a migration <code>dashboard_manual_inputs</code> no projeto Supabase para que os valores passem a ser compartilhados entre os usuários.
      </span>
    </div>
  );
}

export function SettingsView({ access }: { access?: CommercialAccess }) {
  const { data, configuredGoals, storage, fallbackReason, hasSavedRecord } = useManualData();
  const saveManual = useSaveManualData();
  const [category, setCategory] = useState<"places" | "expansion">("places");
  const [place, setPlace] = useState<"consolidated" | "condominium" | "company" | "gym" | "hospital">("consolidated");
  const [goalDraft, setGoalDraft] = useState<Record<string, string> | null>(null);
  const onGoalDraftChange = useCallback((values: Record<string, string> | null) => setGoalDraft(values), []);

  const editable = !!access?.canEdit;
  const persist = (patch: Partial<ManualBusinessData>) => {
    if (!editable) return Promise.reject(new Error("Seu perfil não permite editar metas e configurações."));
    return saveManual.mutateAsync({ ...data, goals: (configuredGoals ?? {}) as ManualBusinessData["goals"], ...patch });
  };
  const draftNumbers = goalDraft && Object.fromEntries(Object.entries(goalDraft).flatMap(([key, raw]) => {
    const value = Number(raw.replace(",", "."));
    return raw.trim() && Number.isFinite(value) && value >= 0 ? [[key, value]] : [];
  }));
  const commercial = goalDraft ? draftNumbers! : data.commercialGoals ?? {};
  const visibleGoals = goalDraft ? draftNumbers! : configuredGoals ?? {};
  const budget = commercialBudget(visibleGoals, commercial);
  const validPercent = commercial.places_percent != null && commercial.places_percent >= 0 && commercial.places_percent <= 100;
  const frontLabels = { condominium: "Condomínios", company: "Empresas", gym: "Academias", hospital: "Hospitais" };
  const fields = [
    { key: "media_budget", label: "Verba mensal total de mídia", kind: "currency" as const, optional: true, group: "Orçamento geral" },
    { key: "places_percent", label: "Percentual da verba para Places", kind: "decimal" as const, optional: true, group: "Places", hint: "Sugestão inicial: 30% para Places e 70% para Expansão. Confirme ao salvar." },
    ...goalFields.filter(field => ["leads_condominium", "cpl_condominium"].includes(field.key)).map(field => ({ ...field, optional: true })),
    ...placeBudgetFronts.flatMap(front => [
      { key: `${front}_budget`, label: "Verba mensal", kind: "currency" as const, optional: true, group: frontLabels[front] },
      { key: `${front}_leads`, label: "Meta de leads", optional: true },
      { key: `${front}_cpl`, label: "Meta de CPL", kind: "currency" as const, optional: true },
    ]),
    ...goalFields.filter(field => ["leads_franchise", "cpl_franchise"].includes(field.key)).map((field, index) => ({ ...field, optional: true, ...(index === 0 ? { group: "Expansão" } : {}) })),
    ...goalFields.filter(field => !["media_budget", "leads_condominium", "cpl_condominium", "leads_franchise", "cpl_franchise"].includes(field.key)).map((field, index) => ({ ...field, optional: true, ...(index === 0 ? { group: "Demais metas" } : {}) })),
  ];
  const values = { ...configuredGoals, ...data.commercialGoals };
  const selectedKeys = category === "expansion" ? ["leads_franchise", "cpl_franchise", "contracts_franchise"] : place === "consolidated" ? ["leads_condominium", "cpl_condominium", "contracts_condominium"] : [`${place}_budget`, `${place}_leads`, `${place}_cpl`];
  const visibleKeys = ["media_budget", "places_percent", ...selectedKeys, "posts", "stories", "followers_growth"];
  const selectedBudget = category === "expansion" ? budget?.expansion : place === "consolidated" ? budget?.places : commercial[`${place}_budget`];
  const selectedLeads = category === "expansion" ? visibleGoals.leads_franchise : place === "consolidated" ? visibleGoals.leads_condominium : commercial[`${place}_leads`];
  const selectedCpl = category === "expansion" ? visibleGoals.cpl_franchise : place === "consolidated" ? visibleGoals.cpl_condominium : commercial[`${place}_cpl`];
  const neededCpl = selectedBudget != null && selectedLeads != null && selectedLeads > 0 ? selectedBudget / selectedLeads : null;
  const leadSum = placeBudgetFronts.reduce((sum, front) => sum + (commercial[`${front}_leads`] ?? 0), 0);
  const hasLeadTargets = placeBudgetFronts.some(front => commercial[`${front}_leads`] != null);


  return (
    <div className="view-enter">
      <div className="view-head">
        <div>
          <span className="eyebrow"><i style={{ background: "var(--gold)" }} />Configurações do dashboard</span>
          <h1>Metas e dados de negócio, <em>sem mexer em código</em></h1>
          <p>Tudo o que o time GT+ define aqui alimenta o ritmo do mês, os anéis de entrega e as projeções em todas as telas.</p>
        </div>
      </div>

      <ManualStorageNote storage={storage} reason={fallbackReason} hasSavedRecord={hasSavedRecord} />
      {!editable && <p className="commercial-access-note" role="status">{access?.policyReady
        ? "Seu perfil permite somente leitura de metas e configurações."
        : "Edição de metas e configurações bloqueada até a liberação das permissões operacionais."}</p>}

      {/* Metas e conteúdos usam altura intrínseca; a coluna utilitária não deve
          distribuir sua sobra vertical dentro dos painéis de leitura/edição. */}
      <div className="grid grid-wide">
        <div className="panel-stack">
          <ManualNumbersPanel
            title="Metas do mês"
            description="Alimentam o ritmo do mês, os anéis e as projeções"
            fields={fields}
            visibleFieldKeys={visibleKeys}
            values={values}
            onDraftChange={onGoalDraftChange}
            onSave={(next) => {
              const nextGoals = Object.fromEntries(goalFields.flatMap(field => next[field.key] == null ? [] : [[field.key, next[field.key]]]));
              const nextCommercial = Object.fromEntries(Object.entries(next).filter(([key]) => !goalFields.some(field => field.key === key)));
              validateCommercialBudget(nextGoals, nextCommercial);
              return persist({ goals: valuesToGoals(nextGoals), commercialGoals: nextCommercial });
            }}
            summary={<div className="goals-overview">
              <div className="goals-budget-title">Verba mensal total de mídia: <strong>{money(visibleGoals.media_budget)}</strong></div>
              <div className="goals-budget-bar" role="img" aria-label={!validPercent ? "Distribuição de verba não definida" : `Places ${commercial.places_percent}% e Expansão ${100 - commercial.places_percent!}%`}>
                {validPercent && <><span style={{ width: `${commercial.places_percent}%`, background: "var(--gold)" }} /><span style={{ width: `${100 - commercial.places_percent!}%`, background: "var(--red)" }} /></>}
              </div>
              <p className="manual-foot">Places: {budget ? money(budget.places) : "—"} · {!validPercent ? "—" : `${commercial.places_percent}%`} &nbsp; | &nbsp; Expansão: {budget ? money(budget.expansion) : "—"} · {!validPercent ? "—" : `${100 - commercial.places_percent!}%`}</p>
              {commercial.places_percent != null && !validPercent && <p className="manual-error" role="alert">O percentual de Places deve estar entre 0% e 100%.</p>}
              {commercial.places_percent == null && <p className="manual-foot">Sugestão inicial não confirmada: 30% para Places e 70% para Expansão.</p>}
              <div className="commercial-selection goals-selector">
                <Segmented value={category} onChange={setCategory} options={[{ id: "places", label: "Places" }, { id: "expansion", label: "Expansão" }]} />
                {category === "places" && <label className="sales-front-select" htmlFor="goals-place">Frente comercial<select id="goals-place" value={place} onChange={event => setPlace(event.target.value as typeof place)}><option value="consolidated">Places — Consolidado</option>{placeBudgetFronts.map(front => <option key={front} value={front}>{frontLabels[front]}</option>)}</select></label>}
              </div>
              <p className="manual-foot">Verba mensal atribuída: <strong>{money(selectedBudget)}</strong> · CPL necessário para atingir a meta de leads: <strong>{money(neededCpl)}</strong>{neededCpl != null && selectedCpl != null && neededCpl < selectedCpl ? " · inferior ao CPL máximo" : ""}</p>
              {category === "places" && <div className="manual-foot"><p>Verba total de Places: {budget ? money(budget.places) : "—"} · Distribuída: {budget ? money(budget.distributed) : "—"} · Disponível: {budget ? money(budget.remaining) : "—"}</p><p>Metas individuais de leads: {hasLeadTargets ? leadSum : "—"}{!placeBudgetFronts.every(front => commercial[`${front}_leads`] != null) ? " · distribuição incompleta" : ""}{visibleGoals.leads_condominium != null && hasLeadTargets && leadSum !== visibleGoals.leads_condominium ? " · diferente da meta consolidada" : ""}</p>{budget && budget.remaining < 0 && <p role="alert">A soma das verbas das subcategorias supera a verba de Places. Ajuste os valores antes de salvar.</p>}</div>}
            </div>}
            saveLabel="Salvar metas"
            readOnly={!editable}
          />
          <div className="section-title">
            <div>
              <h2>Dados de negócio sem origem automática</h2>
              <p>As publicações do Instagram ainda não vêm de nenhuma API. Preencha aqui e as telas usam estes números. Os dados de Vendas são preenchidos manualmente pela operação do cliente.</p>
            </div>
          </div>
          <ManualNumbersPanel
            title="Conteúdos postados no mês"
            description="Quantidade por formato no Instagram. Feed e Stories também alimentam o ritmo do mês."
            fields={publicationFields}
            values={deliveryToValues(data.delivery)}
            onSave={(next) => persist({ delivery: valuesToDelivery(next) })}
            saveLabel="Salvar conteúdos"
            readOnly={!editable}
          />
        </div>
        <div className="panel-stack">
          <fieldset disabled={!NETWORK_UNITS_IMPORT_READY || !editable} aria-label="Importação da base de unidades" style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}><NetworkUnitsPanel /></fieldset>
          {!NETWORK_UNITS_IMPORT_READY && <p className="commercial-access-note" role="status">Importação de unidades indisponível até a homologação específica deste serviço.</p>}
        </div>
      </div>
    </div>
  );
}
