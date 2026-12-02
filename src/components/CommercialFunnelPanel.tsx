import type { CommercialFront, CrmSummary } from "../types";
import { buildCrmSummary } from "../lib/crm";
import { commercialFronts } from "../lib/fronts";
import { dateTime } from "../lib/format";
import { Funnel, Panel } from "./ui/primitives";
export function CommercialFunnelPanel({ front, summary, fit = false, dense = true, title, hideStageDays = false }: { front: CommercialFront; summary?: CrmSummary; fit?: boolean; dense?: boolean; title?: string; hideStageDays?: boolean }) {
  const crm = summary ?? buildCrmSummary(front, null, null, { rows: [] });
  const meta = commercialFronts[front];
  const origin = crm.snapshot_origin === "example" ? "Dados de exemplo" : crm.snapshot_available ? "Entrada manual" : "Integração pendente";
  const configured = front === "franchise" || front === "condominium";
  return <Panel className={fit ? "presentation-funnel" : ""} title={title ?? `Funil comercial · ${meta.short}`} description={crm.snapshot_origin === "example" ? "Snapshot ilustrativo · sem gravação operacional" : crm.snapshot_updated_at ? `Snapshot atualizado em ${dateTime(crm.snapshot_updated_at)}` : "Snapshot atual do Kanban · Implantação é pós-venda"} badge={<span className="badge sky">{origin}</span>} noTilt>
    {!configured ? <div className="empty-state" role="status">Etapas comerciais desta frente aguardam configuração.</div> : crm.snapshot_available ? <>
      <p className="manual-foot">Os valores representam o estoque de registros em cada etapa, não a conversão entre etapas.</p>
      <Funnel stages={hideStageDays ? crm.stages.map(stage => ({ ...stage, avg_days: null })) : crm.stages} color={meta.color} format={value => new Intl.NumberFormat("pt-BR").format(value)} dense={dense} fitHeight={fit} showShare={false} />
    </> : <div className="empty-state" role="status"><div><strong>Aguardando preenchimento manual.</strong><p>Os dados do pipeline serão exibidos quando houver registros comerciais disponíveis.</p></div></div>}
  </Panel>;
}
