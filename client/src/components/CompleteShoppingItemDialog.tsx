import { useState, useEffect, useRef, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PhotoUpload } from "./PhotoUpload";
import { BalanceEffortFields, type BalanceEffortDraft } from "./BalanceEffortFields";
import { QuickCategoryCreate } from "./QuickCategoryCreate";
import { Loader2, ChevronDown, ChevronRight, Package, TriangleAlert, Trash2, X } from "lucide-react";
import { QuantityInput, type UnitOption } from "@/components/QuantityInput";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { trpc } from "@/lib/trpc";
import { useCompatAuth } from "@/hooks/useCompatAuth";
import { useTranslation } from "react-i18next";
import {
  createShoppingInventoryDraft,
  selectShoppingInventoryDrafts,
  updateShoppingInventoryDetails,
  type ShoppingInventoryDraft,
} from "@shared/shoppingInventoryDrafts";

interface ShoppingItem {
  id: number;
  name: string;
  details?: string | null;
  categoryId: number | null;
  photoUrls?: any;
  quantity?: string | null;
  unitId?: number | null;
}

interface CompleteShoppingItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: ShoppingItem[];
  onComplete: (data: {
    itemIds: number[];
    itemsToInventory?: {
      itemId: number;
      name: string;
      categoryId: number;
      details?: string;
      photoUrls?: {url: string, filename: string}[];
      ownershipType: "personal" | "household";
      ownerIds?: number[];
      quantity?: number | null;
      unitId?: number | null;
    }[];
    balanceEfforts?: BalanceEffortDraft[];
  }) => Promise<void>;
}

export function CompleteShoppingItemDialog({
  open,
  onOpenChange,
  items,
  onComplete,
}: CompleteShoppingItemDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const inventoryUploadsRef = useRef(new Set<number>());
  const [inventoryUploads, setInventoryUploads] = useState<Set<number>>(new Set());
  const receiptUploadingRef = useRef(false);
  const [receiptUploading, setReceiptUploading] = useState(false);
  const isUploading = inventoryUploads.size > 0 || receiptUploading;
  const [balanceEfforts, setBalanceEfforts] = useState<BalanceEffortDraft[]>([]);
  const [balanceValid, setBalanceValid] = useState(true);
  const balanceValidRef = useRef(true);
  const prevOpenRef = useRef(open);
  
  const { t } = useTranslation(["shopping", "common", "balance"]);
  const { household, member } = useCompatAuth();
  
  // Load shopping categories (use as inventory categories)
  const { data: inventoryCategories = [] } = trpc.shopping.listCategories.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open && items.length > 0 }
  );
  
  // Load household members
  const { data: householdMembers = [] } = trpc.household.getHouseholdMembers.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open && items.length > 0 }
  );
  
  // Items to inventory state
  const [selectedItems, setSelectedItems] = useState<Set<number>>(new Set());
  const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());
  const [inventoryData, setInventoryData] = useState<Record<number, ShoppingInventoryDraft>>({});

  const handleInventoryUploadingChange = useCallback((itemId: number, uploading: boolean) => {
    if (uploading) inventoryUploadsRef.current.add(itemId);
    else inventoryUploadsRef.current.delete(itemId);
    setInventoryUploads(new Set(inventoryUploadsRef.current));
  }, []);
  const handleReceiptUploadingChange = useCallback((uploading: boolean) => {
    receiptUploadingRef.current = uploading;
    setReceiptUploading(uploading);
  }, []);
  const handleBalanceValidityChange = useCallback((valid: boolean) => {
    balanceValidRef.current = valid;
    setBalanceValid(valid);
  }, []);
  const isBusy = () => submittingRef.current || inventoryUploadsRef.current.size > 0 || receiptUploadingRef.current;

  const resetForm = () => {
    setSelectedItems(new Set());
    setExpandedItems(new Set());
    setInventoryData({});
    setBalanceEfforts([]);
    balanceValidRef.current = true;
    setBalanceValid(true);
    inventoryUploadsRef.current.clear();
    setInventoryUploads(new Set());
    receiptUploadingRef.current = false;
    setReceiptUploading(false);
  };

  // Load units for quantity display
  const { data: units = [] } = trpc.units.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open && items.length > 0 }
  );

  // Reset form when dialog closes
  useEffect(() => {
    if (prevOpenRef.current && !open) {
      resetForm();
    }
    prevOpenRef.current = open;
  }, [open]);

  const handleSubmit = async () => {
    if (!open || items.length === 0 || isBusy() || !balanceValidRef.current) return;
    // Validate: Check if all selected items have a valid category
    const invalidItems = Array.from(selectedItems).filter(itemId => {
      const data = inventoryData[itemId];
      return !data || !data.categoryId || data.categoryId === 0;
    });

    if (invalidItems.length > 0) {
      return; // Don't submit if there are invalid items
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const itemsToInventory = Array.from(selectedItems).map(itemId => ({
        itemId,
        name: inventoryData[itemId].name,
        categoryId: inventoryData[itemId].categoryId,
        // Auch bewusst geleerte Details ausdrücklich weiterreichen.
        details: inventoryData[itemId].details,
        photoUrls: inventoryData[itemId].photoUrls.length > 0 ? inventoryData[itemId].photoUrls : undefined,
        ownershipType: inventoryData[itemId].ownershipType,
        ownerIds: inventoryData[itemId].ownershipType === "personal" ? inventoryData[itemId].ownerIds : undefined,
        quantity: inventoryData[itemId].quantity,
        unitId: inventoryData[itemId].unitId,
      }));

      await onComplete({
        itemIds: items.map(item => item.id),
        itemsToInventory: itemsToInventory.length > 0 ? itemsToInventory : undefined,
        balanceEfforts: balanceEfforts.length > 0 ? balanceEfforts : undefined,
      });

      // Erst nach dem atomaren Backendabschluss schließen. Bei Fehlern bleiben
      // alle Eingaben und bereits hochgeladenen Fotos für einen Retry erhalten.
      resetForm();
      onOpenChange(false);
    } catch (error) {
      console.error("Error completing shopping items:", error);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isBusy()) return;
    if (!nextOpen) resetForm();
    onOpenChange(nextOpen);
  };
  const handleCancel = () => handleDialogOpenChange(false);

  const toggleExpanded = (itemId: number) => {
    if (submittingRef.current || inventoryUploadsRef.current.has(itemId)) return;
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(itemId)) {
      newExpanded.delete(itemId);
    } else {
      newExpanded.add(itemId);
    }
    setExpandedItems(newExpanded);
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-w-[calc(100%-2rem)] sm:max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden"
        onEscapeKeyDown={event => { if (isBusy()) event.preventDefault(); }}
        onInteractOutside={event => { if (isBusy()) event.preventDefault(); }}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-3 right-3 h-8 w-8"
          onClick={handleCancel}
          disabled={isSubmitting || isUploading}
          aria-label={t("common:actions.close")}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
        <DialogHeader className="shrink-0">
          <DialogTitle>{t("shopping:completeDialog.title", "Einkauf abschließen")}</DialogTitle>
          <DialogDescription>
            {t("shopping:completeDialog.description", "{{count}} Item(s) als eingekauft markieren", { count: items.length })}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto pr-1">
          <fieldset disabled={isSubmitting} className="min-w-0 border-0 p-0 m-0 space-y-6">
          {open && household?.householdId && member?.memberId && (
            <BalanceEffortFields
              key={`balance-shopping-${items.map((item) => item.id).join("-")}-${open ? "open" : "closed"}`}
              householdId={household.householdId}
              memberId={member.memberId}
              defaultDescription={items.length === 1 ? items[0]?.name ?? t("shopping:completeDialog.title") : t("balance:shoppingPurposeCount", { count: items.length })}
              onChange={setBalanceEfforts}
              onValidityChange={handleBalanceValidityChange}
              onUploadingChange={handleReceiptUploadingChange}
              enableReceiptPhotos
              disabled={isSubmitting}
            />
          )}

          {/* Inventory Transfer Section */}
          {items.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Package className="h-5 w-5 text-primary" />
                  <Label className="text-base font-semibold">{t("shopping:completeDialog.addToInventory", "Ins Inventar aufnehmen")}</Label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSubmitting || isUploading}
                    onClick={() => {
                      if (isBusy()) return;
                      if (selectedItems.size === items.length) {
                        // Deselect all
                        setSelectedItems(new Set());
                        setExpandedItems(new Set());
                        setInventoryData({});
                      } else {
                        // Select all
                        const allIds = new Set(items.map((item: any) => item.id));
                        setSelectedItems(allIds);
                        setInventoryData(prev => selectShoppingInventoryDrafts(items, prev, inventoryCategories[0]?.id ?? 0));
                      }
                    }}
                  >
                    {selectedItems.size === items.length ? t("common:actions.deselectAll", "Alle abwählen") : t("common:actions.selectAll", "Alle auswählen")}
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    disabled={isSubmitting || isUploading}
                    onClick={() => {
                      if (isBusy()) return;
                      const allIds = new Set(items.map((item: any) => item.id));
                      setSelectedItems(allIds);
                      setInventoryData(prev => selectShoppingInventoryDrafts(items, prev, inventoryCategories[0]?.id ?? 0));
                    }}
                  >
                    {t("shopping:completeDialog.allToInventory", "Alle ins Inventar")}
                  </Button>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                {t("shopping:completeDialog.hint", "Diese Items werden als eingekauft markiert. Wählen Sie aus, welche ins Inventar aufgenommen werden sollen:")}
              </p>
              <div className="space-y-3">
                {items.map((item: any) => (
                  <div key={item.id} className="border rounded-lg p-3 space-y-3">
                    <div className="flex items-start gap-3">
                      <Checkbox
                        id={`item-${item.id}`}
                        checked={selectedItems.has(item.id)}
                        disabled={isSubmitting || isUploading}
                        onCheckedChange={(checked) => {
                          if (isBusy()) return;
                          const newSelected = new Set(selectedItems);
                          if (checked) {
                            newSelected.add(item.id);
                            // Jeder Gegenstand erhält seinen eigenen vorausgefüllten Entwurf.
                            setInventoryData(prev => ({
                              ...prev,
                              [item.id]: prev[item.id] ?? createShoppingInventoryDraft(item, inventoryCategories[0]?.id ?? 0),
                            }));
                          } else {
                            newSelected.delete(item.id);
                            const newExpanded = new Set(expandedItems);
                            newExpanded.delete(item.id);
                            setExpandedItems(newExpanded);
                            setInventoryData(prev => {
                              const newData = { ...prev };
                              delete newData[item.id];
                              return newData;
                            });
                          }
                          setSelectedItems(newSelected);
                        }}
                      />
                      <div className="flex-1 min-w-0">
                        <Label htmlFor={`item-${item.id}`} className="font-medium cursor-pointer">
                          {item.name}
                        </Label>
                        {(selectedItems.has(item.id) ? inventoryData[item.id]?.details : item.details) && (
                          <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap break-words">
                            {selectedItems.has(item.id) ? inventoryData[item.id]?.details : item.details}
                          </p>
                        )}
                        {selectedItems.has(item.id) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="mt-2 h-auto py-1 px-2 text-xs"
                            disabled={isSubmitting || inventoryUploads.has(item.id)}
                            onClick={() => toggleExpanded(item.id)}
                          >
                            {expandedItems.has(item.id) ? (
                              <>
                                <ChevronDown className="h-3 w-3 mr-1" />
                                {t("common:actions.showLess", "Weniger anzeigen")}
                              </>
                            ) : (
                              <>
                                <ChevronRight className="h-3 w-3 mr-1" />
                                {t("common:actions.editDetails", "Details bearbeiten")}
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                        {!inventoryData[item.id]?.categoryId && selectedItems.has(item.id) && (
                        <span className="text-xs text-red-600 font-medium">{t("shopping:completeDialog.categoryMissing", "Kategorie fehlt!")}</span>
                      )}
                    </div>

                    {selectedItems.has(item.id) && inventoryData[item.id]?.copiedDetailsPending && (
                      <div
                        role="status"
                        className="flex items-start gap-2 rounded-md border border-orange-300 bg-orange-50 p-3 text-orange-900 dark:border-orange-700 dark:bg-orange-950/40 dark:text-orange-200"
                      >
                        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <p className="flex-1 min-w-0 text-sm break-words">
                          {t("shopping:completeDialog.copiedDetailsNotice", "Die Einkaufsdetails wurden für das Inventar übernommen. Bitte prüfen oder bei Bedarf entfernen.")}
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-10 w-10 shrink-0 text-orange-900 hover:bg-orange-100 hover:text-orange-950 dark:text-orange-200 dark:hover:bg-orange-900/50 dark:hover:text-orange-100"
                          aria-label={t("shopping:completeDialog.clearCopiedDetails", "Übernommene Details für das Inventar entfernen")}
                          title={t("shopping:completeDialog.clearCopiedDetails", "Übernommene Details für das Inventar entfernen")}
                          onClick={(event) => {
                            event.stopPropagation();
                            setInventoryData(prev => updateShoppingInventoryDetails(prev, item.id, ""));
                          }}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    )}

                    {/* Expanded form for inventory details */}
                    {selectedItems.has(item.id) && expandedItems.has(item.id) && (
                      <div className="min-w-0 pl-3 sm:pl-8 space-y-4 border-l-2 border-primary/20">
                        {/* Name */}
                        <div>
                          <Label htmlFor={`name-${item.id}`}>{t("shopping:completeDialog.inventoryName", "Name im Inventar")}</Label>
                          <Input
                            id={`name-${item.id}`}
                            value={inventoryData[item.id]?.name || ""}
                            onChange={(e) => {
                              setInventoryData(prev => ({
                                ...prev,
                                [item.id]: {
                                  ...prev[item.id],
                                  name: e.target.value,
                                }
                              }));
                            }}
                            placeholder={t("shopping:completeDialog.inventoryNamePlaceholder", "Name des Items")}
                          />
                        </div>

                        {/* Category */}
                        <div>
                          <Label htmlFor={`category-${item.id}`}>
                            {t("shopping:completeDialog.categoryLabel", "Kategorie")} *
                            {!inventoryData[item.id]?.categoryId && (
                              <span className="text-red-600 ml-1">({t("common:labels.required", "Pflichtfeld")})</span>
                            )}
                          </Label>
                          <div className="flex gap-2">
                            <Select
                              disabled={isSubmitting}
                              value={inventoryData[item.id]?.categoryId?.toString() || ""}
                              onValueChange={(value) => {
                                if (submittingRef.current) return;
                                setInventoryData(prev => ({
                                  ...prev,
                                  [item.id]: {
                                    ...prev[item.id],
                                    categoryId: parseInt(value),
                                  }
                                }));
                              }}
                            >
                              <SelectTrigger className={!inventoryData[item.id]?.categoryId ? "border-red-500" : ""}>
                                <SelectValue placeholder={t("shopping:completeDialog.selectCategory", "Kategorie wählen")} />
                              </SelectTrigger>
                              <SelectContent>
                                {inventoryCategories.map((cat: any) => (
                                  <SelectItem key={cat.id} value={cat.id.toString()} disabled={isSubmitting}>
                                    {cat.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {household && member && (
                              <QuickCategoryCreate
                                householdId={household.householdId}
                                memberId={member.memberId}
                                onCategoryCreated={(categoryId) => {
                                  if (submittingRef.current) return;
                                  setInventoryData(prev => ({
                                    ...prev,
                                    [item.id]: {
                                      ...prev[item.id],
                                      categoryId,
                                    }
                                  }));
                                }}
                                type="inventory"
                              />
                            )}
                          </div>
                        </div>

                        {/* Menge */}
                        <div className="min-w-0 [&>div]:flex-wrap">
                          <Label>{t("shopping:fields.quantity", "Menge")} <span className="text-muted-foreground text-xs">({t("common:labels.optional", "optional")})</span></Label>
                          <QuantityInput
                            value={inventoryData[item.id]?.quantity ?? null}
                            disabled={isSubmitting}
                            onChange={(val) => {
                              if (submittingRef.current) return;
                              setInventoryData(prev => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], quantity: val }
                              }));
                            }}
                            unitId={inventoryData[item.id]?.unitId ?? null}
                            onUnitChange={(uid) => {
                              if (submittingRef.current) return;
                              setInventoryData(prev => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], unitId: uid }
                              }));
                            }}
                            units={units as UnitOption[]}
                          />
                        </div>

                        {/* Details */}
                        <div>
                          <Label htmlFor={`details-${item.id}`}>{t("common:labels.details", "Details")}</Label>
                          <Textarea
                            id={`details-${item.id}`}
                            placeholder={t("shopping:completeDialog.detailsPlaceholder", "z.B. Farbe, Größe, Zustand...")}
                            value={inventoryData[item.id]?.details || ""}
                            onChange={(e) => {
                              setInventoryData(prev => updateShoppingInventoryDetails(prev, item.id, e.target.value));
                            }}
                            rows={2}
                            className="min-h-20 max-h-40 resize-y overflow-y-auto"
                          />
                        </div>

                        {/* Ownership */}
                        <div>
                          <Label>{t("shopping:completeDialog.ownership", "Eigentum")}</Label>
                          <RadioGroup
                            disabled={isSubmitting}
                            value={inventoryData[item.id]?.ownershipType || "household"}
                            onValueChange={(value: "personal" | "household") => {
                              setInventoryData(prev => ({
                                ...prev,
                                [item.id]: {
                                  ...prev[item.id],
                                  ownershipType: value,
                                  ownerIds: value === "household" ? [] : prev[item.id]?.ownerIds || [],
                                }
                              }));
                            }}
                          >
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="household" id={`household-${item.id}`} />
                              <Label htmlFor={`household-${item.id}`} className="font-normal cursor-pointer">
                                {t("shopping:completeDialog.householdOwnership", "Haushalt (gemeinsam)")}
                              </Label>
                            </div>
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="personal" id={`personal-${item.id}`} />
                              <Label htmlFor={`personal-${item.id}`} className="font-normal cursor-pointer">
                                {t("shopping:completeDialog.personalOwnership", "Persönlich")}
                              </Label>
                            </div>
                          </RadioGroup>

                          {inventoryData[item.id]?.ownershipType === "personal" && (
                            <div className="mt-3 pl-6 space-y-2">
                              <Label className="text-sm">{t("shopping:completeDialog.selectOwner", "Besitzer auswählen")}:</Label>
                              {householdMembers.map((member: any) => (
                                <div key={member.memberId} className="flex items-center space-x-2">
                                  <Checkbox
                                    id={`owner-${item.id}-${member.memberId}`}
                                    checked={inventoryData[item.id]?.ownerIds?.includes(member.memberId) || false}
                                    disabled={isSubmitting}
                                    onCheckedChange={(checked) => {
                                      setInventoryData(prev => {
                                        const currentOwners = prev[item.id]?.ownerIds || [];
                                        const newOwners = checked
                                          ? [...currentOwners, member.memberId]
                                          : currentOwners.filter(id => id !== member.memberId);
                                        return {
                                          ...prev,
                                          [item.id]: {
                                            ...prev[item.id],
                                            ownerIds: newOwners,
                                          }
                                        };
                                      });
                                    }}
                                  />
                                  <Label
                                    htmlFor={`owner-${item.id}-${member.memberId}`}
                                    className="text-sm font-normal cursor-pointer"
                                  >
                                    {member.memberName}
                                  </Label>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Photos */}
                        <div>
                          <Label>{t("common:labels.photos", "Fotos")}</Label>
                          <PhotoUpload
                            key={`inventory-${item.id}-${open ? "open" : "closed"}`}
                            disabled={isSubmitting}
                            photos={inventoryData[item.id]?.photoUrls || []}
                            onPhotosChange={(newPhotos) => {
                              setInventoryData(prev => ({
                                ...prev,
                                [item.id]: {
                                  ...prev[item.id],
                                  photoUrls: newPhotos,
                                }
                              }));
                            }}
                            onUploadingChange={uploading => handleInventoryUploadingChange(item.id, uploading)}
                            maxPhotos={5}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Summary */}
              {selectedItems.size > 0 && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 space-y-2">
                  <p className="text-sm font-semibold text-green-800">
                    {t("shopping:completeDialog.inventorySummary", "{{count}} Item(s) werden ins Inventar aufgenommen", { count: selectedItems.size })}
                  </p>
                  <div className="text-xs text-green-700 space-y-1">
                    {Array.from(selectedItems).map(itemId => {
                      const item = items.find((i: any) => i.id === itemId);
                      const data = inventoryData[itemId];
                      const category = inventoryCategories.find((c: any) => c.id === data?.categoryId);
                      return (
                        <div key={itemId} className="flex flex-col items-start gap-1 break-words sm:flex-row sm:items-center sm:justify-between">
                          <span className="min-w-0">• {data?.name || item?.name}</span>
                          <span className="text-muted-foreground">
                            {category?.name || t("shopping:completeDialog.noCategory", "Keine Kategorie")} • {data?.ownershipType === "household" ? t("shopping:completeDialog.householdShort", "Haushalt") : t("shopping:completeDialog.personalShort", "Persönlich")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          </fieldset>
        </div>

        <DialogFooter className="shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={handleCancel}
            disabled={isSubmitting || isUploading}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting || isUploading || !balanceValid || items.length === 0 || (selectedItems.size > 0 && Array.from(selectedItems).some(itemId => !inventoryData[itemId]?.categoryId))}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t("shopping:completeDialog.completing", "Wird abgeschlossen...")}
              </>
            ) : (
              t("shopping:completeDialog.complete", "Abschließen")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
