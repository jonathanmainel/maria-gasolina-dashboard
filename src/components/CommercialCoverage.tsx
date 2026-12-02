import { conversionCount, integer, money } from "../lib/format";
import type { CoverageDifference, PaidDiagnostics } from "../lib/paid-allocation";

const coverageLabels: Record<CoverageDifference["kind"], string> = {
  "missing-campaign": "Sem linha de campanha",
  "missing-ads": "Sem linhas de anúncio",
  "incomplete-metrics": "Métricas incompletas",
  different: "Valores diferentes",
};

export function CommercialCoverage({ data }: { data: PaidDiagnostics }) {
  const buckets = [
    { label: "Places sem subcategoria", value: data.placesUnassigned },
    { label: "Geral de Places", value: data.general },
    { label: "Não classificado", value: data.unclassified },
  ];
  return <details className="unavailable-section commercial-coverage" style={{ marginBottom: 14 }}>
    <summary>
      <span>Conciliação da classificação
        <small>{integer(data.conflicts.length)} conflitos · {integer(data.differences.length)} diferenças de cobertura</small>
      </span>
    </summary>
    <div className="unavailable-section-content">
      <ul>
        {buckets.map(({ label, value }) => <li key={label}><strong>{label}</strong> · {money(value.spend)} · {conversionCount(value.leads)} leads</li>)}
      </ul>
      <p className="manual-foot">O total atribuído inclui Geral e os resultados conhecidos de Places. A categoria Não classificado fica separada. Alcance e frequência consolidados estão indisponíveis sem deduplicação de público.</p>
      {data.differences.length > 0 && <>
        <p className="manual-foot">Diferenças abaixo são campanha menos anúncios por conta e dia. Valores negativos indicam métricas maiores nos anúncios. Resíduos positivos de campanhas segmentadas são exibidos na categoria sem subcategoria aplicável.</p>
        <div className="table-scroll">
          <table aria-label="Diferenças de cobertura">
            <thead><tr><th>Campanha e conta</th><th>Data</th><th>Cobertura</th><th>Investimento</th><th>Leads</th><th>Impressões</th><th>Cliques</th><th>Cliques no link</th></tr></thead>
            <tbody>
              {data.differences.map(({ key, campaign, accountId, source, date, kind, difference, residual }) => (
                <tr key={key}>
                  <td>{campaign}<small> · {source === "meta_ads" ? "Meta Ads" : "Google Ads"} · {accountId}</small></td>
                  <td>{date}</td><td>{coverageLabels[kind]}{residual && Object.values(residual).some(Boolean) &&
                    <small> · Resíduo preservado de {money(residual.spend)} e {conversionCount(residual.leads)} leads</small>}</td>
                  <td>{money(difference.spend)}</td><td>{conversionCount(difference.leads)}</td>
                  <td>{integer(difference.impressions)}</td><td>{integer(difference.clicks)}</td><td>{integer(difference.linkClicks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
      {data.conflicts.length > 0 && <ul>
        {data.conflicts.map(({ key, campaign, entity, accountId }) => <li key={key}>{entity} · {campaign} · conta {accountId}</li>)}
      </ul>}
    </div>
  </details>;
}
