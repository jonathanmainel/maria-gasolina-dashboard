import { BadgeDollarSign, FileSignature, Info, Layers, Pencil, PiggyBank, Target, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { CommercialFrontSelector } from "../components/CommercialFrontSelector";
import { CommercialFunnelPanel } from "../components/CommercialFunnelPanel";
import { ManualNumbersPanel } from "../components/ui/editable";
import { Kpi, Panel } from "../components/ui/primitives";
import { isDemoMode } from "../lib/api";
import { useDeleteCommercialRecord, useSaveCommercialRecord } from "../lib/commercial-data";
import { COMMERCIAL_DEMO_LABEL } from "../lib/commercial-demo";
import { exampleCrmSummary } from "../lib/commercial-examples";
import { buildCrmSummary } from "../lib/crm";
import { dateTime, integer, money } from "../lib/format";
import { commercialFronts } from "../lib/fronts";
import { funnelFields, funnelToValues, resultFields, resultsToValues, valuesToFunnel, valuesToResults } from "../lib/manual-fields";
import type { DashboardData } from "../lib/use-dashboard";
import type { CommercialFront, DateRange } from "../types";

type Kind = "snapshot" | "result";
export function CrmView({ data, readOnly, range, preview, onPreviewChange, selectedFront: controlledFront, onFrontChange }: { data: DashboardData; readOnly?: boolean; range: DateRange; preview?: boolean; onPreviewChange?: (next: boolean) => void; selectedFront?: CommercialFront; onFrontChange?: (next: CommercialFront) => void }) {
  const saveCommercial = useSaveCommercialRecord();
  const deleteCommercial = useDeleteCommercialRecord();
  const [selectedFront, setSelectedFront] = useState<CommercialFront>("franchise");
  const [localPreview, setLocalPreview] = useState(false);
  const [editor, setEditor] = useState<Kind | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const showingExamples = preview ?? localPreview;
  const front = controlledFront ?? selectedFront;
  const configured = front === "franchise" || front === "condominium";
  useEffect(() => { setEditor(null); setConfirmDelete(false); setDeleteError(""); }, [front, range.start, range.end, showingExamples]);
  const changeFront = (next: CommercialFront) => { setEditor(null); setConfirmDelete(false); setSelectedFront(next); onFrontChange?.(next); };
  const setPreview = (next: boolean) => { setEditor(null); setLocalPreview(next); onPreviewChange?.(next); };
  const operational = data.crm[front] ?? buildCrmSummary(front, null, null, { rows: [] });
  const crm = showingExamples ? exampleCrmSummary(front, range) : operational;
  const meta = commercialFronts[front];
  const name = front === "franchise" ? "Expansão" : meta.short;
  const access = data.commercial?.access;
  const editable = !readOnly && !showingExamples && !data.commercial?.isLoading && !data.commercial?.isError && !!access?.canEdit;
  useEffect(() => { if (!editable) setEditor(null); if (!editable || !access?.canManage) { setConfirmDelete(false); setDeleteError(""); } }, [editable, access?.canManage]);
  const snapshot = data.commercial?.entries[front]?.snapshot ?? null;
  const result = data.commercial?.entries[front]?.result ?? null;
  const example = showingExamples || isDemoMode || crm.snapshot_origin === "example";
  const source = example ? "Dados de exemplo" : crm.snapshot_available || crm.results_available ? "Dados inseridos manualmente" : "Sem registros comerciais";
  const periodLabel = `${range.start.split("-").reverse().join("/")} a ${range.end.split("-").reverse().join("/")}`;
  const stageFields = funnelFields(front).filter(field => field.key.startsWith("stage_"));
  const waiting = configured ? crm.stages.find(stage => stage.id === "waiting") : undefined;
  const visit = configured ? crm.visit_stage : null;
  const ticket = crm.avg_ticket_realized ? crm.avg_ticket : null;
  const openEditor = (kind: Kind) => { setConfirmDelete(false); setDeleteError(""); setEditor(kind); };
  const deleteControls = editor && access?.canManage && !isDemoMode && (editor === "snapshot" ? snapshot : result) ? <div className="commercial-delete-actions">
    {!confirmDelete ? <button type="button" className="secondary-button" onClick={() => setConfirmDelete(true)}>Excluir {editor === "snapshot" ? "pipeline atual" : "resultado do período"}</button> : <div role="alertdialog" aria-label="Confirmar exclusão comercial">
      <p>Excluir {editor === "snapshot" ? "o pipeline atual" : `o resultado de ${periodLabel}`} de {name}? Esta ação remove somente esse registro comercial.</p>
      <button type="button" className="secondary-button" onClick={() => setConfirmDelete(false)} disabled={deleteCommercial.isPending}>Cancelar exclusão</button>
      <button type="button" className="secondary-button" disabled={deleteCommercial.isPending} onClick={async () => { try { await deleteCommercial.mutateAsync({ front, kind: editor, range: { ...range } }); setConfirmDelete(false); setEditor(null); } catch (error) { setDeleteError(error instanceof Error ? error.message : "Não foi possível excluir o registro."); } }}>{deleteCommercial.isPending ? "Excluindo…" : "Confirmar exclusão"}</button>
      {deleteError && <p role="alert" className="manual-error">{deleteError}</p>}
    </div>}
  </div> : null;
  return <div className="view-enter" key={`${front}|${showingExamples}|${range.start}|${range.end}`}>
    <div className="view-head"><div><span className="eyebrow"><i style={{ background: "var(--sky)" }} />Vendas · {source}</span><h1>Pipeline de hoje e <em>resultado do período</em></h1><p>Acompanhe o estoque comercial atual e os resultados informados para o período selecionado.</p></div>
      <div className="crm-head-side"><CommercialFrontSelector front={front} onChange={changeFront} /><span className="crm-source-tag"><Pencil size={11} />{source}</span><button type="button" className="secondary-button" aria-pressed={showingExamples} onClick={() => setPreview(!showingExamples)}>{showingExamples ? "Voltar aos dados reais" : "Visualizar funis ilustrativos"}</button></div></div>
    <div className="crm-note"><Info size={18} />{example ? <span><b>{COMMERCIAL_DEMO_LABEL}.</b> Esta prévia não é salva na operação nem representa resultados reais.</span> : <span>{source}. Snapshot atual e resultados de {periodLabel} são registros separados. A integração com CRM Elo continua pendente.</span>}</div>
    <div className="grid grid-6">
      <Kpi label="Contratos no período" value={crm.contracts} format={integer} accent={meta.accent} icon={<FileSignature size={16} />} hideDelta foot={crm.results_available ? `informado · ${periodLabel}` : "Aguardando preenchimento manual."} />
      <Kpi label="Receita no período" value={crm.revenue} format={money} accent="green" icon={<BadgeDollarSign size={16} />} hideDelta foot={crm.results_available ? `informada · ${periodLabel}` : "Aguardando preenchimento manual."} />
      <Kpi label="Oportunidades abertas" value={configured ? crm.open_opportunities : null} format={integer} accent="sky" icon={<Layers size={16} />} hideDelta foot={configured ? "etapas comerciais a partir de Contato" : "Etapas aguardam configuração."} />
      <Kpi label="Ticket médio" value={ticket} format={money} accent="navy" icon={<Target size={16} />} hideDelta foot={ticket == null ? "Receita ou contratos insuficientes no período." : "receita ÷ contratos do período"} />
      <Kpi label="Em espera" value={waiting?.count ?? null} format={integer} accent="gold" icon={<PiggyBank size={16} />} hideDelta foot={waiting ? "registros nesta etapa hoje" : "Etapa não disponível nesta frente."} />
      <Kpi label={visit?.name ?? "Visita / Call"} value={visit?.count ?? null} format={integer} accent="violet" icon={<Trophy size={16} />} hideDelta foot={visit ? "registros nesta etapa hoje" : "Etapa não disponível nesta frente."} />
    </div>
    {!example && !access?.policyReady && <p className="commercial-access-note" role="status">Edição operacional bloqueada até a aprovação e configuração das permissões no Supabase.</p>}
    {!example && access?.policyReady && !access.canEdit && <p className="commercial-access-note" role="status">Seu perfil permite somente leitura dos dados comerciais.</p>}
    {data.commercial?.isError && <p className="manual-error" role="alert">Não foi possível carregar os registros comerciais. Nenhum exemplo foi usado como substituto.</p>}
    {editable && <div className="manual-actions" style={{ marginTop: 14 }}><button type="button" className="secondary-button" disabled={!configured} onClick={() => openEditor("snapshot")}>Editar pipeline</button><button type="button" className="secondary-button" onClick={() => openEditor("result")}>Editar resultados</button></div>}
    {editable && editor === "snapshot" && configured && <ManualNumbersPanel key={`snapshot-${front}`} title={`Editar pipeline · ${name}`} description="Snapshot atual do Kanban; não representa conversões acumuladas" fields={stageFields} values={funnelToValues(front, snapshot)} initialEditing onCancel={() => setEditor(null)} editingExtra={deleteControls} onSave={async values => { const next = valuesToFunnel(front, values); await saveCommercial.mutateAsync({ front, kind: "snapshot", range, values: { ...next, stage_days: snapshot?.stage_days ?? {}, ...(snapshot?.avg_ticket == null ? {} : { avg_ticket: snapshot.avg_ticket }) } }); setEditor(null); }} saveLabel="Salvar pipeline" />}
    {editable && editor === "result" && <ManualNumbersPanel key={`result-${front}-${periodLabel}`} title={`Editar resultados · ${name}`} description={`Período de referência obrigatório: ${periodLabel}`} fields={resultFields(front)} values={resultsToValues(result)} initialEditing onCancel={() => setEditor(null)} editingExtra={deleteControls} onSave={async values => { await saveCommercial.mutateAsync({ front, kind: "result", range, values: valuesToResults(values) }); setEditor(null); }} saveLabel="Salvar resultado" />}
    <div style={{ marginTop: 14 }}><Panel title={`Pipeline atual · ${name}`} description={crm.snapshot_updated_at ? `Entrada manual · atualizado em ${dateTime(crm.snapshot_updated_at)}` : example && crm.snapshot_available ? "Snapshot ilustrativo" : "Snapshot manual atual"} noTilt>
      {!configured ? <div className="empty-state">Etapas comerciais desta frente aguardam configuração.</div> : !crm.snapshot_available ? <div className="empty-state"><div><strong>Aguardando preenchimento manual.</strong><p>Os dados do pipeline serão exibidos quando houver registros comerciais disponíveis.</p></div></div> : <dl className="manual-readout">{crm.stages.map(stage => <div key={stage.id}><dt>{stage.name}</dt><dd>{integer(stage.count)}</dd></div>)}</dl>}
    </Panel></div>
    <div style={{ marginTop: 14 }}><CommercialFunnelPanel front={front} summary={crm} title={`Pipeline por etapa · ${name}`} hideStageDays /></div>
  </div>;
}
