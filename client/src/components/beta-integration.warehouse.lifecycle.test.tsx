// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuickStockUpdateDialog } from "./QuickStockUpdateDialog";
import { BarcodeScannerDialog } from "./BarcodeScannerDialog";
import { WarehouseManagementSection } from "./WarehouseManagementSection";
import { resetWarehouseTestGate, setWarehouseTestGate } from "@/hooks/beta-integration.warehouse.test-fixture";
const { mutate, query, invalidate, stop } = vi.hoisted(() => ({ mutate: vi.fn(), query: vi.fn(() => ({ data: [] })), invalidate: vi.fn(), stop: vi.fn() }));
let decoder:any;let lateResolve:any;
vi.mock("@/hooks/useBetaAccess",async()=>({useBetaAccess:(await import("@/hooks/beta-integration.warehouse.test-fixture")).mockWarehouseAccess}));
vi.mock("@/hooks/beta-integration.warehouse.access",async()=>{const f=await import("@/hooks/beta-integration.warehouse.test-fixture");return{useWarehouseAccess:f.mockWarehouseAccess,useWarehouseMutation:f.mockWarehouseMutation,invalidateWarehouse:vi.fn()};});
vi.mock("@zxing/browser",()=>({BrowserMultiFormatReader:class{decodeFromConstraints=(_c:any,_v:any,cb:any)=>{decoder=cb;return new Promise(resolve=>{lateResolve=resolve;});};}}));
vi.mock("jsbarcode",()=>({default:vi.fn()}));
vi.mock("react-i18next",()=>({useTranslation:()=>({t:(key:string,options:any)=>typeof options==="string"?options:options?.defaultValue??key})}));
vi.mock("sonner",()=>({toast:{success:vi.fn(),error:vi.fn()}}));
vi.mock("@/lib/trpc",()=>({trpc:{useUtils:()=>({warehouse:{invalidate,listItemStock:{invalidate}},warehouseAdvanced:{invalidate},inventory:{list:{invalidate},getById:{invalidate}}}),warehouse:Object.fromEntries(["listLocations","listItemStock","listBarcodes","listMovements"].map(name=>[name,{useQuery:query}]).concat(["createLocation","createBarcode","createInternalBarcode","deleteBarcode","setMinimumStock","recordMovement"].map(name=>[name,{useMutation:()=>({mutate,isPending:false})}]) as any))}}));
beforeEach(()=>{resetWarehouseTestGate();mutate.mockClear();query.mockClear();stop.mockClear();decoder=undefined;lateResolve=undefined;});
afterEach(()=>{cleanup();vi.useRealTimers();});
const entry={stockId:7,itemId:34,itemName:"Flour",quantity:"1",minimumStock:"2",locationId:4,locationName:"Shelf"};
describe("Warehouse client lifecycle fails closed",()=>{
 it("Beta off scanner and quick stock never mount visible controls",()=>{setWarehouseTestGate(false);render(<><BarcodeScannerDialog open onDetected={mutate} onOpenChange={vi.fn()}/><QuickStockUpdateDialog open householdId={12} memberId={1} entry={entry} onOpenChange={vi.fn()}/></>);expect(screen.queryByRole("dialog")).toBeNull();expect(mutate).not.toHaveBeenCalled();});
 it("management standalone child disables every query when Beta off",()=>{setWarehouseTestGate(false);render(<WarehouseManagementSection householdId={12} memberId={1} itemId={34}/>);expect(query).toHaveBeenCalledTimes(4);for(const call of query.mock.calls as any[])expect(call[1].enabled).toBe(false);expect(screen.queryByText("Barcodes")).toBeNull();});
 it("viewer cannot use QuickStock booking even through a retained handler",()=>{setWarehouseTestGate(true,"viewer");render(<QuickStockUpdateDialog open householdId={12} memberId={1} entry={entry} onOpenChange={vi.fn()}/>);const button=screen.getByRole("button",{name:"Buchen"});expect(button).toBeDisabled();fireEvent.click(button);expect(mutate).not.toHaveBeenCalled();});
 it("revocation after camera detection cancels delayed callback",async()=>{vi.useFakeTimers();const detected=vi.fn();const closed=vi.fn();const view=render(<BarcodeScannerDialog open onDetected={detected} onOpenChange={closed}/>);fireEvent.click(screen.getByRole("button",{name:"Kamera"}));act(()=>decoder({getText:()=>"12345678"},null,{stop}));setWarehouseTestGate(false);view.rerender(<BarcodeScannerDialog open onDetected={detected} onOpenChange={closed}/>);await act(async()=>{vi.advanceTimersByTime(1000);});expect(detected).not.toHaveBeenCalled();expect(closed).not.toHaveBeenCalled();});
 it("late camera startup is stopped after unmount",async()=>{const view=render(<BarcodeScannerDialog open onDetected={mutate} onOpenChange={vi.fn()}/>);fireEvent.click(screen.getByRole("button",{name:"Kamera"}));view.unmount();await act(async()=>lateResolve({stop}));expect(stop).toHaveBeenCalled();});
 it("unmount cancels all delayed scan effects",async()=>{vi.useFakeTimers();const detected=vi.fn();const view=render(<BarcodeScannerDialog open onDetected={detected} onOpenChange={vi.fn()}/>);fireEvent.click(screen.getByRole("button",{name:"Kamera"}));act(()=>decoder({getText:()=>"12345678"},null,{stop}));view.unmount();await act(async()=>vi.advanceTimersByTime(1000));expect(detected).not.toHaveBeenCalled();});
});
