import { useQuery } from "@tanstack/react-query";
import { Activity, AlertCircle, Eye, MousePointerClick, Target } from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "../auth";
import { Kpi, Panel, Skeleton } from "../components/ui/primitives";
import { CLIENT_SLUG, getRetaguardaOrganic, getRetaguardaPaid, isDemoMode } from "../lib/api";
import { integer } from "../lib/format";
import type { PaidMetrics } from "../lib/retaguarda";
import type { DateRange } from "../types";
import { RetaguardaFinance } from "./RetaguardaFinance";

const numberFormat = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 });
const googleConversions = (value: number | null) => value === null ? "—" : numberFormat.format(value);
type SourceStatus = { isPending: boolean; isError: boolean; refetch: () => Promise<unknown> };

export function RetaguardaView({ range, readOnly = false }: { range: DateRange; readOnly?: boolean }) {
  const { session } = useAuth();
  const key = ["retaguarda", CLIENT_SLUG, session?.user.id, range.start, range.end];
  const google = useQuery({ queryKey: [...key, "google_ads"], queryFn: () => getRetaguardaPaid("google_ads", range), retry: 1 });
  const meta = useQuery({ queryKey: [...key, "meta_ads"], queryFn: () => getRetaguardaPaid("meta_ads", range), retry: 1 });
  const organic = useQuery({ queryKey: [...key, "ga4"], queryFn: () => getRetaguardaOrganic(range), retry: 1 });

  const googleData = google.isSuccess ? google.data : undefined;
  const metaData = meta.isSuccess ? meta.data : undefined;
  const organicData = organic.isSuccess ? organic.data : undefined;

  return (
    <div className="view-enter retaguarda-view">
      <div className="view-head">
        <div>
          <span className="eyebrow"><i style={{ background: "var(--gold)" }} />Marketing</span>
          <h1>Retaguarda</h1>
          <p>Resultados de mídia paga e tráfego orgânico no período.</p>
        </div>
      </div>

      <RetaguardaFinance range={range} readOnly={readOnly} />

      <div className="section-title"><h2>Resultados do período</h2></div>
      <div className="panel-stack">
        <SourcePanel title="Google Ads" description="Dados de campanha do Google Ads" status={google} empty={!googleData?.days.size}>
          <PaidCards metrics={googleData?.total} platform="google_ads" />
        </SourcePanel>
        <SourcePanel title="Meta Ads" description="Dados de campanha do Meta Ads" status={meta} empty={!metaData?.days.size}>
          <PaidCards metrics={metaData?.total} platform="meta_ads" />
        </SourcePanel>
        <SourcePanel title="Tráfego orgânico" description="Google Analytics 4" status={organic} empty={!organicData?.days.size}>
          <Kpi label="Sessões orgânicas (GA4)" value={organicData?.total ?? null} format={integer} accent="gold" icon={<Activity size={16} />} hideDelta foot={organicData?.channelLabels.join(" · ")} />
        </SourcePanel>
      </div>

    </div>
  );
}

function SourcePanel({ title, description, status, empty, children }: { title: string; description: string; status: SourceStatus; empty: boolean; children: ReactNode }) {
  return (
    <Panel title={title} description={description} noTilt>
      {status.isPending ? (
        <div role="status" aria-label={`Carregando dados de ${title}`}><Skeleton height={126} /></div>
      ) : status.isError ? (
        <div className="inline-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>Não foi possível carregar os dados de {title}.</span>
          <button type="button" className="secondary-button" onClick={() => void status.refetch()}>Tentar novamente</button>
        </div>
      ) : empty ? (
        <div className="empty-state">{isDemoMode ? "Dados reais disponíveis na versão autenticada." : "Nenhum registro desta fonte no período."}</div>
      ) : children}
    </Panel>
  );
}

function PaidCards({ metrics, platform }: { metrics: PaidMetrics | undefined; platform: "google_ads" | "meta_ads" }) {
  const google = platform === "google_ads";
  const accent = google ? "green" : "sky";
  return (
    <div className="grid grid-3">
      <Kpi label="Impressões" value={metrics?.impressions ?? null} format={integer} accent={accent} icon={<Eye size={16} />} hideDelta />
      <Kpi label="Cliques" value={metrics?.clicks ?? null} format={integer} accent={accent} icon={<MousePointerClick size={16} />} hideDelta />
      <Kpi label={google ? "Conversões" : "Leads"} value={metrics?.conversions ?? null} format={google ? googleConversions : integer} accent={accent} icon={<Target size={16} />} hideDelta />
    </div>
  );
}
