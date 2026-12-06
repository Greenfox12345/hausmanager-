import { useTranslation } from "react-i18next";
import { ShieldCheck, UserCog } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useWarehouseAccess, useWarehouseMutation, invalidateWarehouse as invalidateAllWarehouse } from "@/hooks/beta-integration.warehouse.access";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

type Props = { householdId: number; memberId: number };
type WarehouseRole = "viewer" | "operator" | "manager";

export function WarehousePermissionsPanel({ householdId, memberId }: Props) {
  const gate = useWarehouseAccess({ householdId, memberId });
  const { t } = useTranslation("inventory");
  const utils = trpc.useUtils();
  const bootstrap = useWarehouseMutation(trpc.warehouseAdvanced.bootstrapManager, gate, "viewer", {
    onSuccess: async () => invalidateAllWarehouse(utils, gate),
    onError: () => toast.error(t("warehouse.bootstrapError")),
  });
  const permissions = trpc.warehouseAdvanced.listMemberPermissions.useQuery({ householdId, memberId }, { enabled: gate.can("manager"), trpc: { abortOnUnmount: true } });
  const updatePermission = useWarehouseMutation<{ householdId: number; memberId: number; targetMemberId: number; role: WarehouseRole }>(trpc.warehouseAdvanced.setMemberPermission, gate, "manager", {
    callbackMinimum: "viewer",
    onMutate: (input) => {
      if (input.targetMemberId === memberId && input.role !== "manager") {
        // Sofort konservativ sperren; erst der neue Serverread bestätigt die Folgerolle.
        utils.warehouseAdvanced.getDashboardInsights.setData({ householdId, memberId }, previous => previous ? { ...previous, effectiveRole: "viewer", bootstrapEligible: false } : previous);
      }
    },
    onSuccess: async () => {
      // Gemeinsame Rollenquelle zuerst aktualisieren: alle Beobachter sperren während des Reads.
      await Promise.all([
        utils.warehouseAdvanced.getDashboardInsights.invalidate({ householdId, memberId }),
        utils.warehouseAdvanced.listMemberPermissions.invalidate({ householdId, memberId }),
      ]);
      if (!gate.current()) return; toast.success(t("warehouse.permissionSaved", "Lagerrolle gespeichert"));
    },
    onError: (error) => { void utils.warehouseAdvanced.getDashboardInsights.invalidate({ householdId, memberId }); toast.error(error.message || t("warehouse.permissionError", "Lagerrolle konnte nicht gespeichert werden.")); },
  });

  if (!gate.enabled) return null;
  if (gate.bootstrapEligible) return <Card className="mb-6"><CardHeader><CardTitle>{t("warehouse.permissions")}</CardTitle></CardHeader><CardContent><Button disabled={!gate.current() || bootstrap.isPending} onClick={() => bootstrap.mutate({ householdId, memberId })}>{t("warehouse.bootstrapManager")}</Button></CardContent></Card>;
  if (!gate.can("manager")) return null;
  if (permissions.isError || !permissions.data) return null;
  return <Card className="mb-6">
    <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-lg"><ShieldCheck className="h-5 w-5 text-primary" />{t("warehouse.permissions", "Lagerrechte")}</CardTitle><CardDescription>{t("warehouse.permissionsDescription", "Anzeigen erlaubt das Einsehen, Buchen erlaubt Zu- und Abgänge, Verwalten erlaubt Korrekturen und Einstellungen.")}</CardDescription></CardHeader>
    <CardContent className="space-y-2">{permissions.data.map((permission) => <div key={permission.memberId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"><div className="flex items-center gap-2 font-medium"><UserCog className="h-4 w-4 text-muted-foreground" />{permission.memberName}</div><Select value={(permission.role ?? "viewer") as WarehouseRole} disabled={!gate.can("manager") || updatePermission.isPending} onValueChange={(value) => updatePermission.mutate({ householdId, memberId, targetMemberId: permission.memberId, role: value as WarehouseRole })}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="viewer">{t("warehouse.roleViewer", "Anzeigen")}</SelectItem><SelectItem value="operator">{t("warehouse.roleOperator", "Buchen")}</SelectItem><SelectItem value="manager">{t("warehouse.roleManager", "Verwalten")}</SelectItem></SelectContent></Select></div>)}</CardContent>
  </Card>;
}
