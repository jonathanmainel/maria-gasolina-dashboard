import { beforeEach, describe, expect, it, vi } from "vitest";
const state=vi.hoisted(() => ({ role:"viewer", adminCreated:0, writes:0 }));
vi.mock("@supabase/supabase-js",()=>({createClient:(_url:string,key:string)=>{
 if(key==="service") { state.adminCreated++; return {from(){ state.writes++; throw Error("unexpected write"); }}; }
 return {auth:{getUser:async()=>({data:{user:{id:"user-1"}},error:null})},from(table:string){
  const chain:any={select:()=>chain,eq:()=>chain,order:()=>chain,limit:()=>chain,maybeSingle:async()=>({data:table==="dashboard_clients"?{id:1,slug:"maria-gasolina"}:table==="dashboard_client_users"?{role:state.role}:null,error:null})}; return chain;
 }};
}}));
vi.stubGlobal("Deno",{env:{get:(key:string)=>({SUPABASE_URL:"https://example.test",SUPABASE_PUBLISHABLE_KEY:"public",SUPABASE_SERVICE_ROLE_KEY:"service"} as Record<string,string>)[key]}});
const {handleRequest}=await import("./index.ts");
function req(dry:boolean) { return new Request("https://example.test",{method:"POST",headers:{Authorization:"Bearer token"},body:JSON.stringify({client_slug:"maria-gasolina",filename:"base.csv",dry_run:dry,rows:[{city:"Campinas",state:"SP"}]})}); }
beforeEach(()=>{state.role="viewer";state.adminCreated=0;state.writes=0;});
describe("permissões da importação",()=>{
 it("recusa viewer inclusive em chamadas diretas",async()=>{const response=await handleRequest(req(false));expect(response.status).toBe(403);expect(state.adminCreated).toBe(0);expect(state.writes).toBe(0)});
 it("permite dry run para editor sem criar cliente privilegiado ou gravar",async()=>{state.role="editor";const response=await handleRequest(req(true));expect(response.status).toBe(200);expect((await response.json()).database_write_performed).toBe(false);expect(state.adminCreated).toBe(0);expect(state.writes).toBe(0)});
 it("recusa confirmação sem prévia e não grava",async()=>{state.role="admin";const response=await handleRequest(req(false));expect(response.status).toBe(409);expect(state.adminCreated).toBe(0)});
});
