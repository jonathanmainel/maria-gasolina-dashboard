import { useMemo, useState } from "react";
import geography from "../data/brazil-states.json";
import type { NetworkCity } from "../types";
import { unitCountLabel } from "../lib/network-units";

const stateNames: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
  ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais",
  PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

export function NetworkMap({ cities }: { cities: NetworkCity[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const byState = useMemo(() => {
    const groups = new Map<string, NetworkCity[]>();
    for (const city of cities) {
      if (!city.resolved) continue;
      const uf = city.state.trim().toUpperCase();
      if (!stateNames[uf] || city.unit_count <= 0) continue;
      groups.set(uf, [...(groups.get(uf) ?? []), city]);
    }
    for (const group of groups.values()) group.sort((a, b) => b.unit_count - a.unit_count || a.city.localeCompare(b.city, "pt-BR"));
    return groups;
  }, [cities]);
  const selectedCities = selected ? byState.get(selected) ?? [] : [];
  const total = selectedCities.reduce((sum, city) => sum + city.unit_count, 0);

  return <div className="hero-canvas network-map" onKeyDown={(event) => { if (event.key === "Escape") setSelected(null); }}>
    <svg className="network-map-svg" viewBox={geography.viewBox} role="group" aria-label="Mapa da rede por estado">
      {geography.states.map(({ uf, path }) => {
        const count = (byState.get(uf) ?? []).reduce((sum, city) => sum + city.unit_count, 0);
        return <path key={uf} d={path} fillRule="evenodd" className={`network-map-state ${count ? "has-units" : "no-units"}`}
          aria-label={`${stateNames[uf]}: ${unitCountLabel(count)}`} role="button" tabIndex={0} aria-pressed={selected === uf}
          onPointerEnter={(event) => { if (event.pointerType !== "touch") setSelected(uf); }}
          onFocus={() => setSelected(uf)} onClick={() => setSelected(uf)}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(uf); } }} />;
      })}
      <circle cx={geography.headquarters[0]} cy={geography.headquarters[1]} r="4.5" className="network-map-headquarters" pointerEvents="none" />
    </svg>
    {selected && <div className="map-tip network-map-tip" role="region" aria-label={`Localizações em ${stateNames[selected]}`}>
      <div className="network-map-tip-head"><strong>{stateNames[selected]}</strong><button type="button" onClick={() => setSelected(null)} aria-label="Fechar detalhes do estado">×</button></div>
      <span>{unitCountLabel(total)} · {selectedCities.length} {selectedCities.length === 1 ? "município" : "municípios"}</span>
      {selectedCities.length ? <ul tabIndex={0} aria-label={`Municípios em ${stateNames[selected]}`}>{selectedCities.map((city) => <li key={`${city.state}-${city.normalized_city}`}><span>{city.city}</span><b>{unitCountLabel(city.unit_count)}</b></li>)}</ul>
        : <p>Nenhuma localização identificada.</p>}
      {selectedCities.length > 7 && <small className="network-map-scroll-hint">Role para consultar todos os municípios.</small>}
    </div>}
  </div>;
}
