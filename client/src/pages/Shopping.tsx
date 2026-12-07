import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useCompatAuth } from "@/hooks/useCompatAuth";
import { trpc } from "@/lib/trpc";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { ArrowLeft, Plus, Trash2, Filter, ShoppingCart, ShoppingBag, Edit2, FolderPlus, ImageIcon, ChevronDown, ChevronUp } from "lucide-react";
import { QuantityInput, formatQuantityWithUnit, type UnitOption } from "@/components/QuantityInput";
import { ManageUnitsDialog } from "@/components/ManageUnitsDialog";
import PageHeader from "@/components/PageHeader";
import { CompleteShoppingItemDialog } from "@/components/CompleteShoppingItemDialog";
import { BottomNav } from "@/components/BottomNav";
import { compressImage } from "@/lib/imageCompression";
import { useTranslation } from "react-i18next";
import { getCurrentLanguage } from "@/lib/i18n";
import { DatePickerInput } from "@/components/DatePickerInput";
import { PlanActiveBanner } from "@/components/PlanActiveBanner";
import { ProjectVarText } from "@/components/ProjectVarText";
import { mergeShoppingDetails } from "@shared/shoppingDetails";
import type { BalanceEffortDraftInput } from "@shared/balanceEffortDrafts";
import { recognizeShoppingQuantity, type ShoppingQuantityRecognition } from "@shared/shoppingQuantityRecognition";
import { ShoppingQuantityConflictDialog, type ShoppingQuantityValue } from "@/components/ShoppingQuantityConflictDialog";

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

export default function Shopping() {
  const { t } = useTranslation(["shopping", "common"]);
  const [, setLocation] = useLocation();
  const { household, member, isAuthenticated } = useCompatAuth();
  // Tutorial wird über DemoBanner gesteuert (kein lokaler State mehr nötig)
  const [newItemName, setNewItemName] = useState("");
  const [newItemDetails, setNewItemDetails] = useState("");
  const [newItemCategoryId, setNewItemCategoryId] = useState<number | null>(null);
  const [newItemPhotoUrls, setNewItemPhotoUrls] = useState<{url: string, filename: string}[]>([]);
  const [newItemNeededBy, setNewItemNeededBy] = useState(""); // ISO-Datum-String für Datumseingabe
  const [newItemQuantity, setNewItemQuantity] = useState<number | null>(null);
  const [newItemUnitId, setNewItemUnitId] = useState<number | null>(null);
  const [newItemProjectId, setNewItemProjectId] = useState<number | null>(null);
  const [newItemTaskId, setNewItemTaskId] = useState<number | null>(null);
  const [isUploadingNewItemPhoto, setIsUploadingNewItemPhoto] = useState(false);
  const [showAddMore, setShowAddMore] = useState(false);
  const [quantityConflict, setQuantityConflict] = useState<{
    original: ShoppingQuantityValue;
    detected: ShoppingQuantityRecognition;
    householdId: number;
    memberId: number;
  } | null>(null);
  // Der Ref sperrt auch zwei Klicks innerhalb desselben React-Renderzyklus.
  const addingItem = useRef(false);
  const [filterCategoryId, setFilterCategoryId] = useState<string>("all");
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);
  
  // Item edit state
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editItemName, setEditItemName] = useState("");
  const [editItemCategoryId, setEditItemCategoryId] = useState<number | null>(null);
  const [editItemDetails, setEditItemDetails] = useState("");
  const [editItemPhotoUrls, setEditItemPhotoUrls] = useState<{url: string, filename: string}[]>([]);
  const [editItemNeededBy, setEditItemNeededBy] = useState(""); // ISO-Datum-String für Datumseingabe
  const [editItemNumQuantity, setEditItemNumQuantity] = useState<number | null>(null);
  const [editItemUnitId, setEditItemUnitId] = useState<number | null>(null);
  const [editItemProjectId, setEditItemProjectId] = useState<number | null>(null);
  const [editItemTaskId, setEditItemTaskId] = useState<number | null>(null);
  const [isUploadingEditItemPhoto, setIsUploadingEditItemPhoto] = useState(false);
  
  // Category management state
  const [showCategoryDialog, setShowCategoryDialog] = useState(false);
  const [categoryDialogMode, setCategoryDialogMode] = useState<"create" | "rename">("create");
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryColor, setCategoryColor] = useState("#6B7280");
  
  // Task creation from items state
  const [selectedItemIds, setSelectedItemIds] = useState<Set<number>>(new Set());
  const [showTaskDialog, setShowTaskDialog] = useState(false);
  const [taskName, setTaskName] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskDueTime, setTaskDueTime] = useState("");
  const [selectedAssignees, setSelectedAssignees] = useState<number[]>([]);
  const [taskEnableRepeat, setTaskEnableRepeat] = useState(false);
  const [taskRepeatInterval, setTaskRepeatInterval] = useState("1");
  const [taskRepeatUnit, setTaskRepeatUnit] = useState<"days" | "weeks" | "months">("days");
  const [taskEnableRotation, setTaskEnableRotation] = useState(false);
  const [taskRequiredPersons, setTaskRequiredPersons] = useState("1");
  const [taskExcludedMembers, setTaskExcludedMembers] = useState<number[]>([]);
  const [taskEnableDependencies, setTaskEnableDependencies] = useState(false);
  const [taskPrerequisites, setTaskPrerequisites] = useState<number[]>([]);
  const [taskFollowups, setTaskFollowups] = useState<number[]>([]);
  const [taskEnableProject, setTaskEnableProject] = useState(false);
  const [taskSelectedProjects, setTaskSelectedProjects] = useState<number[]>([]);
  const [taskCreateNewProject, setTaskCreateNewProject] = useState(false);
  const [taskNewProjectName, setTaskNewProjectName] = useState("");
  const [taskNewProjectDescription, setTaskNewProjectDescription] = useState("");
  
  // Detail view state
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [detailItem, setDetailItem] = useState<any>(null);

  const utils = trpc.useUtils();
  const { data: storedItems = [], isLoading, isError, isFetching, refetch, errorUpdatedAt, dataUpdatedAt } = trpc.shopping.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );
  // TanStack setzt einen initialen Fehler beim Wiederholen zurück auf pending.
  // Den Hinweis bis zur neuen Antwort behalten, statt den gesperrten Knopf zu entfernen.
  const showLoadError = isError || (isFetching && errorUpdatedAt > dataUpdatedAt);

  const items = storedItems.map((item) => ({ ...item, details: mergeShoppingDetails(item.details, item.notes), notes: null }));

  const { data: categories = [] } = trpc.shopping.listCategories.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const { data: members = [] } = trpc.household.getHouseholdMembers.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const { data: allTasks = [] } = trpc.tasks.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );
  
  const { data: projects = [] } = trpc.projects.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );
  const { data: projectVariables = {} } = trpc.planProjects.getVariablesForProjects.useQuery(
    { projectIds: projects.map((project: any) => project.id) },
    { enabled: projects.length > 0 }
  );
  const getItemProjectVariables = (item: any) => projectVariables[item.projectId ?? allTasks.find((task: any) => task.id === item.taskId)?.projectIds?.[0] ?? -1];
  const renderItemProjectText = (item: any, text: string | null | undefined, className?: string) => (
    <ProjectVarText text={text} variables={getItemProjectVariables(item)} className={className} />
  );

  const { data: units = [], isLoading: unitsLoading, isFetching: unitsFetching, isSuccess: unitsLoaded, isError: unitsError, refetch: refetchUnits } = trpc.units.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const seedUnitsMutation = trpc.units.seedDefaults.useMutation({
    onSuccess: (_result, input) => { void utils.units.list.invalidate({ householdId: input.householdId }); },
  });
  const seededHouseholds = useRef(new Set<number>());
  // Erst nach einer erfolgreichen leeren Antwort initialisieren, nie im Rendern.
  useEffect(() => {
    const id = household?.householdId;
    if (id && unitsLoaded && units.length === 0 && !seededHouseholds.current.has(id)) {
      seededHouseholds.current.add(id);
      seedUnitsMutation.mutate({ householdId: id, language: getCurrentLanguage() });
    }
  }, [household?.householdId, unitsLoaded, units.length]);
  useEffect(() => { setQuantityConflict(null); }, [household?.householdId, member?.memberId]);
  const newItemRecognition = useMemo(() => recognizeShoppingQuantity(newItemName, units), [newItemName, units]);
  const checkingUnits = units.length === 0 && (unitsLoading || unitsFetching || seedUnitsMutation.isPending);
  const recognitionUnitsError = unitsError || seedUnitsMutation.isError;
  
  const addDependenciesMutation = trpc.projects.addDependencies.useMutation();
  const createProjectMutation = trpc.projects.create.useMutation();

  const uploadPhotoMutation = trpc.upload.uploadPhoto.useMutation();

  const addMutation = trpc.shopping.add.useMutation({
    onSuccess: () => {
      utils.shopping.list.invalidate();
      setNewItemName("");
      setNewItemDetails("");
      setNewItemPhotoUrls([]);
      setNewItemNeededBy("");
      setNewItemCategoryId(null);
      setNewItemQuantity(null);
      setNewItemUnitId(null);
      setShowAddMore(false);
      setQuantityConflict(null);
      toast.success(t("shopping:messages.itemAdded", "Artikel hinzugefügt"));
    },
    onError: () => {
      toast.error(t("shopping:messages.addError"));
    },
    onSettled: () => { addingItem.current = false; },
  });

  const toggleMutation = trpc.shopping.toggleComplete.useMutation({
    onMutate: async ({ itemId, isCompleted }) => {
      await utils.shopping.list.cancel();
      const previousItems = utils.shopping.list.getData({ householdId: household?.householdId ?? 0 });
      
      utils.shopping.list.setData(
        { householdId: household?.householdId ?? 0 },
        (old) => old?.map((item) =>
          item.id === itemId ? { ...item, isCompleted } : item
        )
      );

      return { previousItems };
    },
    onError: (err, variables, context) => {
      utils.shopping.list.setData(
        { householdId: household?.householdId ?? 0 },
        context?.previousItems
      );
      toast.error(t("shopping:messages.updateError", "Fehler beim Aktualisieren"));
    },
    onSettled: () => {
      utils.shopping.list.invalidate();
    },
  });

  const updateMutation = trpc.shopping.update.useMutation({
    onSuccess: () => {
      utils.shopping.list.invalidate();
      setShowEditDialog(false);
      toast.success(t("shopping:messages.itemUpdated", "Artikel aktualisiert"));
    },
    onError: () => {
      toast.error(t("shopping:messages.updateError"));
    },
  });

  const deleteMutation = trpc.shopping.delete.useMutation({
    onSuccess: () => {
      utils.shopping.list.invalidate();
      toast.success(t("shopping:messages.itemDeleted", "Artikel gelöscht"));
    },
  });

  const completeMutation = trpc.shopping.completeShopping.useMutation({
    onSuccess: () => {
      // Der atomare Abschluss aktualisiert Einkauf, Bilanz, Verlauf und Inventar.
      // Cachefehler dürfen einen bereits gespeicherten Abschluss nicht als
      // fehlgeschlagen erscheinen lassen und einen doppelten Retry auslösen.
      void Promise.allSettled([
        utils.shopping.list.invalidate(),
        utils.balance.invalidate(),
        utils.activities.invalidate(),
        utils.household.getActivityHistory.invalidate(),
        utils.inventory.invalidate(),
        utils.inventoryAvailability.invalidate(),
      ]);
      toast.success(t("shopping:messages.shoppingCompleted", "Einkauf abgeschlossen!"));
    },
    onError: () => {
      toast.error(t("shopping:messages.completeError"));
    },
  });

  const [pendingCategoryCallback, setPendingCategoryCallback] = useState<((id: number) => void) | null>(null);

  const createCategoryMutation = trpc.shopping.createCategory.useMutation({
    onSuccess: (data) => {
      utils.shopping.listCategories.invalidate();
      setShowCategoryDialog(false);
      setCategoryName("");
      toast.success(t("shopping:messages.categoryCreated", "Kategorie erstellt"));
      if (pendingCategoryCallback) {
        pendingCategoryCallback(data.categoryId);
        setPendingCategoryCallback(null);
      }
    },
    onError: () => {
      toast.error(t("shopping:messages.categoryCreateError"));
    },
  });

  const renameCategoryMutation = trpc.shopping.renameCategory.useMutation({
    onSuccess: () => {
      utils.shopping.listCategories.invalidate();
      setShowCategoryDialog(false);
      setCategoryName("");
      setEditingCategoryId(null);
      toast.success(t("shopping:messages.categoryRenamed", "Kategorie umbenannt"));
    },
    onError: () => {
      toast.error(t("shopping:messages.categoryRenameError"));
    },
  });

  const deleteCategoryMutation = trpc.shopping.deleteCategory.useMutation({
    onSuccess: () => {
      utils.shopping.listCategories.invalidate();
      toast.success(t("shopping:messages.categoryDeleted", "Kategorie gelöscht"));
    },
    onError: () => {
      toast.error(t("shopping:messages.categoryDeleteError"));
    },
  });

  const createTaskMutation = trpc.tasks.add.useMutation({
    onSuccess: async (data) => {
      // Link selected items to the newly created task
      if (selectedItemIds.size > 0) {
        await linkItemsMutation.mutateAsync({
          itemIds: Array.from(selectedItemIds),
          taskId: data.id,
          householdId: household?.householdId ?? 0,
          memberId: member?.memberId ?? 0,
        });
      }
      
      // Add dependencies if enabled
      if ((taskEnableProject && taskSelectedProjects.length > 0) || (taskEnableDependencies && (taskPrerequisites.length > 0 || taskFollowups.length > 0))) {
        await addDependenciesMutation.mutateAsync({
          taskId: data.id,
          householdId: household?.householdId ?? 0,
          prerequisites: taskEnableDependencies && taskPrerequisites.length > 0 ? taskPrerequisites : undefined,
          followups: taskEnableDependencies && taskFollowups.length > 0 ? taskFollowups : undefined,
        });
      }
      
      // Link task to projects via update if needed
      if (taskEnableProject && taskSelectedProjects.length > 0) {
        await updateTaskMutation.mutateAsync({
          taskId: data.id,
          householdId: household?.householdId ?? 0,
          memberId: member?.memberId ?? 0,
          projectIds: taskSelectedProjects,
        });
      }
      
      // Invalidate and refetch to ensure UI updates
      await utils.shopping.list.invalidate();
      await utils.tasks.list.invalidate();
      await utils.projects.list.invalidate();
      
      setShowTaskDialog(false);
      setSelectedItemIds(new Set());
      setTaskName("");
      setTaskDueDate("");
      setTaskDueTime("");
      setSelectedAssignees([]);
      setTaskEnableRepeat(false);
      setTaskRepeatInterval("1");
      setTaskRepeatUnit("days");
      setTaskEnableRotation(false);
      setTaskRequiredPersons("1");
      setTaskExcludedMembers([]);
      setTaskEnableProject(false);
      setTaskSelectedProjects([]);
      setTaskCreateNewProject(false);
      setTaskNewProjectName("");
      setTaskNewProjectDescription("");
      setTaskEnableDependencies(false);
      setTaskPrerequisites([]);
      setTaskFollowups([]);
      toast.success(t("shopping:messages.taskLinked", "Aufgabe erstellt und verknüpft"));
    },
    onError: () => {
      toast.error(t("shopping:messages.taskLinkError"));
    },
  });

  const updateTaskMutation = trpc.tasks.update.useMutation({
    onSuccess: () => {
      utils.tasks.list.invalidate();
    },
    onError: (error: any) => {
      toast.error(t("shopping:messages.taskLinkError", "Fehler beim Verknüpfen der Aufgaben"));
    },
  });

  const linkItemsMutation = trpc.shopping.linkItemsToTask.useMutation({
    onSuccess: () => {
      utils.shopping.list.invalidate();
    },
    onError: (error: any) => {
      toast.error(t("shopping:messages.itemLinkError", "Fehler beim Verknüpfen der Artikel"));
    },
  });

  // Auth check removed - AppLayout handles this

  if (!household || !member) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center min-h-screen">
          <p className="text-muted-foreground">{t("common:loading")}</p>
        </div>
      </AppLayout>
    );
  }

  const submitNewItem = (value: ShoppingQuantityValue) => {
    if (addingItem.current || isUploadingNewItemPhoto || !value.name.trim()) return;
    addingItem.current = true;
    addMutation.mutate({
      householdId: household.householdId,
      memberId: member.memberId,
      name: value.name.trim(),
      categoryId: newItemCategoryId,
      details: newItemDetails,
      photoUrls: newItemPhotoUrls.length > 0 ? newItemPhotoUrls : undefined,
      neededBy: newItemNeededBy ? new Date(newItemNeededBy).getTime() : null,
      quantity: value.quantity,
      unitId: value.unitId,
      taskId: newItemTaskId,
      projectId: newItemProjectId,
    });
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (addingItem.current || quantityConflict || !newItemName.trim()) return;
    const original = { name: newItemName.trim(), quantity: newItemQuantity, unitId: newItemUnitId };
    if (!newItemRecognition) { submitNewItem(original); return; }
    if (checkingUnits) return;
    if (recognitionUnitsError) {
      toast.error(t("shopping:quantityRecognition.unitsError"));
      return;
    }
    const detected = newItemRecognition;
    if (detected.unresolvedUnit ||
        (newItemQuantity !== null && newItemQuantity !== detected.quantity) ||
        (newItemUnitId !== null && newItemUnitId !== detected.unitId)) {
      setQuantityConflict({ original, detected, householdId: household.householdId, memberId: member.memberId });
      return;
    }
    submitNewItem({ name: detected.name, quantity: detected.quantity, unitId: detected.unitId });
  };

  const handleNewItemPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (newItemPhotoUrls.length + files.length > 5) {
      toast.error(t("shopping:messages.maxPhotos", "Maximal 5 Fotos erlaubt"));
      return;
    }
    setIsUploadingNewItemPhoto(true);
    const uploadedFiles: {url: string, filename: string}[] = [];

    for (const file of Array.from(files)) {
      try {
        // Compress image
        const compressedFile = await compressImage(file);
        
        const reader = new FileReader();
        const base64 = await new Promise<string>((resolve) => {
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(compressedFile);
        });

        const result = await uploadPhotoMutation.mutateAsync({
          photo: base64,
          filename: file.name,
        });

        uploadedFiles.push({ url: result.url, filename: result.filename });
      } catch (error) {
        toast.error(t("shopping:messages.photoUploadError", "Foto-Upload fehlgeschlagen"));
      }
    }
    setNewItemPhotoUrls([...newItemPhotoUrls, ...uploadedFiles]);
    setIsUploadingNewItemPhoto(false);
    e.target.value = "";
  };

  const handleRemoveNewItemPhoto = (index: number) => {
    setNewItemPhotoUrls(newItemPhotoUrls.filter((_, i) => i !== index));
  };

  const handleOpenEditDialog = (item: any) => {
    setEditingItemId(item.id);
    setEditItemName(item.name);
    setEditItemCategoryId(item.categoryId);
    setEditItemDetails(mergeShoppingDetails(item.details, item.notes));
    setEditItemPhotoUrls(normalizePhotoUrls(item.photoUrls));
    // neededBy: Unix-Timestamp (ms) → ISO-Datum-String für <input type="date">
    setEditItemNeededBy(item.neededBy ? new Date(item.neededBy).toISOString().split("T")[0] : "");
    // quantity: decimal string from DB → number
    setEditItemNumQuantity(item.quantity ? parseFloat(item.quantity) : null);
    setEditItemUnitId(item.unitId ?? null);
    setEditItemProjectId(item.projectId ?? null);
    setEditItemTaskId(item.taskId ?? null);
    setShowEditDialog(true);
  };

  const handleEditItemPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (editItemPhotoUrls.length + files.length > 5) {
      toast.error(t("shopping:messages.maxPhotos", "Maximal 5 Fotos erlaubt"));
      return;
    }
    setIsUploadingEditItemPhoto(true);
    const uploadedFiles: {url: string, filename: string}[] = [];

    for (const file of Array.from(files)) {
      try {
        // Compress image
        const compressedFile = await compressImage(file);
        
        const reader = new FileReader();
        const base64 = await new Promise<string>((resolve) => {
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(compressedFile);
        });

        const result = await uploadPhotoMutation.mutateAsync({
          photo: base64,
          filename: file.name,
        });

        uploadedFiles.push({ url: result.url, filename: result.filename });
      } catch (error) {
         toast.error(t("shopping:messages.photoUploadError", "Foto-Upload fehlgeschlagen"));
      }
    }
    setEditItemPhotoUrls([...editItemPhotoUrls, ...uploadedFiles]);
    setIsUploadingEditItemPhoto(false);
    e.target.value = "";
  };

  const handleRemoveEditItemPhoto = (index: number) => {
    setEditItemPhotoUrls(editItemPhotoUrls.filter((_, i) => i !== index));
  };

  const handleEditItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItemName.trim() || !editingItemId) return;

    updateMutation.mutate({
      itemId: editingItemId,
      householdId: household.householdId,
      memberId: member.memberId,
      name: editItemName.trim(),
      categoryId: editItemCategoryId,  // null = Kategorie entfernen, undefined = nicht geändert
      details: editItemDetails,
      photoUrls: editItemPhotoUrls.length > 0 ? editItemPhotoUrls : undefined,
      neededBy: editItemNeededBy ? new Date(editItemNeededBy).getTime() : null,
      quantity: editItemNumQuantity,
      unitId: editItemUnitId,
      taskId: editItemTaskId,
      projectId: editItemProjectId,
    });
  };

  const handleToggleComplete = (itemId: number, currentStatus: boolean) => {
    toggleMutation.mutate({
      itemId,
      householdId: household.householdId,
      memberId: member.memberId,
      isCompleted: !currentStatus,
    });
  };

  const handleDelete = (itemId: number) => {
    if (confirm(t("shopping:messages.confirmDeleteItem", "Möchten Sie diesen Artikel wirklich löschen?"))) {
      deleteMutation.mutate({
        itemId,
        householdId: household.householdId,
        memberId: member.memberId,
      });
    }
  };

  const filteredItems = (filterCategoryId === "all"
    ? items
    : items.filter((item) => item.categoryId === Number(filterCategoryId)))
    .sort((a, b) => {
      const aSelected = selectedItemIds.has(a.id);
      const bSelected = selectedItemIds.has(b.id);
      const aLinked = !!a.taskId;
      const bLinked = !!b.taskId;
      
      // Priority: unselected (not linked) → selected (not linked) → linked (selected first, then unselected)
      
      // Both not linked
      if (!aLinked && !bLinked) {
        if (!aSelected && bSelected) return -1; // unselected before selected
        if (aSelected && !bSelected) return 1;
        return 0;
      }
      
      // One linked, one not → not linked comes first
      if (!aLinked && bLinked) return -1;
      if (aLinked && !bLinked) return 1;
      
      // Both linked → selected linked before unselected linked
      if (aSelected && !bSelected) return -1;
      if (!aSelected && bSelected) return 1;
      return 0;
    });

  const selectedItems = items.filter((item) => selectedItemIds.has(item.id));

  const handleCompleteShopping = async (data: { 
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
    balanceEfforts?: BalanceEffortDraftInput[];
  }) => {
    if (data.itemIds.length === 0) {
      toast.error(t("shopping:messages.noItemsSelected", "Keine ausgewählten Artikel zum Abschließen"));
      throw new Error("Keine Einkaufsartikel ausgewählt");
    }

    await completeMutation.mutateAsync({
      householdId: household.householdId,
      memberId: member.memberId,
      itemIds: data.itemIds,
      itemsToInventory: data.itemsToInventory,
      balanceEfforts: data.balanceEfforts,
    });
    // Erst nach dem gemeinsamen Backendabschluss Auswahl zurücksetzen; der
    // Dialog selbst schließt nach erfolgreichem onComplete.
    setSelectedItemIds(new Set());
  };

  const getCategoryColor = (categoryId: number) => {
    const category = categories.find((c) => c.id === categoryId);
    if (!category || !category.color) return "bg-muted text-muted-foreground border-border";

    // Convert hex color to inline style
    return "";
  };

  const getCategoryStyle = (categoryId: number) => {
    const category = categories.find((c) => c.id === categoryId);
    if (!category || !category.color) return {};

    return {
      backgroundColor: `${category.color}20`,
      color: category.color,
      borderColor: `${category.color}40`,
    };
  };

  const getCategoryName = (categoryId: number) => {
    return categories.find((c) => c.id === categoryId)?.name || "Unbekannt";
  };

  const handleOpenCreateCategory = () => {
    setCategoryDialogMode("create");
    setCategoryName("");
    setCategoryColor("#6B7280");
    setEditingCategoryId(null);
    setShowCategoryDialog(true);
  };

  const handleOpenRenameCategory = (categoryId: number, currentName: string, currentColor: string) => {
    setCategoryDialogMode("rename");
    setCategoryName(currentName);
    setCategoryColor(currentColor || "#6B7280");
    setEditingCategoryId(categoryId);
    setShowCategoryDialog(true);
  };

  const handleCategoryDialogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    if (categoryDialogMode === "create") {
      createCategoryMutation.mutate({
        householdId: household.householdId,
        memberId: member.memberId,
        name: categoryName.trim(),
        color: categoryColor,
      });
    } else {
      if (!editingCategoryId) return;
      renameCategoryMutation.mutate({
        categoryId: editingCategoryId,
        householdId: household.householdId,
        memberId: member.memberId,
        name: categoryName.trim(),
        color: categoryColor,
      });
    }
  };

  const handleDeleteCategory = (categoryId: number) => {
    const itemsInCategory = items.filter((item) => item.categoryId === categoryId);
    if (itemsInCategory.length > 0) {
      toast.error(t("shopping:messages.categoryInUse", { count: itemsInCategory.length, defaultValue: `Kategorie kann nicht gelöscht werden: ${itemsInCategory.length} Artikel verwenden sie noch` }));
      return;
    }

    if (confirm(t("shopping:messages.confirmDeleteCategory", "Möchten Sie diese Kategorie wirklich löschen?"))) {
      deleteCategoryMutation.mutate({
        categoryId,
        householdId: household.householdId,
        memberId: member.memberId,
      });
    }
  };

  const handleToggleItemSelection = (itemId: number) => {
    setSelectedItemIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(itemId)) {
        newSet.delete(itemId);
      } else {
        newSet.add(itemId);
      }
      return newSet;
    });
  };

  const handleOpenTaskDialog = () => {
    if (selectedItemIds.size === 0) {
      toast.error(t("shopping:messages.selectItems", "Bitte wählen Sie mindestens einen Artikel aus"));
      return;
    }
    
    // Pre-fill task name with selected item count
    const selectedCount = selectedItemIds.size;
    setTaskName(`${selectedCount} Artikel einkaufen`);
    setShowTaskDialog(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskName.trim()) return;
    
    if (selectedAssignees.length === 0) {
      toast.error(t("shopping:messages.selectAssignee", "Bitte wählen Sie mindestens einen Verantwortlichen"));
      return;
    }
    
    try {
      let finalProjectIds = [...taskSelectedProjects];
      
      // Create new project if requested
      if (taskEnableProject && taskCreateNewProject) {
        const projectName = taskNewProjectName.trim() || taskName.trim();
        const projectResult = await createProjectMutation.mutateAsync({
          householdId: household.householdId,
          memberId: member.memberId,
          name: projectName,
          description: taskNewProjectDescription.trim() || undefined,
          endDate: taskDueDate || undefined,
          isNeighborhoodProject: false,
        });
        finalProjectIds = [projectResult.projectId];
      }
      
      // Create task with final project IDs
      createTaskMutation.mutate({
        householdId: household.householdId,
        memberId: member.memberId,
        name: taskName.trim(),
        dueDate: taskDueDate || undefined,
        dueTime: taskDueTime || undefined,
        assignedTo: selectedAssignees.length > 0 ? selectedAssignees : undefined, // Array of assignees
        frequency: taskEnableRepeat ? "custom" : "once",
        repeatInterval: taskEnableRepeat ? Number(taskRepeatInterval) : undefined,
        repeatUnit: taskEnableRepeat ? taskRepeatUnit : undefined,
        enableRotation: taskEnableRotation,
        requiredPersons: taskEnableRotation ? Number(taskRequiredPersons) : undefined,
        excludedMembers: taskEnableRotation ? taskExcludedMembers : undefined,
        projectIds: taskEnableProject && finalProjectIds.length > 0 ? finalProjectIds : undefined,
      });
    } catch (error: any) {
      toast.error(error.message || t("tasks:messages.createError", "Fehler beim Erstellen der Aufgabe"));
    }
  };

  return (
    <AppLayout>
      <div className="container py-6 max-w-4xl pb-44">
        <PageHeader
          icon={ShoppingBag}
          iconColor="text-primary"
          iconBg="bg-primary/10"
          title={t("shopping:title")}
        />

        <PlanActiveBanner householdId={household.householdId} memberId={member.memberId} />
        <Card className="mb-6 shadow-md">
          <CardHeader>
            <CardTitle className="text-lg">{t("shopping:addItem")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddItem} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="itemName">{t("shopping:fields.item", "Artikel")}</Label>
                <Input
                  id="itemName"
                  placeholder={t("shopping:fields.itemPlaceholder", "z.B. Milch, Brot, Äpfel...")}
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  required
                  disabled={addMutation.isPending}
                />
                {newItemRecognition && !checkingUnits && !recognitionUnitsError && (
                  <p role="status" className="text-sm text-primary break-words">
                    {t("shopping:quantityRecognition.hint", {
                      quantity: newItemRecognition.quantity.toLocaleString(getCurrentLanguage(), { maximumFractionDigits: 3 }),
                      unit: units.find(unit => unit.id === newItemRecognition.unitId)?.name ?? newItemRecognition.unitText,
                      name: newItemRecognition.name,
                    })}
                  </p>
                )}
                {newItemRecognition && checkingUnits && <p role="status" className="text-sm text-muted-foreground">{t("shopping:quantityRecognition.checkingUnits")}</p>}
                {newItemRecognition && recognitionUnitsError && (
                  <div role="alert" className="space-y-2 text-sm text-destructive">
                    <p>{t("shopping:quantityRecognition.unitsError")}</p>
                    <Button type="button" variant="outline" size="sm" disabled={checkingUnits} onClick={() => {
                      if (seedUnitsMutation.isError && units.length === 0) seedUnitsMutation.mutate({ householdId: household.householdId, language: getCurrentLanguage() });
                      else void refetchUnits();
                    }}>{t("shopping:actions.retryLoad")}</Button>
                  </div>
                )}
              </div>
              {/* Details – direkt sichtbar wenn Name eingegeben */}
              {newItemName.trim() && (
                <div className="space-y-2">
                  <Label htmlFor="itemDetails">{t("shopping:fields.details", "Details")}</Label>
                  <Textarea
                    id="itemDetails"
                    placeholder={t("shopping:fields.detailsPlaceholder")}
                    value={newItemDetails}
                    onChange={(e) => setNewItemDetails(e.target.value)}
                    rows={3}
                    className="min-h-[72px] max-h-36 resize-y overflow-y-auto leading-relaxed"
                  />
                </div>
              )}
              {/* Mehr-Bereich: Kategorie, Fotos, Gebraucht bis – nur wenn Name eingegeben */}
              {newItemName.trim() && (
                <div className="space-y-2">
                  <button
                    type="button"
                    className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground py-1"
                    onClick={() => setShowAddMore((v) => !v)}
                  >
                    {showAddMore ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    <span>{t("shopping:fields.more", "Mehr")}</span>
                  </button>
                  {showAddMore && (
                    <div className="space-y-4 pt-1">
                      {/* Kategorie */}
                      <div className="space-y-2">
                        <Label htmlFor="itemCategory">{t("shopping:fields.category", "Kategorie")}</Label>
                        <div className="flex items-center gap-2">
                          <Select
                            value={newItemCategoryId?.toString() || "none"}
                            onValueChange={(value) => setNewItemCategoryId(value === "none" ? null : Number(value))}
                          >
                            <SelectTrigger id="itemCategory">
                              <SelectValue placeholder={t("shopping:fields.noCategory", "Keine Kategorie")} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">{t("shopping:fields.noCategory", "Keine Kategorie")}</SelectItem>
                              {categories.map((cat) => (
                                <SelectItem key={cat.id} value={cat.id.toString()}>
                                  {cat.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            onClick={() => {
                              setPendingCategoryCallback(() => (id: number) => setNewItemCategoryId(id));
                              handleOpenCreateCategory();
                            }}
                            title={t("shopping:actions.createCategory")}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      {/* Fotos */}
                      <div className="space-y-2">
                        <Label>{t("shopping:fields.photos", "Fotos")} (max. 5)</Label>
                        <div className="flex items-center gap-3">
                          <label
                            className={`inline-flex items-center gap-2 cursor-pointer rounded-md border px-3 py-2 text-sm font-medium transition-colors
                              ${isUploadingNewItemPhoto || newItemPhotoUrls.length >= 5
                                ? "opacity-50 pointer-events-none bg-muted text-muted-foreground border-muted"
                                : "bg-background hover:bg-accent hover:text-accent-foreground border-input"}`}
                          >
                            <ImageIcon className="h-4 w-4" />
                            {t("shopping:fields.fileSelect", "Dateien auswählen")}
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              className="sr-only"
                              onChange={handleNewItemPhotoUpload}
                              disabled={isUploadingNewItemPhoto || newItemPhotoUrls.length >= 5}
                            />
                          </label>
                          {newItemPhotoUrls.length === 0 && !isUploadingNewItemPhoto && (
                            <span className="text-sm text-muted-foreground">{t("shopping:fields.noFileSelected", "Keine Dateien ausgewählt")}</span>
                          )}
                        </div>
                        {isUploadingNewItemPhoto && (
                          <p className="text-sm text-muted-foreground">{t("shopping:messages.uploadingPhotos", "Fotos werden hochgeladen...")}</p>
                        )}
                        {newItemPhotoUrls.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-2">
                            {newItemPhotoUrls.map((photo, index) => (
                              <div key={index} className="relative">
                                <img src={photo.url} alt={photo.filename} className="w-20 h-20 object-cover rounded" />
                                <button
                                  type="button"
                                  onClick={() => handleRemoveNewItemPhoto(index)}
                                  className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      {/* Menge */}
                      <div className="space-y-2">
                        <Label>{t("shopping:fields.quantity", "Menge")} <span className="text-muted-foreground text-xs">({t("common:labels.optional", "optional")})</span></Label>
                        <QuantityInput
                          value={newItemQuantity}
                          onChange={setNewItemQuantity}
                          unitId={newItemUnitId}
                          onUnitChange={setNewItemUnitId}
                          units={units}
                          disabled={addMutation.isPending}
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-2"><Label>{t("shopping:fields.project", "Projekt")}</Label><Select value={newItemProjectId?.toString() ?? "none"} onValueChange={(value) => setNewItemProjectId(value === "none" ? null : Number(value))}><SelectTrigger><SelectValue placeholder={t("shopping:fields.noProject", "Kein Projekt")} /></SelectTrigger><SelectContent><SelectItem value="none">{t("shopping:fields.noProject", "Kein Projekt")}</SelectItem>{projects.map((project: any) => <SelectItem key={project.id} value={String(project.id)}>{project.name}</SelectItem>)}</SelectContent></Select></div>
                        <div className="space-y-2"><Label>{t("shopping:fields.task", "Aufgabe")}</Label><Select value={newItemTaskId?.toString() ?? "none"} onValueChange={(value) => setNewItemTaskId(value === "none" ? null : Number(value))}><SelectTrigger><SelectValue placeholder={t("shopping:fields.noTask", "Keine Aufgabe")} /></SelectTrigger><SelectContent><SelectItem value="none">{t("shopping:fields.noTask", "Keine Aufgabe")}</SelectItem>{allTasks.map((task: any) => <SelectItem key={task.id} value={String(task.id)}>{task.name}</SelectItem>)}</SelectContent></Select></div>
                      </div>
                      {/* Gebraucht bis */}
                      <div className="space-y-2">
                        <Label htmlFor="itemNeededBy">{t("shopping:fields.neededBy", "Gebraucht bis")}</Label>
                        <DatePickerInput
                          id="itemNeededBy"
                          value={newItemNeededBy}
                          onChange={setNewItemNeededBy}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
              <Button type="submit" className="w-full" disabled={addMutation.isPending || isUploadingNewItemPhoto || (!!newItemRecognition && checkingUnits)}>
                <Plus className="mr-2 h-4 w-4" />
                {addMutation.isPending ? t("common:actions.loading", "Wird geladen...") : t("shopping:actions.addItem", "Artikel hinzufügen")}
              </Button>
            </form>
          </CardContent>
        </Card>

        {quantityConflict && quantityConflict.householdId === household.householdId && quantityConflict.memberId === member.memberId && (
          <ShoppingQuantityConflictDialog
            original={quantityConflict.original}
            detected={quantityConflict.detected}
            units={units}
            busy={addMutation.isPending}
            onCancel={() => setQuantityConflict(null)}
            onConfirm={submitNewItem}
          />
        )}

        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Select value={filterCategoryId} onValueChange={setFilterCategoryId}>
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("shopping:allCategories", "Alle Kategorien")}</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id.toString()}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {showLoadError && (
          <Card role="alert" className="mb-4 border-destructive/50">
            <CardContent className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-destructive">{t("shopping:messages.loadError")}</p>
              <Button type="button" variant="outline" onClick={() => { void refetch(); }} disabled={isFetching}>
                {t("shopping:actions.retryLoad")}
              </Button>
            </CardContent>
          </Card>
        )}

        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">
            {t("shopping:loadingList", "Lädt Einkaufsliste...")}
          </div>
        ) : filteredItems.length === 0 ? (
          !showLoadError && <Card className="shadow-sm">
            <CardContent className="py-12 text-center text-muted-foreground">
              {filterCategoryId === "all"
                ? t("shopping:messages.emptyList", "Keine Artikel in der Einkaufsliste. Fügen Sie oben einen neuen Artikel hinzu!")
                : t("shopping:messages.emptyCategory", "Keine Artikel in dieser Kategorie.")}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => (
              <Card
                key={item.id}
                className={`shadow-sm transition-all duration-200 ${
                  item.isCompleted ? "opacity-60" : "hover:shadow-md"
                }`}
              >
                <CardContent className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      checked={selectedItemIds.has(item.id)}
                      onCheckedChange={() => handleToggleItemSelection(item.id)}
                      className="shrink-0 touch-target"
                    />
                    <div className="flex-1 min-w-0 cursor-pointer" onClick={() => { setDetailItem(item); setShowDetailDialog(true); }}>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`font-medium text-sm ${selectedItemIds.has(item.id) ? "line-through text-muted-foreground" : ""}`}>
                          {renderItemProjectText(item, item.name)}
                        </span>
                        {item.taskId && <ShoppingCart className="h-3 w-3 text-primary shrink-0" />}
                        {item.neededBy && (() => {
                          const now = Date.now();
                          const isOverdue = item.neededBy < now;
                          const dateStr = new Date(item.neededBy).toLocaleDateString(undefined, { day: "2-digit", month: "2-digit", year: "numeric" });
                          return (
                            <span className={`inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0 rounded leading-5 ${
                              isOverdue ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400" : "bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400"
                            }`}>
                              {t("shopping:fields.neededByShort", "Bis")} {dateStr}
                            </span>
                          );
                        })()}
                        {item.quantity != null && (() => {
                          const unit = units.find((u: UnitOption) => u.id === item.unitId);
                          return (
                            <span className="inline-flex items-center gap-0.5 text-xs font-medium px-1.5 py-0 rounded bg-muted text-muted-foreground leading-5">
                              {formatQuantityWithUnit(item.quantity, unit)}
                            </span>
                          );
                        })()}
                        {item.categoryId != null && (
                          <span 
                            className="inline-block px-1.5 py-0 rounded-full text-xs font-medium border leading-5"
                            style={getCategoryStyle(item.categoryId)}
                          >
                            {getCategoryName(item.categoryId)}
                          </span>
                        )}
                      </div>
                      {item.details && (
                        <div className="mt-1.5 space-y-1 border-l-2 border-muted pl-2 text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap break-words">
                          {item.details && <p><span className="font-medium text-foreground/80">{t("shopping:fields.details", "Details")}:</span> {renderItemProjectText(item, item.details)}</p>}
                        </div>
                      )}
                      {item.photoUrls && item.photoUrls.length > 0 && (() => {
                        const photos = normalizePhotoUrls(item.photoUrls);
                        return (
                          <div className="flex gap-1 mt-1">
                            {photos.slice(0, 3).map((photo, idx) => (
                              <img key={idx} src={photo.url} alt={photo.filename} className="w-8 h-8 object-cover rounded border" />
                            ))}
                            {photos.length > 3 && (
                              <div className="w-8 h-8 rounded border bg-muted flex items-center justify-center text-xs text-muted-foreground">+{photos.length - 3}</div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleOpenEditDialog(item)}
                      className="shrink-0 hover:bg-primary/10 touch-target"
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(item.id)}
                      className="shrink-0 text-destructive hover:text-destructive hover:bg-destructive/10 touch-target"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Category Management Section */}
        <Card className="mt-8 shadow-md">
          <CardHeader>
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-lg">{t("shopping:manageCategories", "Kategorien verwalten")}</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <ManageUnitsDialog householdId={household.householdId} />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleOpenCreateCategory}
                >
                  <FolderPlus className="mr-2 h-4 w-4" />
                  {t("shopping:actions.createCategory", "Neue Kategorie")}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {categories.length === 0 ? (
              <p className="text-muted-foreground text-center py-4">
                {t("shopping:messages.noCategories", "Keine Kategorien vorhanden. Erstellen Sie eine neue Kategorie.")}
              </p>
            ) : (
              <div className="space-y-2">
                {categories.map((category) => {
                  const itemCount = items.filter((item) => item.categoryId === category.id).length;
                  return (
                    <div
                      key={category.id}
                      className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/5 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span 
                          className="inline-block px-3 py-1 rounded-full text-sm font-medium border"
                          style={getCategoryStyle(category.id)}
                        >
                          {category.name}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {t("shopping:labels.itemCount", "{{count}} Artikel", { count: itemCount })}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenRenameCategory(category.id, category.name, category.color || "#6B7280")}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteCategory(category.id)}
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          disabled={itemCount > 0}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {showCompleteDialog && selectedItems.length > 0 && (
        <CompleteShoppingItemDialog
          open={showCompleteDialog}
          onOpenChange={setShowCompleteDialog}
          items={selectedItems}
          onComplete={handleCompleteShopping}
        />
      )}

      {/* Category Dialog */}
      {/* Edit Item Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-lg max-h-[90dvh] flex flex-col">
          <DialogHeader className="shrink-0">
            <DialogTitle>{t("shopping:editItem", "Artikel bearbeiten")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditItem} className="min-h-0 flex-1 flex flex-col overflow-hidden">
            <div className="space-y-3 py-3 pr-1 overflow-y-auto min-h-0 flex-1">
              <div className="space-y-2">
                <Label htmlFor="editItemName">{t("shopping:fields.itemName", "Artikelname")}</Label>
                <Input
                  id="editItemName"
                  placeholder={t("shopping:fields.itemPlaceholder", "z.B. Milch, Brot...")}
                  value={editItemName}
                  onChange={(e) => setEditItemName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="editItemCategory">{t("shopping:fields.category", "Kategorie")} <span className="text-muted-foreground text-xs">({t("common:labels.optional", "optional")})</span></Label>
                <Select
                  value={editItemCategoryId?.toString() || "none"}
                  onValueChange={(value) => setEditItemCategoryId(value === "none" ? null : Number(value))}
                >
                  <SelectTrigger id="editItemCategory">
                    <SelectValue placeholder={t("shopping:fields.noCategory", "Keine Kategorie")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("shopping:fields.noCategory", "Keine Kategorie")}</SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id.toString()}>
                        <span
                          className="inline-block w-3 h-3 rounded-full mr-2"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="editItemDetails">{t("shopping:fields.details", "Details")} ({t("common:labels.optional")})</Label>
                <Textarea
                  id="editItemDetails"
                  placeholder={t("shopping:fields.detailsPlaceholder")}
                  value={editItemDetails}
                  onChange={(e) => setEditItemDetails(e.target.value)}
                  rows={3}
                  className="min-h-[72px] max-h-36 resize-y overflow-y-auto leading-relaxed"
                />
              </div>
              <div className="space-y-2">
                <Label>{t("shopping:fields.quantity", "Menge")} <span className="text-muted-foreground text-xs">({t("common:labels.optional", "optional")})</span></Label>
                <QuantityInput
                  value={editItemNumQuantity}
                  onChange={setEditItemNumQuantity}
                  unitId={editItemUnitId}
                  onUnitChange={setEditItemUnitId}
                  units={units}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2"><Label>{t("shopping:fields.project", "Projekt")}</Label><Select value={editItemProjectId?.toString() ?? "none"} onValueChange={(value) => setEditItemProjectId(value === "none" ? null : Number(value))}><SelectTrigger><SelectValue placeholder={t("shopping:fields.noProject", "Kein Projekt")} /></SelectTrigger><SelectContent><SelectItem value="none">{t("shopping:fields.noProject", "Kein Projekt")}</SelectItem>{projects.map((project: any) => <SelectItem key={project.id} value={String(project.id)}>{project.name}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-2"><Label>{t("shopping:fields.task", "Aufgabe")}</Label><Select value={editItemTaskId?.toString() ?? "none"} onValueChange={(value) => setEditItemTaskId(value === "none" ? null : Number(value))}><SelectTrigger><SelectValue placeholder={t("shopping:fields.noTask", "Keine Aufgabe")} /></SelectTrigger><SelectContent><SelectItem value="none">{t("shopping:fields.noTask", "Keine Aufgabe")}</SelectItem>{allTasks.map((task: any) => <SelectItem key={task.id} value={String(task.id)}>{task.name}</SelectItem>)}</SelectContent></Select></div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="editItemPhotos">{t("shopping:fields.photos", "Fotos")} ({t("common:labels.optional")}, max. 5)</Label>
                <Input
                  id="editItemPhotos"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleEditItemPhotoUpload}
                  disabled={isUploadingEditItemPhoto || editItemPhotoUrls.length >= 5}
                />
                {isUploadingEditItemPhoto && (
                  <p className="text-sm text-muted-foreground">{t("shopping:messages.uploadingPhotos", "Fotos werden hochgeladen...")}</p>
                )}
                {editItemPhotoUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {editItemPhotoUrls.map((photo, index) => (
                      <div key={index} className="relative">
                        <img src={photo.url} alt={photo.filename} className="w-20 h-20 object-cover rounded" />
                        <button
                          type="button"
                          onClick={() => handleRemoveEditItemPhoto(index)}
                          className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="editItemNeededBy">{t("shopping:fields.neededBy", "Gebraucht bis")} <span className="text-muted-foreground text-xs">({t("common:labels.optional", "optional")})</span></Label>
                <DatePickerInput
                  id="editItemNeededBy"
                  value={editItemNeededBy}
                  onChange={setEditItemNeededBy}
                />
              </div>
            </div>
            <DialogFooter className="shrink-0 pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowEditDialog(false)}
              >
                {t("common:actions.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending}
              >
                {t("common:actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Category Management Dialog */}
      <Dialog open={showCategoryDialog} onOpenChange={setShowCategoryDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {categoryDialogMode === "create" ? t("shopping:actions.createCategory", "Neue Kategorie erstellen") : t("shopping:actions.renameCategory", "Kategorie umbenennen")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCategoryDialogSubmit}>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="categoryName">{t("shopping:fields.categoryName", "Kategoriename")}</Label>
                <Input
                  id="categoryName"
                  placeholder={t("shopping:fields.categoryPlaceholder", "z.B. Getränke, Tierfutter...")}
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="categoryColor">{t("shopping:fields.color", "Farbe")}</Label>
                <div className="flex items-center gap-3">
                  <Input
                    id="categoryColor"
                    type="color"
                    value={categoryColor}
                    onChange={(e) => setCategoryColor(e.target.value)}
                    className="w-20 h-10 cursor-pointer"
                  />
                  <span className="text-sm text-muted-foreground font-mono">{categoryColor.toUpperCase()}</span>
                  <div
                    className="px-3 py-1 rounded-full text-sm font-medium border"
                    style={{
                      backgroundColor: `${categoryColor}20`,
                      color: categoryColor,
                      borderColor: `${categoryColor}40`,
                    }}
                  >
                    {t("common:labels.preview", "Vorschau")}
                  </div>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCategoryDialog(false)}
              >
                {t("common:actions.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={createCategoryMutation.isPending || renameCategoryMutation.isPending}
              >
                {categoryDialogMode === "create" ? t("common:actions.create") : t("shopping:renameCategory", "Umbenennen")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Task Creation Dialog */}
      <Dialog open={showTaskDialog} onOpenChange={setShowTaskDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("shopping:createTaskFromItems", "Aufgabe aus Artikeln erstellen")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="space-y-4">
            <div>
              <Label htmlFor="taskName">{t("tasks:fields.name")}</Label>
              <Input
                id="taskName"
                value={taskName}
                onChange={(e) => setTaskName(e.target.value)}
                placeholder={t("shopping:fields.taskPlaceholder", "z.B. Einkauf erledigen")}
                required
              />
            </div>
            <div>
              <Label htmlFor="taskDueDate">{t("tasks:fields.dueDate")} ({t("common:labels.optional")})</Label>
              <DatePickerInput
                    id="taskDueDate"
                    value={taskDueDate}
                    onChange={(val) => setTaskDueDate(val)}
                    />
            </div>
            <div>
              <Label htmlFor="taskDueTime">{t("tasks:fields.dueTime", "Uhrzeit")} ({t("common:labels.optional")})</Label>
              <Input
                id="taskDueTime"
                type="time"
                value={taskDueTime}
                onChange={(e) => setTaskDueTime(e.target.value)}
              />
            </div>
            <div>
              <Label>{t("tasks:fields.assignees", "Verantwortliche")} *</Label>
              <div className="space-y-2 mt-2">
                {members.map((m) => (
                  <div key={m.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={`assignee-${m.id}`}
                      checked={selectedAssignees.includes(m.id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedAssignees([...selectedAssignees, m.id]);
                        } else {
                          setSelectedAssignees(selectedAssignees.filter((id) => id !== m.id));
                        }
                      }}
                    />
                    <Label htmlFor={`assignee-${m.id}`} className="cursor-pointer text-sm">
                      {m.memberName}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
            
            {/* Wiederholung aktivieren */}
            <div className="flex items-center space-x-2">
              <Checkbox
                id="taskEnableRepeat"
                checked={taskEnableRepeat}
                onCheckedChange={(checked) => setTaskEnableRepeat(checked as boolean)}
              />
              <Label htmlFor="taskEnableRepeat" className="cursor-pointer">
                {t("tasks:repeat.enable", "Wiederholung aktivieren")}
              </Label>
            </div>
            
            {taskEnableRepeat && (
              <div className="space-y-3 pl-6 border-l-2 border-primary/20">
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min="1"
                    value={taskRepeatInterval}
                    onChange={(e) => setTaskRepeatInterval(e.target.value)}
                    className="w-20"
                  />
                  <Select value={taskRepeatUnit} onValueChange={(v) => setTaskRepeatUnit(v as "days" | "weeks" | "months")}>
                    <SelectTrigger className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="days">{t("tasks:repeat.days", "Tage")}</SelectItem>
                      <SelectItem value="weeks">{t("tasks:repeat.weeks", "Wochen")}</SelectItem>
                      <SelectItem value="months">{t("tasks:repeat.months", "Monate")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="taskEnableRotation"
                    checked={taskEnableRotation}
                    onCheckedChange={(checked) => setTaskEnableRotation(checked as boolean)}
                  />
                  <Label htmlFor="taskEnableRotation" className="cursor-pointer">
                    {t("tasks:repeat.rotateResponsibility", "Verantwortung rotieren")}
                  </Label>
                </div>
                
                {taskEnableRotation && (
                  <div className="space-y-3 pl-6">
                    <div>
                      <Label>{t("tasks:repeat.requiredPersons", "Benötigte Personen")}</Label>
                      <Input
                        type="number"
                        min="1"
                        value={taskRequiredPersons}
                        onChange={(e) => setTaskRequiredPersons(e.target.value)}
                        className="w-20"
                      />
                    </div>
                    <div>
                      <Label>{t("tasks:repeat.excludedMembers", "Ausgeschlossene Mitglieder")}</Label>
                      <div className="space-y-1 mt-1">
                        {members.map((m) => (
                          <div key={m.id} className="flex items-center space-x-2">
                            <Checkbox
                              id={`exclude-${m.id}`}
                              checked={taskExcludedMembers.includes(m.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setTaskExcludedMembers([...taskExcludedMembers, m.id]);
                                } else {
                                  setTaskExcludedMembers(taskExcludedMembers.filter((id) => id !== m.id));
                                }
                              }}
                            />
                            <Label htmlFor={`exclude-${m.id}`} className="cursor-pointer text-sm">
                              {m.memberName}
                            </Label>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            
            {/* Project Linkage */}
            <div className="flex items-center space-x-2">
              <Checkbox
                id="taskEnableProject"
                checked={taskEnableProject}
                onCheckedChange={(checked) => setTaskEnableProject(checked as boolean)}
              />
              <Label htmlFor="taskEnableProject" className="cursor-pointer">
                {t("tasks:linkProject", "Mit Projekt verknüpfen")}
              </Label>
            </div>
            
            {taskEnableProject && (
              <div className="space-y-3 pl-6">
                <div>
                  <Label>{t("tasks:selectProjects", "Projekte auswählen")}</Label>
                  <div className="space-y-1 mt-1 max-h-32 overflow-y-auto">
                    {projects.map((project) => (
                      <div key={project.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`project-${project.id}`}
                          checked={taskSelectedProjects.includes(project.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setTaskSelectedProjects([...taskSelectedProjects, project.id]);
                            } else {
                              setTaskSelectedProjects(taskSelectedProjects.filter((id) => id !== project.id));
                            }
                          }}
                        />
                        <Label htmlFor={`project-${project.id}`} className="cursor-pointer text-sm">
                          {project.name}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="taskCreateNewProject"
                    checked={taskCreateNewProject}
                    onCheckedChange={(checked) => setTaskCreateNewProject(checked as boolean)}
                  />
                  <Label htmlFor="taskCreateNewProject" className="cursor-pointer text-sm">
                    {t("projects:newProject", "Neues Projekt erstellen")}
                  </Label>
                </div>
                
                {taskCreateNewProject && (
                  <div className="space-y-2 pl-6">
                    <div>
                      <Label htmlFor="taskNewProjectName">{t("projects:projectName", "Projektname")}</Label>
                      <Input
                        id="taskNewProjectName"
                        value={taskNewProjectName}
                        onChange={(e) => setTaskNewProjectName(e.target.value)}
                        placeholder={t("projects:projectNamePlaceholder", "Name des neuen Projekts")}
                      />
                    </div>
                    <div>
                      <Label htmlFor="taskNewProjectDescription">{t("projects:fields.description", "Beschreibung")} ({t("common:labels.optional")})</Label>
                      <Textarea
                        id="taskNewProjectDescription"
                        value={taskNewProjectDescription}
                        onChange={(e) => setTaskNewProjectDescription(e.target.value)}
                        placeholder={t("projects:descriptionPlaceholder", "Projektbeschreibung")}
                        rows={2}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
            
            {/* Task Dependencies */}
            <div className="flex items-center space-x-2">
              <Checkbox
                id="taskEnableDependencies"
                checked={taskEnableDependencies}
                onCheckedChange={(checked) => setTaskEnableDependencies(checked as boolean)}
              />
              <Label htmlFor="taskEnableDependencies" className="cursor-pointer">
                {t("tasks:linkTask", "Aufgabe verknüpfen")}
              </Label>
            </div>
            
            {taskEnableDependencies && (
              <div className="space-y-3 pl-6">
                <div>
                  <Label>{t("tasks:prerequisites", "Voraussetzungen (muss vorher erledigt sein)")}</Label>
                  <div className="space-y-1 mt-1 max-h-32 overflow-y-auto">
                    {allTasks.map((task) => (
                      <div key={task.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`prereq-${task.id}`}
                          checked={taskPrerequisites.includes(task.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setTaskPrerequisites([...taskPrerequisites, task.id]);
                            } else {
                              setTaskPrerequisites(taskPrerequisites.filter((id) => id !== task.id));
                            }
                          }}
                        />
                        <Label htmlFor={`prereq-${task.id}`} className="cursor-pointer text-sm">
                          {task.name}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <Label>{t("tasks:followups", "Folgeaufgaben (muss danach erledigt werden)")}</Label>
                  <div className="space-y-1 mt-1 max-h-32 overflow-y-auto">
                    {allTasks.map((task) => (
                      <div key={task.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`followup-${task.id}`}
                          checked={taskFollowups.includes(task.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setTaskFollowups([...taskFollowups, task.id]);
                            } else {
                              setTaskFollowups(taskFollowups.filter((id) => id !== task.id));
                            }
                          }}
                        />
                        <Label htmlFor={`followup-${task.id}`} className="cursor-pointer text-sm">
                          {task.name}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            
            <div className="pt-2">
              <p className="text-sm text-muted-foreground mb-2">
                {t("shopping:selectedItems", "Ausgewählte Artikel")} ({selectedItemIds.size}):
              </p>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {Array.from(selectedItemIds).map((itemId) => {
                  const item = items.find((i) => i.id === itemId);
                  return item ? (
                    <div key={itemId} className="text-sm flex items-center gap-2">
                      <ShoppingCart className="h-3 w-3 text-primary" />
                      {renderItemProjectText(item, item.name)}
                    </div>
                  ) : null;
                })}
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowTaskDialog(false)}
              >
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={createTaskMutation.isPending}>
                {t("tasks:createTask", "Aufgabe erstellen")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Item Detail Dialog */}
      <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("shopping:itemDetails", "Artikel-Details")}</DialogTitle>
          </DialogHeader>
          {detailItem && (
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-lg">{renderItemProjectText(detailItem, detailItem.name)}</h3>
                <div className="mt-1">
                  <span 
                    className="inline-block px-2 py-0.5 rounded-full text-xs font-medium border"
                    style={getCategoryStyle(detailItem.categoryId)}
                  >
                    {getCategoryName(detailItem.categoryId)}
                  </span>
                </div>
              </div>
              
              {detailItem.details && (
                <div>
                  <Label className="text-muted-foreground">{t("shopping:fields.details", "Details")}</Label>
                  <p className="text-sm whitespace-pre-wrap">{renderItemProjectText(detailItem, detailItem.details)}</p>
                </div>
              )}

              {detailItem.neededBy && (() => {
                const now = Date.now();
                const isOverdue = detailItem.neededBy < now;
                const dateStr = new Date(detailItem.neededBy).toLocaleDateString(undefined, {
                  day: "2-digit", month: "2-digit", year: "numeric"
                });
                return (
                  <div>
                    <Label className="text-muted-foreground">{t("shopping:fields.neededBy", "Gebraucht bis")}</Label>
                    <p className={`text-sm font-medium mt-0.5 ${
                      isOverdue ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"
                    }`}>
                      {dateStr}
                      {isOverdue && (
                        <span className="ml-2 text-xs font-normal">{t("shopping:fields.overdue", "(abgelaufen)")}</span>
                      )}
                    </p>
                  </div>
                );
              })()}
              
              {detailItem.photoUrls && detailItem.photoUrls.length > 0 && (
                <div>
                  <Label className="text-muted-foreground">{t("shopping:fields.photos", "Fotos")}</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {normalizePhotoUrls(detailItem.photoUrls).map((photo, index) => (
                      <img 
                        key={index} 
                        src={photo.url} 
                        alt={photo.filename} 
                        className="w-24 h-24 object-cover rounded cursor-pointer hover:opacity-80"
                        onClick={() => window.open(photo.url, '_blank')}
                      />
                    ))}
                  </div>
                </div>
              )}
              
              <div>
                <Label className="text-muted-foreground">{t("inventory:fields.createdBy", "Erstellt von")}</Label>
                <p className="text-sm">
                  {members.find(m => m.id === detailItem.addedBy)?.memberName || "Unbekannt"}
                </p>
              </div>
              
              <div>
                <Label className="text-muted-foreground">{t("inventory:fields.createdAt", "Erstellt am")}</Label>
                <p className="text-sm">
                  {new Date(detailItem.createdAt).toLocaleString("de-DE", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                  })}
                </p>
              </div>
              
              {detailItem.taskId && (
                <div>
                  <Label className="text-muted-foreground">{t("tasks:linkedTask", "Verknüpfte Aufgabe")}</Label>
                  <Button
                    variant="outline"
                    className="w-full justify-start mt-1"
                    onClick={() => {
                      setShowDetailDialog(false);
                      setLocation(`/tasks?taskId=${detailItem.taskId}`);
                    }}
                  >
                    <ShoppingCart className="h-4 w-4 mr-2 text-primary" />
                    {allTasks.find(t => t.id === detailItem.taskId)?.name || `Aufgabe #${detailItem.taskId}`}
                  </Button>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setShowDetailDialog(false)}>
              {t("common:actions.close", "Schließen")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Fixierte Aktions-Bar über der Tab-Navigation – nur sichtbar wenn Artikel ausgewählt */}
      {selectedItemIds.size > 0 && (
        <div className="fixed bottom-16 left-0 right-0 z-40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-t shadow-lg">
          <div className="container max-w-2xl mx-auto px-4 py-2 flex flex-col gap-2 sm:flex-row">
            <Button
              onClick={() => setShowCompleteDialog(true)}
              className="w-full min-w-0 h-auto whitespace-normal py-2 sm:flex-1"
              size="sm"
            >
              <ShoppingCart className="mr-2 h-4 w-4" />
              {t("shopping:completeShoppingCount", "Einkauf abschließen ({{count}} Artikel)", { count: selectedItemIds.size })}
            </Button>
            <Button
              onClick={handleOpenTaskDialog}
              variant="outline"
              size="sm"
              className="w-full shrink-0 sm:w-auto"
            >
              <ShoppingCart className="mr-2 h-4 w-4" />
              {t("shopping:organizeAsTask", "Als Aufgabe")}
            </Button>
          </div>
        </div>
      )}

      <BottomNav />
    </AppLayout>
  );
}
