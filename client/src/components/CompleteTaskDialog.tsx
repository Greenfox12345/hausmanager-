import { useState, useEffect, useRef, memo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { PhotoUpload } from "./PhotoUpload";
import { BalanceEffortFields, type BalanceEffortDraft } from "./BalanceEffortFields";
import { QuickCategoryCreate } from "./QuickCategoryCreate";
import { Loader2, CheckCircle2, ChevronDown, ChevronRight, ShoppingBag, Star } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { trpc } from "@/lib/trpc";
import { useCompatAuth } from "@/hooks/useCompatAuth";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { TaskVariableInputDialog } from "@/components/TaskVariableInputDialog";
import { getMissingTaskVariableInputNames } from "../../../shared/taskVariableInputs";

// Helper function to normalize photoUrls to object format
const normalizePhotoUrls = (photoUrls: any): Array<{ url: string; filename: string }> => {
  if (!photoUrls || !Array.isArray(photoUrls)) return [];
  
  return photoUrls.map((item: any) => {
    // If already in object format
    if (typeof item === 'object' && item.url && item.filename) {
      return item;
    }
    // If in old string format, convert to object format
    if (typeof item === 'string') {
      const filename = item.split('/').pop() || 'unknown.jpg';
      return { url: item, filename };
    }
    // Fallback
    return { url: String(item), filename: 'unknown.jpg' };
  });
};

interface Task {
  id: number;
  name: string;
  description?: string;
  isRecurring?: boolean;
  dueDate?: Date | string | null;
  isSpecialOccurrence?: boolean;
  specialName?: string;
  projectIds?: number[] | null;
  variableInputNames?: string[] | null;
}

interface CompleteTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: Task | null;
  taskId?: number;
  linkedShoppingItems?: any[];
  onComplete: (data: { 
    balanceEfforts?: BalanceEffortDraft[];
    comment?: string; 
    photoUrls: {url: string, filename: string}[]; 
    fileUrls?: {url: string, filename: string}[];
    shoppingItemsToInventory?: {
      itemId: number;
      categoryId: number;
      details?: string;
      photoUrls?: {url: string, filename: string}[];
      ownershipType: "personal" | "household";
      ownerIds?: number[];
    }[];
  }) => Promise<void | boolean>;
}

export type TaskCompletionData = Parameters<CompleteTaskDialogProps["onComplete"]>[0];

const CompleteTaskDialogComponent = function CompleteTaskDialog({
  open,
  onOpenChange,
  task,
  taskId,
  linkedShoppingItems = [],
  onComplete,
}: CompleteTaskDialogProps) {
  const { t } = useTranslation(["tasks", "common", "balance"]);
  const [comment, setComment] = useState("");
  const [photos, setPhotos] = useState<{url: string, filename: string}[]>([]);
  const [files, setFiles] = useState<{url: string, filename: string}[]>([]);
  const [balanceEfforts, setBalanceEfforts] = useState<BalanceEffortDraft[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const submitInFlightRef = useRef(false);
  const [showVariableInputDialog, setShowVariableInputDialog] = useState(false);
  const prevOpenRef = useRef(open);
  
  const { household, member } = useCompatAuth();
  const utils = trpc.useUtils();
  const [balanceValid, setBalanceValid] = useState(true);
  const configuredVariableNames = Array.isArray(task?.variableInputNames) ? task.variableInputNames : [];
  const { data: documentedVariableInputs = [] } = trpc.tasks.listVariableInputs.useQuery(
    { householdId: household?.householdId ?? 0, taskId: task?.id ?? 0 },
    { enabled: Boolean(open && household?.householdId && task?.id && configuredVariableNames.length > 0) },
  );
  const missingVariableNames = getMissingTaskVariableInputNames(configuredVariableNames, documentedVariableInputs);
  const latestDocumentedVariableInputs = configuredVariableNames.flatMap((variableName) => {
    const input = [...documentedVariableInputs].reverse().find((entry) => entry.variableName === variableName);
    return input ? [{ variableName, input }] : [];
  });
  const { data: completionProjectVariables = {} } = trpc.planProjects.getVariablesForProjects.useQuery(
    { projectIds: task?.projectIds ?? [] },
    { enabled: Boolean(open && task?.projectIds?.length) },
  );
  
  // Load shopping categories (use as inventory categories)
  const { data: inventoryCategories = [] } = trpc.shopping.listCategories.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open && linkedShoppingItems.length > 0 }
  );
  
  // Load household members
  const { data: householdMembers = [] } = trpc.household.getHouseholdMembers.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open && linkedShoppingItems.length > 0 }
  );
  
  // Shopping items to inventory state
  const [selectedItems, setSelectedItems] = useState<Set<number>>(new Set());
  const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());
  const [inventoryData, setInventoryData] = useState<Record<number, {
    categoryId: number;
    details: string;
    photoUrls: {url: string, filename: string}[];
    ownershipType: "personal" | "household";
    ownerIds: number[];
  }>>({});

  // Debug: Log photos state changes
  useEffect(() => {
    console.log('[CompleteTaskDialog] photos state changed:', photos);
  }, [photos]);

  // Callback for PhotoUpload with logging
  const handlePhotosChange = (newPhotos: {url: string, filename: string}[]) => {
    console.log('[CompleteTaskDialog] onPhotosChange called with:', newPhotos);
    setPhotos(newPhotos);
    console.log('[CompleteTaskDialog] setPhotos called');
  };

  // Reset form only when dialog closes (open changes from true to false)
  useEffect(() => {
    console.log('[CompleteTaskDialog] open changed:', { prev: prevOpenRef.current, current: open });
    if (prevOpenRef.current && !open) {
      // Dialog was just closed
      console.log('[CompleteTaskDialog] Resetting form');
      setComment("");
      setPhotos([]);
      setFiles([]);
      setSelectedItems(new Set());
      setExpandedItems(new Set());
      setInventoryData({});
      setBalanceEfforts([]);
      setBalanceValid(true);
    }
    prevOpenRef.current = open;
  }, [open]);

  const handleSubmit = async () => {
    if (!task || isSubmitting || submitInFlightRef.current || isUploading || !balanceValid) return;

    if (missingVariableNames.length > 0) {
      return;
    }

    // Validate: Check if all selected items have a valid category
    const invalidItems = Array.from(selectedItems).filter(itemId => {
      const data = inventoryData[itemId];
      return !data || !data.categoryId || data.categoryId === 0;
    });

    if (invalidItems.length > 0) {
      // Validation failed - this should not happen as button is disabled
      return;
    }

    submitInFlightRef.current = true;
    setIsSubmitting(true);
    try {
      // Build shopping items to inventory array
      const shoppingItemsToInventory = Array.from(selectedItems).map(itemId => ({
        itemId,
        ...inventoryData[itemId],
      }));

      const completed = await onComplete({
        balanceEfforts,
        comment: comment.trim() || undefined,
        photoUrls: photos,
        fileUrls: files,
        shoppingItemsToInventory: shoppingItemsToInventory.length > 0 ? shoppingItemsToInventory : undefined,
      });

      if (completed === false) return;
      await Promise.all([utils.balance.invalidate(), utils.activities.invalidate()]);
      // Reset form
      setComment("");
      setPhotos([]);
      setFiles([]);
      setBalanceEfforts([]);
      setSelectedItems(new Set());
      setExpandedItems(new Set());
      setInventoryData({});
      onOpenChange(false);
    } catch (error) {
      console.error("Fehler beim Aufgabenabschluss:", error);
      toast.error(error instanceof Error ? error.message : t("tasks:messages.completeError"));
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    setComment("");
    setPhotos([]);
    setFiles([]);
    onOpenChange(false);
  };

  if (!task) return null;

  // Prevent closing dialog while uploading
  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && (isUploading || isSubmitting)) {
      console.log('[CompleteTaskDialog] Prevented closing during upload');
      return;
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent key={`complete-content-${task?.id}`} className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-600" />
            {task.isRecurring ? t("tasks:dialog.completeOccurrence") : t("tasks:completeTask")}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2">
            <span>
              {task.isRecurring
                ? t("tasks:completeDialog.descriptionRecurring", { name: task.name })
                : t("tasks:completeDialog.description", { name: task.name })}
              {task.dueDate && (
                <> am <strong>{new Date(task.dueDate).toLocaleDateString("de-DE", { day: "2-digit", month: "long", year: "numeric" })}</strong></>
              )}
            </span>
            {task.isSpecialOccurrence && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800 text-xs font-medium border border-yellow-300">
                <Star className="h-3 w-3 fill-yellow-600 text-yellow-600" />
                {task.specialName ? task.specialName : t("tasks:detail.specialAppointment", "Sondertermin")}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Task Summary */}
          <div className="bg-muted/50 rounded-lg p-4 space-y-2">
            <div>
              <Label className="text-xs text-muted-foreground">{t("tasks:completeDialog.task")}</Label>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{task.name}</p>
                {task.dueDate && (
                  <span className="text-sm text-muted-foreground">
                    am {new Date(task.dueDate).toLocaleDateString("de-DE", { day: "2-digit", month: "long", year: "numeric" })}
                  </span>
                )}
                {task.isSpecialOccurrence && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800 text-xs font-medium border border-yellow-300">
                    <Star className="h-3 w-3 fill-yellow-600 text-yellow-600" />
                    {task.specialName || t("tasks:detail.specialAppointment", "Sondertermin")}
                  </span>
                )}
              </div>
            </div>
            {task.description && (
              <div>
                <Label className="text-xs text-muted-foreground">{t("tasks:fields.description")}</Label>
                <p className="text-sm text-muted-foreground">{task?.description}</p>
              </div>
            )}
          </div>

          {missingVariableNames.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
              <p className="text-sm font-semibold">{t("tasks:variableInput.completionRequired", "Vor dem Abschluss fehlen noch dokumentierte Variablen.")}</p>
              <p className="mt-1 text-sm">{missingVariableNames.join(", ")}</p>
              <Button type="button" size="sm" className="mt-3" onClick={() => setShowVariableInputDialog(true)}>
                {t("tasks:variableInput.documentMissing", "Fehlende Eingaben dokumentieren")}
              </Button>
            </div>
          )}
          {configuredVariableNames.length > 0 && missingVariableNames.length === 0 && (
            <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-100">
              <p className="font-medium">{t("tasks:variableInput.completionConfirms", "Mit dem Abschluss bestätigen Sie die dokumentierten Werte verbindlich für diesen Projektdurchlauf.")}</p>
              <div className="mt-2 space-y-1.5 text-xs">
                {latestDocumentedVariableInputs.map(({ variableName, input }) => (
                  <div key={variableName} className="rounded border border-emerald-200/80 bg-background/50 px-2 py-1.5 dark:border-emerald-900">
                    <span className="font-mono font-medium">VAR{variableName}</span>
                    <span className="ml-1">= {input.value}{input.unit ? ` ${input.unit}` : ""}</span>
                    {input.definition && <p className="mt-1 text-muted-foreground">{t("tasks:variableInput.definition", "Definition oder Herleitung")}: {input.definition}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Comment */}
          <div className="space-y-2">
            <Label htmlFor="comment">{t("tasks:completeDialog.comment")}</Label>
            <Textarea
              id="comment"
              placeholder={t("tasks:completeDialog.commentPlaceholder")}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
            />
          </div>

          {household?.householdId && member?.memberId && (
            <BalanceEffortFields
              key={`balance-effort-${task.id}-${open ? "open" : "closed"}`}
              householdId={household.householdId}
              memberId={member.memberId}
              defaultDescription={task.name}
              onChange={setBalanceEfforts}
              onValidityChange={setBalanceValid}
              initialExpenseRow
              disabled={isSubmitting}
            />
          )}

          {/* Photo upload */}
          <div className="space-y-2">
            <Label>{t("tasks:completeDialog.photos")}</Label>
            <PhotoUpload 
              photos={photos} 
              onPhotosChange={handlePhotosChange} 
              onUploadingChange={setIsUploading}
              maxPhotos={5} 
            />
          </div>

          {/* PDF upload */}
          <div className="space-y-2">
            <Label>{t("tasks:completeDialog.pdfs")}</Label>
            <PhotoUpload 
              photos={files} 
              onPhotosChange={setFiles} 
              onUploadingChange={setIsUploading}
              maxPhotos={5}
              acceptedFileTypes=".pdf"
              fileTypeLabel="PDF"
            />
          </div>

          {/* Linked Shopping Items */}
          {linkedShoppingItems.length > 0 && (
            <div className="space-y-4 border-t pt-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-muted-foreground" />
                  <Label className="text-base font-semibold">{t("tasks:completeDialog.linkedShopping", { count: linkedShoppingItems.length })}</Label>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (selectedItems.size === linkedShoppingItems.length) {
                        // Deselect all
                        setSelectedItems(new Set());
                        setExpandedItems(new Set());
                        setInventoryData({});
                      } else {
                        const allIds = new Set(linkedShoppingItems.map((item: any) => item.id));
                        setSelectedItems(allIds);
                        // Initialize inventory data for all with photos from shopping items
                        const newInventoryData: typeof inventoryData = {};
                        linkedShoppingItems.forEach((item: any) => {
                          newInventoryData[item.id] = {
                            categoryId: item.categoryId || (inventoryCategories[0]?.id ?? 0),
                            details: item.details || "",
                            photoUrls: normalizePhotoUrls(item.photoUrls),
                            ownershipType: "household",
                            ownerIds: [],
                          };
                        });
                        setInventoryData(newInventoryData);
                      }
                    }}
                  >
                    {selectedItems.size === linkedShoppingItems.length ? t("tasks:batch.deselectAll") : t("tasks:batch.selectAll")}
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={() => {
                      // Select all and expand all
                      const allIds = new Set(linkedShoppingItems.map((item: any) => item.id));
                      setSelectedItems(allIds);
                      setExpandedItems(allIds);
                      // Initialize inventory data for all with photos from shopping items
                      const newInventoryData: typeof inventoryData = {};
                      linkedShoppingItems.forEach((item: any) => {
                        newInventoryData[item.id] = {
                          categoryId: item.categoryId || (inventoryCategories[0]?.id ?? 0),
                          details: item.details || "",
                          photoUrls: normalizePhotoUrls(item.photoUrls),
                          ownershipType: "household",
                          ownerIds: [],
                        };
                      });
                      setInventoryData(newInventoryData);
                    }}
                  >
                    {t("tasks:completeDialog.allToInventory")}
                  </Button>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                {t("tasks:completeDialog.shoppingHint")}
              </p>
              <div className="space-y-3">
                {linkedShoppingItems.map((item: any) => {
                  const isInvalid = selectedItems.has(item.id) && (!inventoryData[item.id] || !inventoryData[item.id].categoryId || inventoryData[item.id].categoryId === 0);
                  return (
                  <div key={item.id} className={`border rounded-lg overflow-hidden ${isInvalid ? 'border-red-500 border-2' : ''}`}>
                    <div className="flex items-start gap-3 p-3 bg-muted/30">
                      <Checkbox
                        id={`item-${item.id}`}
                        checked={selectedItems.has(item.id)}
                        onCheckedChange={(checked) => {
                          const newSelected = new Set(selectedItems);
                          if (checked) {
                            newSelected.add(item.id);
                            // Initialize inventory data with defaults and copy photos from shopping item
                            setInventoryData(prev => ({
                              ...prev,
                              [item.id]: {
                                categoryId: item.categoryId || (inventoryCategories[0]?.id ?? 0),
                                details: item.details || "",
                                photoUrls: normalizePhotoUrls(item.photoUrls),
                                ownershipType: "household",
                                ownerIds: [],
                              }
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
                      <div className="flex-1">
                        <Label htmlFor={`item-${item.id}`} className="font-medium cursor-pointer">
                          {item.name}
                        </Label>
                        {item.details && (
                          <p className="text-sm text-muted-foreground mt-1">{item.details}</p>
                        )}
                      </div>
                      {selectedItems.has(item.id) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const newExpanded = new Set(expandedItems);
                            if (expandedItems.has(item.id)) {
                              newExpanded.delete(item.id);
                            } else {
                              newExpanded.add(item.id);
                            }
                            setExpandedItems(newExpanded);
                          }}
                        >
                          {expandedItems.has(item.id) ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                    </div>
                    
                    {/* Expandable Inventory Form */}
                    {selectedItems.has(item.id) && expandedItems.has(item.id) && (
                      <div className="p-4 space-y-4 bg-background border-t">
                        <p className="text-sm font-medium text-muted-foreground">{t("tasks:completeDialog.inventoryDetails")}</p>
                        
                        {/* Category */}
                        <div className="space-y-2">
                          <Label>{t("tasks:completeDialog.categoryRequired")}</Label>
                          <div className="flex items-center gap-2">
                            <Select
                              value={inventoryData[item.id]?.categoryId?.toString() || ""}
                              onValueChange={(value) => {
                                setInventoryData(prev => ({
                                  ...prev,
                                  [item.id]: {
                                    ...prev[item.id],
                                    categoryId: parseInt(value),
                                  }
                                }));
                              }}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={t("tasks:completeDialog.selectCategory")} />
                              </SelectTrigger>
                              <SelectContent>
                                {inventoryCategories.map((cat: any) => (
                                  <SelectItem key={cat.id} value={cat.id.toString()}>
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
                        
                        {/* Details */}
                        <div className="space-y-2">
                          <Label>{t("tasks:completeDialog.additionalDetails")}</Label>
                          <Textarea
                            placeholder={t("tasks:completeDialog.detailsPlaceholder")}
                            value={inventoryData[item.id]?.details || ""}
                            onChange={(e) => {
                              setInventoryData(prev => ({
                                ...prev,
                                [item.id]: {
                                  ...prev[item.id],
                                  details: e.target.value,
                                }
                              }));
                            }}
                            rows={2}
                          />
                        </div>
                        
                        {/* Ownership Type */}
                        <div className="space-y-2">
                          <Label>{t("tasks:completeDialog.ownership")}</Label>
                          <RadioGroup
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
                                {t("tasks:completeDialog.household")}
                              </Label>
                            </div>
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="personal" id={`personal-${item.id}`} />
                              <Label htmlFor={`personal-${item.id}`} className="font-normal cursor-pointer">
                                {t("tasks:completeDialog.personal")}
                              </Label>
                            </div>
                          </RadioGroup>
                        </div>
                        
                        {/* Owner Selection (only for personal) */}
                        {inventoryData[item.id]?.ownershipType === "personal" && (
                          <div className="space-y-2">
                            <Label>{t("tasks:completeDialog.owner")}</Label>
                            <div className="space-y-2">
                              {householdMembers.map((member: any) => (
                                <div key={member.memberId} className="flex items-center space-x-2">
                                  <Checkbox
                                    id={`owner-${item.id}-${member.memberId}`}
                                    checked={inventoryData[item.id]?.ownerIds?.includes(member.memberId) || false}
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
                                  <Label htmlFor={`owner-${item.id}-${member.memberId}`} className="font-normal cursor-pointer">
                                    {member.memberName}
                                  </Label>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {/* Photo Upload */}
                        <div className="space-y-2">
                          <Label>{t("tasks:completeDialog.photos")}</Label>
                          <PhotoUpload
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
                            onUploadingChange={setIsUploading}
                            maxPhotos={5}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
              
              {/* Summary */}
              {selectedItems.size > 0 && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 space-y-2">
                  <p className="text-sm font-semibold text-green-800">
                    {t("tasks:completeDialog.inventorySummary", { count: selectedItems.size })}
                  </p>
                  <div className="text-xs text-green-700 space-y-1">
                    {Array.from(selectedItems).map(itemId => {
                      const item = linkedShoppingItems.find((i: any) => i.id === itemId);
                      const data = inventoryData[itemId];
                      const category = inventoryCategories.find((c: any) => c.id === data?.categoryId);
                      return (
                        <div key={itemId} className="flex items-center justify-between">
                          <span>• {item?.name}</span>
                          <span className="text-muted-foreground">
                            {category?.name || t("tasks:completeDialog.noCategory")} • {data?.ownershipType === "household" ? t("tasks:completeDialog.household") : t("tasks:completeDialog.personal")}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Validation Warning */}
        {(() => {
          const invalidItems = Array.from(selectedItems).filter(itemId => {
            const data = inventoryData[itemId];
            return !data || !data.categoryId || data.categoryId === 0;
          });
          
          if (invalidItems.length > 0) {
            return (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 space-y-2">
                <p className="text-sm font-semibold text-red-800">
                  {t("tasks:completeDialog.missingCategoriesTitle")}
                </p>
                <p className="text-xs text-red-700">
                  {t("tasks:completeDialog.missingCategoriesHint", { count: invalidItems.length })}
                </p>
              </div>
            );
          }
          return null;
        })()}

        <DialogFooter>
          <Button variant="outline" onClick={handleCancel} disabled={isSubmitting || isUploading}>
            {t("common:actions.cancel")}
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={isSubmitting || isUploading || !balanceValid || missingVariableNames.length > 0 || (() => {
              const invalidItems = Array.from(selectedItems).filter(itemId => {
                const data = inventoryData[itemId];
                return !data || !data.categoryId || data.categoryId === 0;
              });
              return invalidItems.length > 0;
            })()}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t("common:actions.saving")}
              </>
            ) : (
              task.isRecurring ? t("tasks:dialog.completeOccurrence") : t("tasks:completeTask")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>

      <TaskVariableInputDialog
        open={showVariableInputDialog}
        onOpenChange={setShowVariableInputDialog}
        task={task}
        variables={completionProjectVariables[task.projectIds?.[0] ?? -1]}
        onlyVariableNames={missingVariableNames}
      />
    </Dialog>
  );
};

export const CompleteTaskDialog = CompleteTaskDialogComponent;
