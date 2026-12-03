// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
vi.mock("./supabase",()=>({supabase:null}));
const {createLocationsWorkbook}=await import("./network-spreadsheet");
const {parseUnitsWorkbook}=await import("./network-import");
describe("modelo e exportação",()=>{
 it("cria cabeçalhos, CEP textual e lista com 27 UFs",async()=>{
  const bytes=await createLocationsWorkbook([]); const workbook=new ExcelJS.Workbook(); await workbook.xlsx.load(bytes);
  const sheet=workbook.getWorksheet("Localizações")!;
  expect([sheet.getCell("A1").value,sheet.getCell("B1").value,sheet.getCell("C1").value]).toEqual(["Cidade","UF","CEP"]);
  expect(sheet.getCell("C2").numFmt).toBe("@"); expect(sheet.getCell("B2").dataValidation.formulae?.[0]?.split(",")).toHaveLength(27);
  expect(workbook.getWorksheet("Instruções")).toBeDefined(); expect(sheet.getCell("A2").value).toBeNull();
 });
 it("reimporta duplicatas e linha pendente vazia sem perder registros",async()=>{
  const rows=[{city:"Campinas",state:"SP",postal_code:"01310100"},{city:"Campinas",state:"SP",postal_code:"01310100"},{city:"",state:"",postal_code:""}];
  const bytes=await createLocationsWorkbook(rows,true); const result=await parseUnitsWorkbook(new File([bytes],"exportacao.xlsx"));
  expect(result.rows).toHaveLength(3); expect(result.rows.map(r=>r.postal_code)).toEqual(["01310100","01310100",""]);
 });
 it("preserva pendência quando cidade e UF estão preenchidas",async()=>{
  const bytes=await createLocationsWorkbook([{city:"Campinas",state:"SP",postal_code:"",geography_status:"unresolved"}],true);
  const result=await parseUnitsWorkbook(new File([bytes],"exportacao.xlsx"));
  expect(result.rows[0].force_unresolved).toBe(true);
 });
});
