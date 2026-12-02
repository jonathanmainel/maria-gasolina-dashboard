// @vitest-environment jsdom
import { cleanup,fireEvent,render,screen,waitFor } from '@testing-library/react';
import {afterEach,beforeAll,describe,expect,it,vi} from 'vitest';
import {SettingsView} from './Settings';
import {ManualNumbersPanel} from '../components/ui/editable';
import {resolveCommercialAccess} from '../lib/commercial-access';
import {NETWORK_UNITS_IMPORT_READY} from '../lib/network-import-access';
import {demoGoals,demoDelivery} from '../data/demo';
const save=vi.hoisted(()=>vi.fn(async (_:unknown)=>undefined));
const manual={goals:demoGoals,delivery:demoDelivery,funnel:{franchise:null,condominium:null},results:{franchise:null,condominium:null}};
vi.mock('../lib/manual-inputs',()=>({useManualData:()=>({data:manual,configuredGoals:manual.goals,storage:'supabase'}),useSaveManualData:()=>({mutateAsync:save})}));
vi.mock('../lib/api',()=>({CLIENT_SLUG:'maria-gasolina',isDemoMode:false}));
vi.mock('../lib/supabase',()=>({supabase:null}));
vi.mock('../components/NetworkUnitsPanel',()=>({NetworkUnitsPanel:()=> <div>Cadastro de unidades preservado<input type="file" aria-label="Planilha de unidades" /></div>}));
vi.mock('../theme',()=>({useTheme:()=>({theme:'dark',setTheme:()=>{}})}));
beforeAll(()=>{window.matchMedia ??= ((media:string)=>({media,matches:false,addEventListener(){},removeEventListener(){}})) as any;});
afterEach(()=>{cleanup();save.mockClear();});
const props={shareUrl:'http://localhost/?share=1',onPresent:()=>{}};
describe('permissoes de Metas e Configuracoes',()=>{
 it('viewer consulta valores e utilitarios sem controles de gravacao',()=>{
  render(<SettingsView {...props} access={resolveCommercialAccess('viewer',true)} />);
  expect(screen.getByText('Verba mensal total de mídia')).not.toBeNull();
  expect(screen.queryByRole('button',{name:'Editar dados'})).toBeNull();
  expect(screen.getByLabelText('Planilha de unidades').matches(':disabled')).toBe(true);
  expect(screen.getByText('Seu perfil permite somente leitura de metas e configurações.')).not.toBeNull();
  expect(screen.getByRole('button',{name:'Claro'})).not.toBeNull();expect(save).not.toHaveBeenCalled();
 });
 it.each(['viewer','editor','admin'] as const)('%s permanece bloqueado antes da liberacao',role=>{
  render(<SettingsView {...props} access={resolveCommercialAccess(role,false)} />);
  expect(screen.queryByRole('button',{name:'Editar dados'})).toBeNull();
  expect(screen.getByText('Edição de metas e configurações bloqueada até a liberação das permissões operacionais.')).not.toBeNull();
  expect(screen.getByLabelText('Planilha de unidades').matches(':disabled')).toBe(true);
 });
 it('permissao ainda desconhecida falha em modo somente leitura',()=>{
  render(<SettingsView {...props} />);expect(screen.queryByRole('button',{name:'Editar dados'})).toBeNull();
 });
 it.each(['editor','admin'] as const)('%s pode editar e enviar metas quando liberado',async role=>{
  render(<SettingsView {...props} access={resolveCommercialAccess(role,true)} />);
  expect(screen.getAllByRole('button',{name:'Editar dados'})).toHaveLength(2);
  expect(NETWORK_UNITS_IMPORT_READY).toBe(false);
  expect(screen.getByLabelText('Planilha de unidades').matches(':disabled')).toBe(true);
  expect(screen.getByText('Importação de unidades indisponível até a homologação específica deste serviço.')).not.toBeNull();
  fireEvent.click(screen.getAllByRole('button',{name:'Editar dados'})[0]);
  fireEvent.change(screen.getByLabelText('Verba mensal total de mídia'),{target:{value:'12345'}});
  fireEvent.click(screen.getByRole('button',{name:'Salvar metas'}));
  await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({goals:expect.objectContaining({media_budget:12345}),delivery:manual.delivery})));
 });
 it('compartilhamento descreve login obrigatório sem prometer acesso público',()=>{
  render(<SettingsView {...props} access={resolveCommercialAccess('viewer',true)} />);
  expect(screen.getByText('Link para pessoas já autorizadas a acessar este dashboard')).not.toBeNull();
  expect(screen.getByText(/O login com uma conta autorizada continua obrigatório/)).not.toBeNull();
  expect(document.body.textContent).not.toMatch(/token assinado|sem criar conta|pode ser revogado/);
  expect(screen.getByText(props.shareUrl)).not.toBeNull();
 });
 it("valida o orçamento hierárquico e recalcula os valores ao editar", async () => {
  render(<SettingsView {...props} access={resolveCommercialAccess("editor",true)} />);
  fireEvent.click(screen.getAllByRole("button", {name:"Editar dados"})[0]);
  fireEvent.change(screen.getByLabelText("Verba mensal total de mídia"), {target:{value:"10000"}});
  fireEvent.change(screen.getByLabelText("Percentual da verba para Places"), {target:{value:"30"}});
  expect(screen.getByText(/Places: R\$\s*3\.000,00/)).toBeTruthy();
  const input = document.querySelector("#manual-company_budget") as HTMLInputElement;
  fireEvent.change(input, {target:{value:"3001"}});
  fireEvent.click(screen.getByRole("button", {name:"Salvar metas"}));
  expect(await screen.findByText("A soma das verbas das subcategorias supera a verba de Places.")).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(input, {target:{value:"2999.99"}});
  fireEvent.click(screen.getByRole("button", {name:"Salvar metas"}));
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ commercialGoals: expect.objectContaining({ places_percent: 30, company_budget: 2999.99 }) })));
 });
 it('falha de confirmação mantém rascunho e não mostra sucesso no formulário',async()=>{
  save.mockRejectedValueOnce(new Error('Não foi possível confirmar a gravação.'));
  render(<SettingsView {...props} access={resolveCommercialAccess('editor',true)} />);
  fireEvent.click(screen.getAllByRole('button',{name:'Editar dados'})[0]);
  fireEvent.change(screen.getByLabelText('Verba mensal total de mídia'),{target:{value:'999'}});
  fireEvent.click(screen.getByRole('button',{name:'Salvar metas'}));
  await screen.findByText('Não foi possível confirmar a gravação.');
  expect((screen.getByLabelText('Verba mensal total de mídia') as HTMLInputElement).value).toBe('999');
  expect(screen.queryByText('Valores salvos. As telas já refletem os novos números.')).toBeNull();
 });
 it('revogacao fecha rascunho e impede envio sem apagar o valor exibido',()=>{
  const onSave=vi.fn(async()=>undefined);const fields=[{key:'budget',label:'Verba',kind:'currency' as const}];
  const {rerender}=render(<ManualNumbersPanel title='Meta' fields={fields} values={{budget:500}} onSave={onSave} />);
  fireEvent.click(screen.getByRole('button',{name:'Editar dados'}));fireEvent.change(screen.getByLabelText('Verba'),{target:{value:'999'}});
  rerender(<ManualNumbersPanel title='Meta' fields={fields} values={{budget:500}} onSave={onSave} readOnly />);
  expect(screen.queryByRole('spinbutton')).toBeNull();expect(screen.queryByRole('button',{name:'Salvar'})).toBeNull();
  expect(screen.getByText(/500,00/)).not.toBeNull();expect(onSave).not.toHaveBeenCalled();
 });
});
