import { describe, expect, it } from "vitest";
import { buildMunicipalityIndex, prepareImport } from "./domain.ts";
import { MUNICIPALITIES } from "./municipalities.ts";
const index=buildMunicipalityIndex(MUNICIPALITIES);
describe("localizações geográficas", () => {
 it("resolve cidade e UF sem CEP e não armazena campos comerciais", () => {
  const r=prepareImport([{ city:"Campinas", state:"SP", postal_code:"", unit_name:"secreto", neighborhood:"centro", estagio:"Perdido", telefone:"123" }], index);
  expect(r.ok).toBe(true); expect(r.units[0]).toMatchObject({city:"Campinas",state:"SP",geography_status:"resolved",unit_name:"",neighborhood:"",postal_code:""});
 });
 it("preserva linhas repetidas e pendentes", () => {
  const r=prepareImport([{city:"Campinas",state:"SP"},{city:"Campinas",state:"SP"},{city:"",state:"",postal_code:""}],index);
  expect(r.summary).toMatchObject({total_rows:3,valid_rows:3,duplicate_rows:0,unresolved_cities:1}); expect(r.units).toHaveLength(3);
 });
 it("identifica município em endereço com UF explícita", () => {
  const r=prepareImport([{city:"",state:"",address:"Rua Exemplo, Paulínia - SP, 13140-000"}],index);
  expect(r.units[0]).toMatchObject({city:"Paulínia",state:"SP",geography_status:"resolved"});
 });
 it("não inventa município ou UF para endereço ambíguo", () => {
  const r=prepareImport([{city:"",state:"",postal_code:""}],index);
  expect(r.units[0]).toMatchObject({city:"",state:"",municipality_ibge_code:null,geography_status:"unresolved"});
 });
 it("mantém pendente município que diverge do endereço", () => {
  const r=prepareImport([{city:"Campinas",state:"SP",address:"Rua Exemplo, Paulínia - SP"}],index);
  expect(r.units[0].geography_status).toBe("unresolved"); expect(r.errors.map(e=>e.code)).toContain("GEOGRAPHY_CONFLICT");
 });
 it("alerta CEP inválido sem descartar município válido", () => {
  const r=prepareImport([{city:"Campinas",state:"SP",postal_code:"123"}],index);
  expect(r.units[0].geography_status).toBe("resolved"); expect(r.errors.map(x=>x.code)).toContain("INVALID_POSTAL_CODE");
 });
 it("recusa dados estruturais inválidos sem importação parcial", () => {
  expect(prepareImport([{},null],index).ok).toBe(false); expect(prepareImport([],index).ok).toBe(false);
 });
});
