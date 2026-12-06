import { describe, expect, it } from "vitest";
import { hasWarehouseAccess, effectiveWarehouseRole } from "./warehousePermissions";

describe("Lagerrechte", () => {
  it("erlaubt Anzeigezugriff für alle Lagerrollen", () => {
    expect(hasWarehouseAccess("viewer", "viewer")).toBe(true);
    expect(hasWarehouseAccess("operator", "viewer")).toBe(true);
    expect(hasWarehouseAccess("manager", "viewer")).toBe(true);
  });

  it("beschränkt Buchungen und Verwaltung entsprechend der Rollenrangfolge", () => {
    expect(hasWarehouseAccess("viewer", "operator")).toBe(false);
    expect(hasWarehouseAccess("operator", "operator")).toBe(true);
    expect(hasWarehouseAccess("operator", "manager")).toBe(false);
    expect(hasWarehouseAccess("manager", "manager")).toBe(true);
  });
});

describe("fehlende oder beschädigte Persistenzrolle",()=>{ it.each([undefined,null,"admin","","MANAGER",0,false])("%s wird maximal viewer",role=>{expect(effectiveWarehouseRole(role)).toBe("viewer");expect(hasWarehouseAccess(role,"manager")).toBe(false);expect(hasWarehouseAccess(role,"operator")).toBe(false);}); });
