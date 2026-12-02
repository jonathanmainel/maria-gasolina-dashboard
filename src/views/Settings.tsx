import { Check, Copy, Database, HardDrive, Link2, MonitorPlay, Moon, Printer, Sun } from "lucide-react";
import { useCallback, useState } from "react";
import { NetworkUnitsPanel } from "../components/NetworkUnitsPanel";
import { ManualNumbersPanel } from "../components/ui/editable";
import { Panel } from "../components/ui/primitives";
import {
  deliveryToValues, goalFields, publicationFields, valuesToDelivery, valuesToGoals,
} from "../lib/manual-fields";
import { useManualData, useSaveManualData } from "../lib/manual-inputs";
import { useTheme } from "../theme";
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

export function SettingsView({ shareUrl, onPresent, access }: { shareUrl: string; onPresent: () => void; access?: CommercialAccess }) {
  const { data, configuredGoals, storage, fallbackReason, hasSavedRecord } = useManualData();
  const saveManual = useSaveManualData();
  const [copied, setCopied] = useState(false);
  const [goalDraft, setGoalDraft] = useState<Record<string, string> | null>(null);
  const onGoalDraftChange = useCallback((values: Record<string, string> | null) => setGoalDraft(values), []);
  const { theme, setTheme } = useTheme();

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
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard bloqueado pelo navegador: o link continua visível para cópia manual */ }
  };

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
            values={values}
            onDraftChange={onGoalDraftChange}
            onSave={(next) => {
              const nextGoals = Object.fromEntries(goalFields.flatMap(field => next[field.key] == null ? [] : [[field.key, next[field.key]]]));
              const nextCommercial = Object.fromEntries(Object.entries(next).filter(([key]) => !goalFields.some(field => field.key === key)));
              validateCommercialBudget(nextGoals, nextCommercial);
              return persist({ goals: valuesToGoals(nextGoals), commercialGoals: nextCommercial });
            }}
            summary={<div className="manual-foot">
              <p>Places: {budget ? money(budget.places) : "—"} · Expansão: {budget ? money(budget.expansion) : "—"}{commercial.places_percent != null ? ` (${100 - commercial.places_percent}%)` : ""}</p>
              <p>Distribuído em Places: {budget ? money(budget.distributed) : "—"} · Reserva: {budget ? money(budget.remaining) : "—"}</p>
              {budget && budget.remaining < 0 && <p role="alert">A soma das verbas das subcategorias supera a verba de Places. Ajuste os valores antes de salvar.</p>}
              {placeBudgetFronts.map(front => {
                const amount = commercial[`${front}_budget`]; const leads = commercial[`${front}_leads`]; const cpl = commercial[`${front}_cpl`];
                const necessary = amount != null && leads != null && leads > 0 ? amount / leads : null;
                return <p key={front}>{frontLabels[front]} · CPL necessário: {money(necessary)}{necessary != null && cpl != null && necessary < cpl ? " · inferior ao CPL máximo" : ""}</p>;
              })}
              {(["places", "expansion"] as const).map(front => {
                const amount = budget?.[front]; const leads = front === "places" ? visibleGoals.leads_condominium : visibleGoals.leads_franchise;
                const cpl = front === "places" ? visibleGoals.cpl_condominium : visibleGoals.cpl_franchise;
                const necessary = amount != null && leads != null && leads > 0 ? amount / leads : null;
                return <p key={front}>{front === "places" ? "Places" : "Expansão"} · CPL necessário: {money(necessary)}{necessary != null && cpl != null && necessary < cpl ? " · inferior ao CPL máximo" : ""}</p>;
              })}
              <p>Metas individuais de leads: {placeBudgetFronts.some(front => commercial[`${front}_leads`] != null) ? placeBudgetFronts.reduce((sum, front) => sum + (commercial[`${front}_leads`] ?? 0), 0) : "—"}{!placeBudgetFronts.every(front => commercial[`${front}_leads`] != null) ? " · distribuição incompleta" : ""}{visibleGoals.leads_condominium != null && placeBudgetFronts.some(front => commercial[`${front}_leads`] != null) && placeBudgetFronts.reduce((sum, front) => sum + (commercial[`${front}_leads`] ?? 0), 0) !== visibleGoals.leads_condominium ? " · diferente da meta consolidada" : ""}</p>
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
          <Panel title="Compartilhar visualização somente leitura" description="Link para pessoas já autorizadas a acessar este dashboard" noTilt>
            <div className="share-box">
              <code>{shareUrl}</code>
              <button type="button" className="secondary-button" onClick={() => void copy()}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copiado" : "Copiar link"}</button>
            </div>
            <p style={{ margin: "10px 0 0", color: "var(--muted)", fontSize: 11 }}><Link2 size={12} style={{ verticalAlign: -2 }} /> O link abre a interface sem controles de edição. O login com uma conta autorizada continua obrigatório.</p>
          </Panel>
          <Panel title="Apresentação e exportação" noTilt>
            <div style={{ display: "grid", gap: 10 }}>
              <button type="button" className="primary-button" onClick={onPresent}><MonitorPlay size={15} />Abrir modo apresentação (TV)</button>
              <button type="button" className="secondary-button" onClick={() => window.print()}><Printer size={15} />Exportar relatório em PDF</button>
            </div>
          </Panel>
          <Panel title="Aparência" noTilt>
            <div className="seg" style={{ width: "100%", display: "flex" }}>
              <button type="button" className={theme === "dark" ? "active" : ""} style={{ flex: 1 }} onClick={() => setTheme("dark")}><Moon size={13} style={{ verticalAlign: -2, marginRight: 6 }} />Escuro premium</button>
              <button type="button" className={theme === "light" ? "active" : ""} style={{ flex: 1 }} onClick={() => setTheme("light")}><Sun size={13} style={{ verticalAlign: -2, marginRight: 6 }} />Claro</button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
