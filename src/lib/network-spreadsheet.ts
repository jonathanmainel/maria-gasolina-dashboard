import type { NetworkUnit } from "../types";
const UF_LIST = "AC,AL,AP,AM,BA,CE,DF,ES,GO,MA,MT,MS,MG,PA,PB,PR,PE,PI,RJ,RN,RS,RO,RR,SC,SP,SE,TO";
type LocationRow = Pick<NetworkUnit, "city" | "state" | "postal_code"> & Partial<Pick<NetworkUnit, "geography_status">>;
export async function createLocationsWorkbook(rows: LocationRow[], isExport = false) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Localizações");
  sheet.addRow(["Cidade", "UF", "CEP"]);
  sheet.columns = [{ width: 28 }, { width: 12 }, { width: 18 }];
  rows.forEach(row => sheet.addRow([row.city, row.state, row.postal_code]));
  for (let i = 2; i <= Math.max(5001, rows.length + 1); i++) {
    sheet.getCell(`B${i}`).dataValidation = { type: "list", allowBlank: true, formulae: [`"${UF_LIST}"`] };
    sheet.getCell(`C${i}`).numFmt = "@";
  }
  const instructions = workbook.addWorksheet("Instruções");
  instructions.addRows([["Preenchimento"], ["Informe cidade e UF para identificar o município."], ["CEP é opcional quando cidade e UF estão preenchidas."], ["Cada linha representa uma localização, inclusive quando valores se repetem."], ["Localizações sem identificação suficiente ficam pendentes."]]);
  if (isExport) { instructions.getCell("A7").value = "Quantidade exportada"; instructions.getCell("B7").value = rows.length; }
  if (isExport) rows.forEach((row, index) => {
    if (row.geography_status === "unresolved") {
      const n = index + 10;
      instructions.getCell(`E${n}`).value = index;
      instructions.getCell(`F${n}`).value = row.city;
      instructions.getCell(`G${n}`).value = row.state;
      instructions.getCell(`H${n}`).value = row.postal_code;
    }
  });
  instructions.getColumn(1).width = 90;
  return workbook.xlsx.writeBuffer();
}
export async function downloadLocations(rows: LocationRow[], filename: string, isExport = false) {
  const bytes = await createLocationsWorkbook(rows, isExport);
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}
