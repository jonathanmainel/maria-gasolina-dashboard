// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
vi.mock("./supabase",()=>({supabase:null}));
const { parseUnitsWorkbook }=await import("./network-import");
const table = [["Cidade","UF","CEP","estagio","telefone"],["Campinas","SP","","Perdido","segredo"],["Campinas","SP","","Operando","segredo"],["","","","Negociação","segredo"]];
describe("formatos de localização",()=>{
 for(const ext of ["xlsx","xls","csv"] as const) it(`lê ${ext}, mantém linhas e ignora informações comerciais`,async()=>{
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(table),"Dados");
  const bytes=XLSX.write(wb,{type:"buffer",bookType:ext==="xls"?"biff8":ext});
  const parsed=await parseUnitsWorkbook(new File([bytes],`base.${ext}`));
  expect(parsed.rows).toHaveLength(3); expect(parsed.rows[0].city).toBe("Campinas"); expect(parsed.rows[1].city).toBe("Campinas");
  expect(JSON.stringify(parsed.rows)).not.toContain("segredo"); expect(JSON.stringify(parsed.rows)).not.toContain("Perdido");
 });
});
