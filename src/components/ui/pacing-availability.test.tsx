// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Pacing } from './primitives';
afterEach(cleanup);
const props={label:'Publicações',goal:20,ratio:0.5,color:'red',format:String};
it('does not project an unavailable manual observation',()=>{
 const {container}=render(<Pacing {...props} actual={null}/>);
 expect(container.querySelector('.pacing-values b')?.textContent).toBe('—');
 expect(screen.getByText('Aguardando preenchimento manual.')).toBeTruthy();
 expect(container.querySelector('.pacing-foot')?.textContent).not.toContain('projeção');
});
it('keeps an explicitly entered zero as an observed value',()=>{
 const {container}=render(<Pacing {...props} actual={0}/>);
 expect(container.querySelector('.pacing-values b')?.textContent).toBe('0');
 expect(container.querySelector('.pacing-foot')?.textContent).toContain('0% da meta');
});
it.each([[14, 20, "Dentro da meta"], [20, 20, "Dentro da meta"], [21, 20, "Acima da meta"]] as const)("classifica CPL %i contra %i", (actual, goal, status) => {
 const {container}=render(<Pacing label="Custo por lead" actual={actual} goal={goal} color="red" format={String} kind="limit" />);
 expect(screen.getByText(status)).toBeTruthy();
 expect(container.querySelector(".pacing-mark")).toBeNull();
 expect(container.querySelector(".pacing-projection")).toBeNull();
});
it("não avalia CPL indisponível ou meta ausente", () => {
 const {rerender,container}=render(<Pacing label="Custo por lead" actual={null} goal={20} color="red" format={String} kind="limit" />);
 expect(container.textContent).not.toMatch(/Dentro da meta|Acima da meta/);
 rerender(<Pacing label="Custo por lead" actual={10} color="red" format={String} kind="limit" />);
 expect(screen.getByText("Meta não definida")).toBeTruthy();
 expect(container.textContent).not.toMatch(/Dentro da meta|Acima da meta/);
});
