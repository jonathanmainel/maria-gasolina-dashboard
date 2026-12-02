import { MapPinOff } from "lucide-react";
import { useMemo } from "react";
import { integer } from "../lib/format";
import { networkStateCount, toMapCities, unitCountLabel, useNetworkUnits } from "../lib/network-units";
import { AnimatedNumber } from "./ui/primitives";
import { NetworkMap } from "./NetworkMap";

// ---------------------------------------------------------------------------
// Hero da Visão executiva: a presença real da rede
//
// Fonte única: a RPC `get_dashboard_network_units`. Os estados e seus detalhes
// refletem as cidades cadastradas; a sede é identificada em Campinas.
//
// O mapa depende de rede, então o bloco tem três estados: carregando (mantendo
// a moldura do hero), indisponível (sem cair para dado inventado) e carregado.
// Nenhum deles derruba o resto da Visão executiva.
// ---------------------------------------------------------------------------

function HeroFrame({ children }: { children: React.ReactNode }) {
  return <section className="panel hero">{children}</section>;
}

function HeroCopy() {
  return (
    <div className="hero-copy">
      <span className="eyebrow"><i style={{ background: "var(--red)" }} />Rede em expansão</span>
      <h2>Onde a Maria Gasolina já está</h2>
      <p>Presença atual da rede pelo Brasil. Selecione um estado para consultar os municípios e suas unidades.</p>
    </div>
  );
}

export function NetworkHero() {
  const { data, isPending, isError } = useNetworkUnits();

  const mapCities = useMemo(() => (data ? toMapCities(data) : []), [data]);
  const stateCount = useMemo(() => (data ? networkStateCount(data.cities) : 0), [data]);

  if (isPending) {
    return (
      <HeroFrame>
        <HeroCopy />
        <div className="hero-stats">
          {["Unidades", "Cidades", "Estados"].map((label) => (
            <div className="hero-stat" key={label}>
              <small>{label}</small>
              <strong><span className="skeleton hero-stat-skeleton" /></strong>
            </div>
          ))}
        </div>
        <div className="hero-loading" role="status">Carregando a distribuição das unidades…</div>
      </HeroFrame>
    );
  }

  if (isError || !data) {
    return (
      <HeroFrame>
        <HeroCopy />
        <div className="hero-unavailable" role="status">
          <MapPinOff size={20} />
          <strong>Não foi possível carregar a distribuição das unidades.</strong>
          <span>Os demais blocos desta tela seguem atualizados. Recarregue a página para tentar de novo.</span>
        </div>
      </HeroFrame>
    );
  }

  const { summary } = data;
  const empty = summary.total_units === 0;

  return (
    <HeroFrame>
      {!empty && <NetworkMap cities={data.cities} />}
      <HeroCopy />
      {empty ? (
        <div className="hero-unavailable" role="status">
          <MapPinOff size={20} />
          <strong>Nenhuma unidade importada ainda.</strong>
          <span>Envie a planilha da base em Metas e ajustes para o mapa aparecer aqui.</span>
        </div>
      ) : (
        <>
          <div className="hero-stats">
            <div className="hero-stat"><small>Unidades</small><strong><AnimatedNumber value={summary.total_units} format={integer} /></strong></div>
            <div className="hero-stat"><small>Cidades</small><strong><AnimatedNumber value={summary.total_cities} format={integer} /></strong></div>
            <div className="hero-stat"><small>Estados</small><strong><AnimatedNumber value={stateCount} format={integer} /></strong></div>
          </div>
          <div className="hero-legend">
            <span><i style={{ background: "var(--gold)" }} />Sede</span>
            <span><i style={{ background: "var(--red)" }} />Unidades</span>
          </div>
          {/* A lista também comunica a sede sem depender da cor do marcador. */}
          <ul className="sr-only">
            {mapCities.map((city) => (
              <li key={city.key}>
                {city.city} · {city.state}
                {city.isHeadquarters ? " · Sede" : ""}
                {`: ${unitCountLabel(city.unitCount)}`}
              </li>
            ))}
            {summary.unresolved_cities > 0 && (
              <li>
                {summary.unresolved_cities === 1
                  ? "1 cidade sem localização no mapa."
                  : `${summary.unresolved_cities} cidades sem localização no mapa.`}
              </li>
            )}
          </ul>
        </>
      )}
    </HeroFrame>
  );
}
