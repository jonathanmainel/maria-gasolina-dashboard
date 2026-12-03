export const REQUIRED_COLUMNS = ["unit_name", "neighborhood", "city", "state", "postal_code"] as const;
export type RequiredColumn = (typeof REQUIRED_COLUMNS)[number];
export interface Municipality { ibgeCode: number; name: string; state: string; latitude: number; longitude: number }
export interface PreparedUnit { source_row_number: number; unit_name: string; neighborhood: string; city: string; state: string; postal_code: string; normalized_unit_name: string; normalized_neighborhood: string; normalized_city: string; normalized_state: string; normalized_postal_code: string; municipality_ibge_code: number | null; municipality_name: string | null; latitude: number | null; longitude: number | null; geography_status: "resolved" | "unresolved" }
export interface ImportIssue { row: number | null; code: string; field?: RequiredColumn; message: string }
export interface ImportSummary { total_rows: number; valid_rows: number; duplicate_rows: number; invalid_rows: number; unresolved_cities: number }
export interface PreparedImport { ok: boolean; error_code: string | null; summary: ImportSummary; errors: ImportIssue[]; units: PreparedUnit[] }
const STATES: Record<string,string> = { acre:"AC", alagoas:"AL", amapa:"AP", amazonas:"AM", bahia:"BA", ceara:"CE", "distrito federal":"DF", "espirito santo":"ES", goias:"GO", maranhao:"MA", "mato grosso":"MT", "mato grosso do sul":"MS", "minas gerais":"MG", para:"PA", paraiba:"PB", parana:"PR", pernambuco:"PE", piaui:"PI", "rio de janeiro":"RJ", "rio grande do norte":"RN", "rio grande do sul":"RS", rondonia:"RO", roraima:"RR", "santa catarina":"SC", "sao paulo":"SP", sergipe:"SE", tocantins:"TO" };
const UFS = new Set(Object.values(STATES));
export function normalizeText(value: string): string { return value.trim().replace(/\s+/gu," ").normalize("NFD").replace(/\p{M}+/gu,"").toLowerCase(); }
export function normalizeState(value: string): string { const text = value.trim().toUpperCase(); return UFS.has(text) ? text : (STATES[normalizeText(value)] ?? text); }
export function normalizePostalCode(value: string): string { return value.replace(/\D/gu,""); }
export function geographyKey(city: string, state: string): string { return `${normalizeState(state)}\u001f${normalizeText(city)}`; }
export function buildMunicipalityIndex(municipalities: readonly Municipality[]): ReadonlyMap<string,Municipality> { const index = new Map<string,Municipality>(); for (const m of municipalities) { const key=geographyKey(m.name,m.state); if(index.has(key)) throw new Error(`Duplicate municipality key: ${key}`); index.set(key,m); } return index; }
function municipalityFromAddress(address: string, index: ReadonlyMap<string,Municipality>): Municipality | null {
  const matches = address.split(/[,;]/u).flatMap(part => {
    const match = part.trim().match(/^(.+?)\s*(?:-|\/|\s)\s*([A-Za-z]{2})(?:\b|$)/u);
    const found = match ? index.get(geographyKey(match[1], match[2])) : undefined;
    return found ? [found] : [];
  });
  const unique = [...new Map(matches.map(m => [m.ibgeCode, m])).values()];
  return unique.length === 1 ? unique[0] : null;
}
export function prepareImport(rows: unknown, index: ReadonlyMap<string,Municipality>): PreparedImport {
  const fail = (code: string, message: string): PreparedImport => ({ok:false,error_code:code,summary:{total_rows:Array.isArray(rows)?rows.length:0,valid_rows:0,duplicate_rows:0,invalid_rows:Array.isArray(rows)?rows.length:0,unresolved_cities:0},errors:[{row:null,code,message}],units:[]});
  if (!Array.isArray(rows)) return fail("INVALID_PAYLOAD","rows must be an array");
  if (!rows.length) return fail("EMPTY_FILE","The import contains no rows.");
  const units: PreparedUnit[]=[]; const errors: ImportIssue[]=[];
  for (const [i, value] of rows.entries()) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return fail("INVALID_ROW",`Invalid row ${i+2}`);
    const row=value as Record<string,unknown>; const get=(key:string)=>typeof row[key]==="string" ? (row[key] as string).trim() : "";
    let city=get("city"), state=normalizeState(get("state")); const postal=get("postal_code");
    const fromAddress=municipalityFromAddress(get("address"),index);
    if (!city && fromAddress && (!state || state===fromAddress.state)) { city=fromAddress.name; state=fromAddress.state; }
    if (city.length>120 || state.length>20 || postal.length>32) return fail("VALUE_TOO_LONG",`Value too long in row ${i+2}`);
    const district=normalizeText(city); if ((!state || state==="SP") && ["sousas", "sousas / campinas", "sousas/campinas", "barao geraldo"].includes(district)) { city="Campinas"; state="SP"; }
    let municipality=index.get(geographyKey(city,state)) ?? null;
    if (!state && city) { const matches=[...index.values()].filter(m=>normalizeText(m.name)===normalizeText(city)); if(matches.length===1) { municipality=matches[0]; state=municipality.state; } }
    if (fromAddress && municipality && fromAddress.ibgeCode !== municipality.ibgeCode) {
      municipality=null;
      errors.push({row:i+2,code:"GEOGRAPHY_CONFLICT",message:"Cidade ou UF diverge do município presente no endereço."});
    }
    if (row.force_unresolved === true) municipality=null;
    const code=normalizePostalCode(postal);
    if (code && !/^\d{8}$/.test(code)) errors.push({row:i+2,code:"INVALID_POSTAL_CODE",field:"postal_code",message:"CEP inválido; confira o valor informado."});
    if (!municipality) errors.push({row:i+2,code:"UNRESOLVED_GEOGRAPHY",message:"Município e UF não identificados com segurança."});
    const canonicalCity=municipality?.name ?? city;
    units.push({source_row_number:i+2,unit_name:"",neighborhood:"",city:canonicalCity,state,postal_code:postal,normalized_unit_name:"",normalized_neighborhood:"",normalized_city:normalizeText(canonicalCity),normalized_state:state,normalized_postal_code:code,municipality_ibge_code:municipality?.ibgeCode??null,municipality_name:municipality?.name??null,latitude:municipality?.latitude??null,longitude:municipality?.longitude??null,geography_status:municipality?"resolved":"unresolved"});
  }
  return {ok:true,error_code:null,summary:{total_rows:rows.length,valid_rows:units.length,duplicate_rows:0,invalid_rows:0,unresolved_cities:units.filter(u=>u.geography_status==="unresolved").length},errors,units};
}
