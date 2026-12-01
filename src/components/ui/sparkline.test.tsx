// @vitest-environment jsdom
import {cleanup,render} from "@testing-library/react";
import {afterEach,describe,expect,it} from "vitest";
import {Sparkline} from "./primitives";
afterEach(cleanup);
describe("sparkline sem dados",()=>{
 it("não gera SVG inválido para série ausente",()=>{const {container}=render(<Sparkline points={[]}/>);expect(container.querySelector("path")).toBeNull();});
 it.each([[1],[1,3,2]])("preserva caminho válido com dados %j",(...points)=>{const {container}=render(<Sparkline points={points as number[]}/>);const paths=[...container.querySelectorAll("path")];expect(paths).toHaveLength(2);expect(paths.every(p=>p.getAttribute("d")?.startsWith("M"))).toBe(true);});
 it("mantém a posição dos dias ausentes e desenha segmentos separados", () => {
   const { container } = render(<Sparkline points={[0, 5, null, 3, 0]} />);
   const lines = [...container.querySelectorAll("path[stroke]")].map(path => path.getAttribute("d"));
   expect(lines).toEqual(["M0.0,34.0 L25.0,2.0", "M75.0,14.8 L100.0,34.0"]);
 });
});
