// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWarehouseAccess, useWarehouseMutation } from "./beta-integration.warehouse.access";
const state=vi.hoisted(()=>({enabled:true,generation:1,role:"manager",proofSuccess:true,fetching:false,options:null as any,queryOptions:null as any}));
vi.mock("@/hooks/useBetaAccess",()=>({useBetaAccess:(input:any)=>({enabled:state.enabled,blocked:!state.enabled,userId:101,householdId:input.householdId,memberId:input.memberId,generation:state.generation,isCurrent:(snapshot:any)=>state.enabled&&snapshot.userId===101&&snapshot.generation===state.generation})}));
vi.mock("@/lib/trpc",()=>({trpc:{warehouseAdvanced:{getDashboardInsights:{useQuery:(_input:any,options:any)=>{state.queryOptions=options;return{isSuccess:state.proofSuccess,isFetching:state.fetching,isError:false,data:{effectiveRole:state.role,bootstrapEligible:false}};}}}}}));
const mutate=vi.fn();const success=vi.fn();const error=vi.fn();
const endpoint={useMutation:(options:any)=>{state.options=options;return{mutate,mutateAsync:vi.fn(async()=>undefined),isPending:false};}};
function hook(scope="item-34"){const gate=useWarehouseAccess({householdId:12,memberId:1,scope});return{gate,mutation:useWarehouseMutation(endpoint,gate,"operator",{onSuccess:success,onError:error})};}
beforeEach(()=>{state.enabled=true;state.generation=1;state.role="manager";state.proofSuccess=true;state.fetching=false;vi.clearAllMocks();});
afterEach(()=>cleanup());
describe("Warehouse actual snapshot/mutation hook",()=>{
 it("only explicit current server role allows writes",()=>{state.role="viewer";const result=renderHook(()=>hook());result.result.current.mutation.mutate({});expect(mutate).not.toHaveBeenCalled();expect(result.result.current.gate.can("operator")).toBe(false);});
 it.each(["loading","fetching","disabled"])("%s proof never allows writes",mode=>{if(mode==="loading")state.proofSuccess=false;if(mode==="fetching")state.fetching=true;if(mode==="disabled")state.enabled=false;const result=renderHook(()=>hook());result.result.current.mutation.mutate({});expect(mutate).not.toHaveBeenCalled();expect(result.result.current.gate.can("operator")).toBe(false);if(mode==="disabled")expect(state.queryOptions.enabled).toBe(false);});
 it("current callback carries captured snapshot",()=>{renderHook(()=>hook());const snapshot=state.options.onMutate();state.options.onSuccess({ok:true},{},snapshot);expect(success).toHaveBeenCalledWith({ok:true});});
 it("same component cannot authorize old response after A-B-A generation change",()=>{const result=renderHook(()=>hook());const options=state.options;const snapshot=options.onMutate();state.generation=3;result.rerender();options.onSuccess({}, {}, snapshot);options.onError(new Error("late"),{},snapshot);expect(success).not.toHaveBeenCalled();expect(error).not.toHaveBeenCalled();});
 it("changed item scope blocks old response while own identity remains identical",()=>{const result=renderHook(({scope})=>hook(scope),{initialProps:{scope:"item-34"}});const options=state.options;const snapshot=options.onMutate();result.rerender({scope:"item-35"});options.onSuccess({}, {}, snapshot);state.options.onSuccess({}, {}, snapshot);expect(success).not.toHaveBeenCalled();});
 it("unmounted component rejects all late callback effects",()=>{const result=renderHook(()=>hook());const options=state.options;const snapshot=options.onMutate();result.unmount();options.onSuccess({}, {}, snapshot);expect(success).not.toHaveBeenCalled();});
});
