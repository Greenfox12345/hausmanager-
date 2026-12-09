import { useBetaAccess } from "@/hooks/useBetaAccess";
import { useWarehouseAbortScope, invalidateWarehouseForInventoryEdit, warehouseLanguage } from "@/hooks/beta-integration.warehouse.lifecycle";
import { useEffect, useRef, useState } from "react";
import { adjustQuantityByStep } from "@shared/quantityAdjustment";
import { useTranslation } from "react-i18next";
import { useLocation } from "wouter";
import { useCompatAuth } from "@/hooks/useCompatAuth";
import { trpc } from "@/lib/trpc";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Trash2, Filter, Edit2, FolderPlus, Package, Image, ImageOff, Minus, ChevronDown, ChevronUp, ScanBarcode, CircleAlert } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { BottomNav } from "@/components/BottomNav";
import { compressImage } from "@/lib/imageCompression";
import { QuantityInput, formatQuantityWithUnit, type UnitOption } from "@/components/QuantityInput";
import { getCurrentLanguage } from "@/lib/i18n";
import { ManageUnitsDialog } from "@/components/ManageUnitsDialog";
import { BarcodeScannerDialog } from "@/components/BarcodeScannerDialog";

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

export default function Inventory() {
  const { t, i18n } = useTranslation(["inventory", "common", "units"]);
  const language = warehouseLanguage(i18n);
  const [, setLocation] = useLocation();
  const { household, member, isAuthenticated } = useCompatAuth();
  const beta = useBetaAccess({ householdId: household?.householdId, memberId: member?.memberId });

  // State
  const [filterCategory, setFilterCategory] = useState<number | null>(null);
  const [filterOwner, setFilterOwner] = useState<number | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showCategoryDialog, setShowCategoryDialog] = useState(false);
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const barcodeScope = useWarehouseAbortScope(beta, showBarcodeScanner);
  useEffect(() => { setShowBarcodeScanner(false); }, [beta.enabled, beta.generation, beta.householdId, beta.memberId]);

  // Category management state
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryColor, setNewCategoryColor] = useState("#3b82f6");
  const [editingCategory, setEditingCategory] = useState<any>(null);

  // Item creation state
  const [newItemName, setNewItemName] = useState("");
  const [newItemDetails, setNewItemDetails] = useState("");
  const [newItemCategoryId, setNewItemCategoryId] = useState<number | null>(null);
  const [newItemOwnershipType, setNewItemOwnershipType] = useState<"personal" | "household">("household");
  const [newItemOwnerIds, setNewItemOwnerIds] = useState<number[]>([]);
  const [newItemPhotos, setNewItemPhotos] = useState<{url: string, filename: string}[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [newItemQuantity, setNewItemQuantity] = useState<number | null>(null);
  const [newItemUnitId, setNewItemUnitId] = useState<number | null>(null);

  // View options
  const [showImages, setShowImages] = useState(true);

  // Unit filter
  const [filterUnit, setFilterUnit] = useState<number | null>(null);

  // Quick-edit quantity state: maps itemId → pending quantity
  const [quickEditQty, setQuickEditQty] = useState<Record<number, number>>({});
  // Sperrt auch Mehrfachereignisse vor dem nächsten React-Render.
  const quantityWritePending = useRef(false);

  // Inline direct-input state: itemId → raw string being typed
  const [inlineEditQty, setInlineEditQty] = useState<Record<number, string | null>>({});

  // Filter panel open/closed
  const [showFilter, setShowFilter] = useState(false);

  const utils = trpc.useUtils();

  const { data: units = [] } = trpc.units.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const seedUnitsMutation = trpc.units.seedDefaults.useMutation();
  const [unitsSeedAttempted, setUnitsSeedAttempted] = useState(false);
  if (household && !unitsSeedAttempted && units.length === 0) {
    setUnitsSeedAttempted(true);
    seedUnitsMutation.mutate({ householdId: household.householdId, language: getCurrentLanguage() });
  }

  const { data: items = [], isLoading } = trpc.inventory.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const { data: categories = [] } = trpc.shopping.listCategories.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const { data: members = [] } = trpc.household.getHouseholdMembers.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  // Availability summaries for all items (quantity-aware) – single batch query
  const { data: allAvailability = {} } = trpc.inventoryAvailability.getAllItemsAvailability.useQuery(
    {
      householdId: household?.householdId ?? 0,
      currentMemberId: member?.memberId,
      currentHouseholdId: household?.householdId,
    },
    { enabled: !!household, refetchInterval: 30000 }
  );

  const { data: lowStockItems = [] } = trpc.warehouse.getLowStock.useQuery(
    { householdId: household?.householdId ?? 0, memberId: member?.memberId ?? 0 },
    { enabled: beta.enabled, trpc: { abortOnUnmount: true } }
  );

  // Get pending borrow requests per item
  const { data: pendingRequestsByItem = [] } = trpc.borrow.getPendingRequestsByItem.useQuery(
    {
      householdId: household?.householdId ?? 0,
      ownerId: member?.memberId ?? 0,
    },
    {
      enabled: !!household && !!member,
      refetchInterval: 30000, // Refetch every 30 seconds
    }
  );

  // Create a map for quick lookup
  const pendingCountMap = new Map(
    pendingRequestsByItem.map((item: any) => [item.itemId, item.count])
  );

  const addCategoryMutation = trpc.shopping.createCategory.useMutation({
    onSuccess: () => {
      utils.shopping.listCategories.invalidate();
      setNewCategoryName("");
      setNewCategoryColor("#3b82f6");
      toast.success(t("inventory:messages.categoryAdded", "Kategorie hinzugefügt"));
    },
    onError: () => {
      toast.error(t("inventory:messages.categoryCreateError"));
    },
  });

  const updateCategoryMutation = trpc.shopping.renameCategory.useMutation({
    onSuccess: () => {
      utils.shopping.listCategories.invalidate();
      setEditingCategory(null);
      toast.success(t("inventory:messages.categoryUpdated", "Kategorie aktualisiert"));
    },
    onError: () => {
      toast.error(t("inventory:messages.updateError"));
    },
  });

  const deleteCategoryMutation = trpc.shopping.deleteCategory.useMutation({
    onSuccess: () => {
      utils.shopping.listCategories.invalidate();
      toast.success(t("inventory:messages.categoryDeleted", "Kategorie gelöscht"));
    },
    onError: () => {
      toast.error(t("inventory:messages.deleteError"));
    },
  });

  const uploadMutation = trpc.upload.uploadPhoto.useMutation({
    onSuccess: (data: { url: string, filename: string }) => {
      setNewItemPhotos([...newItemPhotos, { url: data.url, filename: data.filename }]);
      setUploadingPhoto(false);
      toast.success(t("inventory:messages.photoUploaded", "Foto hochgeladen"));
    },
    onError: (error: any) => {
      setUploadingPhoto(false);
      toast.error(t("inventory:messages.photoUploadError"));
    },
  });

  const addItemMutation = trpc.inventory.add.useMutation({
    onSuccess: () => {
      utils.inventory.list.invalidate();
      setShowAddDialog(false);
      setNewItemName("");
      setNewItemDetails("");
      setNewItemCategoryId(null);
      setNewItemOwnershipType("household");
      setNewItemOwnerIds([]);
      setNewItemPhotos([]);
      setNewItemQuantity(null);
      setNewItemUnitId(null);
      toast.success(t("inventory:messages.itemAdded", "Artikel hinzugefügt"));
    },
    onError: () => {
      toast.error(t("inventory:messages.createError"));
    },
  });

  const updateItemMutation = trpc.inventory.update.useMutation({
    onMutate: () => ({ ...beta }),
    onSuccess: (result, input, snapshot) => {
      // Bestätigten Serverwert übernehmen, bevor der lokale Vorschauwert entfällt.
      // Auch ein fehlgeschlagener Refetch darf keinen alten Bestand vortäuschen.
      if (input.quantity !== undefined) {
        const quantity = result.quantityReconciliation
          ? result.quantityReconciliation.quantity
          : input.quantity === null ? null : String(input.quantity);
        utils.inventory.list.setData({ householdId: input.householdId }, current =>
          current?.map(item => item.id === input.itemId ? { ...item, quantity } : item));
        setQuickEditQty(prev => { const next = { ...prev }; delete next[input.itemId]; return next; });
        setInlineEditQty(prev => { const next = { ...prev }; delete next[input.itemId]; return next; });
      }
      void invalidateWarehouseForInventoryEdit(utils, beta, snapshot, input);
      if (result.quantityReconciliation?.corrections.length) toast.info(t("inventory:warehouse.regularQuantityReconciled"));
      utils.inventory.list.invalidate();
    },
    onError: (_error, input) => {
      // Abgelehnte Änderungen nicht als gespeicherten Bestand stehen lassen.
      // Ein vorhandener Texteingabeentwurf bleibt für die Korrektur erhalten.
      setQuickEditQty(prev => { const next = { ...prev }; delete next[input.itemId]; return next; });
      toast.error(t("inventory:messages.updateError"));
    },
    onSettled: () => { quantityWritePending.current = false; },
  });

  const deleteItemMutation = trpc.inventory.delete.useMutation({
    onSuccess: () => {
      utils.inventory.list.invalidate();
      toast.success(t("inventory:messages.itemDeleted", "Artikel gelöscht"));
    },
    onError: () => {
      toast.error(t("inventory:messages.deleteError"));
    },
  });

  if (!isAuthenticated || !household || !member) {
    return null;
  }

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;

    addCategoryMutation.mutate({
      householdId: household.householdId,
      memberId: member.memberId,
      name: newCategoryName.trim(),
      color: newCategoryColor,
    });
  };

  const handleUpdateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;

    updateCategoryMutation.mutate({
      categoryId: editingCategory.id,
      householdId: household.householdId,
      memberId: member.memberId,
      name: editingCategory.name,
      color: editingCategory.color,
    });
  };

  const handleDeleteCategory = (categoryId: number) => {
    if (confirm(t("common:messages.confirmDelete", "Kategorie wirklich löschen?"))) {
      deleteCategoryMutation.mutate({ 
        categoryId, 
        householdId: household.householdId, 
        memberId: member.memberId 
      });
    }
  };

  const handleDeleteItem = (itemId: number) => {
    if (confirm(t("common:messages.confirmDelete", "Artikel wirklich löschen?"))) {
      deleteItemMutation.mutate({ itemId, householdId: household.householdId, memberId: member.memberId });
    }
  };

  const handleBarcodeDetected = async (code: string, options?: { continuous: boolean }) => {
    const snapshot = { ...beta };
    if (!beta.isCurrent(snapshot) || !household || !member) return;
    const controller = barcodeScope.start();
    try {
      const match = await utils.client.warehouse.resolveBarcode.query({
        householdId: household.householdId,
        memberId: member.memberId,
        code,
      }, { signal: controller.signal });
      if (controller.signal.aborted || !beta.isCurrent(snapshot)) return;
      if (!match) {
        toast.error(t("inventory:warehouse.codeNotFound", "Für diesen Barcode wurde kein Artikel gefunden."));
        return;
      }
      toast.success(t("inventory:warehouse.codeResolved", { item: match.itemName, defaultValue: "Artikel „{{item}}“ gefunden." }));
      if (options?.continuous) return { label: match.itemName };
      setLocation(`/inventory/${match.itemId}`);
    } catch {
      if (controller.signal.aborted || !beta.isCurrent(snapshot)) return;
      toast.error(t("inventory:warehouse.scanError", "Barcode konnte nicht geprüft werden."));
    } finally { barcodeScope.finish(controller); }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (newItemPhotos.length >= 5) {
      toast.error(t("inventory:messages.maxPhotos", "Maximal 5 Fotos erlaubt"));
      return;
    }

    setUploadingPhoto(true);
    
    try {
      // Compress image
      const compressedFile = await compressImage(file);
      
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result as string;
        uploadMutation.mutate({
          photo: base64,
          filename: compressedFile.name,
        });
      };
      reader.readAsDataURL(compressedFile);
    } catch (error) {
      console.error('Compression error:', error);
      toast.error(t("inventory:messages.compressionError", 'Fehler beim Komprimieren des Bildes'));
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = (index: number) => {
    setNewItemPhotos(newItemPhotos.filter((_, i) => i !== index));
  };

  const handleToggleOwner = (memberId: number) => {
    if (newItemOwnerIds.includes(memberId)) {
      setNewItemOwnerIds(newItemOwnerIds.filter(id => id !== memberId));
    } else {
      setNewItemOwnerIds([...newItemOwnerIds, memberId]);
    }
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim() || !newItemCategoryId) {
      toast.error(t("inventory:messages.nameCategoryRequired", "Name und Kategorie sind erforderlich"));
      return;
    }

    if (newItemOwnershipType === 'personal' && newItemOwnerIds.length === 0) {
      toast.error(t("inventory:messages.selectOwner", "Bitte wähle mindestens einen Eigentümer"));
      return;
    }

    addItemMutation.mutate({
      householdId: household.householdId,
      memberId: member.memberId,
      name: newItemName.trim(),
      details: newItemDetails.trim() || undefined,
      categoryId: newItemCategoryId,
      photoUrls: newItemPhotos,
      ownershipType: newItemOwnershipType,
      ownerIds: newItemOwnershipType === 'personal' ? newItemOwnerIds : undefined,
      quantity: newItemQuantity,
      unitId: newItemUnitId,
    });
  };

  const filteredItems = items.filter((item) => {
    if (filterCategory && item.categoryId !== filterCategory) return false;
    if (filterOwner) {
      if (item.ownershipType === 'household') return false;
      if (!item.owners.some((o: any) => o.memberId === filterOwner)) return false;
    }
    if (filterUnit !== null) {
      if (filterUnit === -1) {
        // Only items without a unit
        if (item.unitId != null) return false;
      } else {
        if (item.unitId !== filterUnit) return false;
      }
    }
    return true;
  });

  /** Mengenänderung und Inline-Eingabe verwenden denselben synchronen Schutz. */
  const saveQuantity = (item: (typeof items)[number], quantity: number) => {
    if (quantityWritePending.current) return;
    if (!Number.isFinite(quantity)) {
      toast.error(t("inventory:messages.updateError"));
      return;
    }
    quantityWritePending.current = true;
    setQuickEditQty(prev => ({ ...prev, [item.id]: quantity }));
    updateItemMutation.mutate({
      itemId: item.id,
      householdId: household.householdId,
      memberId: member.memberId,
      quantity,
    });
  };

  /** DECIMAL-Texte und Dezimalzahlen ohne Verkettung oder Reststellen verändern. */
  const quickAdjustQty = (item: (typeof items)[number], delta: -1 | 1) => {
    const pendingStr = inlineEditQty[item.id];
    const base = pendingStr != null
      ? (parseFloat(pendingStr) || 0)
      : (quickEditQty[item.id] ?? (item.quantity ?? 0));
    saveQuantity(item, adjustQuantityByStep(base, delta));
  };

  /** Texteingabe erst nach erfolgreichem Speichern schließen. */
  const commitInlineQty = (item: (typeof items)[number]) => {
    const raw = inlineEditQty[item.id];
    if (raw == null) return;
    const parsed = parseFloat(raw);
    const newQty = isNaN(parsed) ? Number(item.quantity ?? 0) : Math.max(0, parsed);
    saveQuantity(item, newQty);
  };

  const getCategoryStyle = (color: string) => {
    return {
      backgroundColor: color + '20',
      borderColor: color,
      color: color,
    };
  };

  return (
    <AppLayout>
      <div className="container py-6 max-w-4xl pb-24">
        <PageHeader
          icon={Package}
          iconColor="text-orange-600"
          iconBg="bg-orange-50"
          title={t('inventory:title')}
        />
        <div className="flex items-center gap-2 -mt-4 mb-2">
          <Button onClick={() => setShowAddDialog(true)}>
            <Plus className="h-4 w-4 mr-2" />
            {t('inventory:newItem')}
          </Button>
          {beta.enabled && <Button variant="outline" onClick={() => { if (beta.isCurrent(beta)) setShowBarcodeScanner(true); }}>
            <ScanBarcode className="h-4 w-4 mr-2" />
            {t('inventory:warehouse.scanButton', 'Barcode scannen')}
          </Button>}
        </div>

        {beta.enabled && lowStockItems.length > 0 && (
          <Card className="mb-4 border-amber-400 bg-amber-50/70 dark:border-amber-700 dark:bg-amber-950/20">
            <CardContent className="flex gap-3 p-4">
              <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
              <div className="min-w-0">
                <p className="font-semibold text-amber-900 dark:text-amber-200">{t('inventory:warehouse.lowStockTitle', 'Mindestbestände unterschritten')}</p>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-amber-900/80 dark:text-amber-200/80">
                  {lowStockItems.slice(0, 5).map((entry) => (
                    <button key={entry.stockId} type="button" className="underline underline-offset-2" onClick={() => setLocation(`/inventory/${entry.itemId}`)}>
                      {entry.itemName} · {entry.locationName} ({Number(entry.quantity).toLocaleString(language, { maximumFractionDigits: 3 })}/{Number(entry.minimumStock).toLocaleString(language, { maximumFractionDigits: 3 })}{entry.unitSymbol ? ` ${entry.unitSymbol}` : ""})
                    </button>
                  ))}
                  {lowStockItems.length > 5 && <span>{t('inventory:warehouse.moreWarnings', { count: lowStockItems.length - 5, defaultValue: '+{{count}} weitere' })}</span>}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filter + Management – collapsible */}
        <Card className="mb-4">
          {/* Clickable header to toggle */}
          <button
            type="button"
            className="w-full flex items-center justify-between px-6 py-4 text-left"
            onClick={() => setShowFilter((v) => !v)}
          >
            <span className="flex items-center gap-2 font-semibold text-base">
              <Filter className="h-4 w-4" />
              {t('common:actions.filter')}
              {(filterCategory || filterOwner || filterUnit !== null) && (
                <span className="ml-1 text-xs font-medium px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground">
                  {[filterCategory, filterOwner, filterUnit !== null ? 1 : null].filter(Boolean).length}
                </span>
              )}
            </span>
            {showFilter ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
          </button>

          {showFilter && (
            <>
              <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-0">
                <div>
                  <Label>{t('inventory:fields.category')}</Label>
                  <Select
                    value={filterCategory?.toString() || 'all'}
                    onValueChange={(value) => setFilterCategory(value === 'all' ? null : Number(value))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t('inventory:filter.allCategories', 'Alle Kategorien')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('inventory:filter.allCategories', 'Alle Kategorien')}</SelectItem>
                      {categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id.toString()}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('inventory:fields.owner')}</Label>
                  <Select
                    value={filterOwner?.toString() || 'all'}
                    onValueChange={(value) => setFilterOwner(value === 'all' ? null : value === 'household' ? 0 : Number(value))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t('inventory:filter.allOwners', 'Alle Eigentümer')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('inventory:filter.allOwners', 'Alle Eigentümer')}</SelectItem>
                      <SelectItem value="household">{t('inventory:filter.onlyHousehold', 'Nur Haushalt')}</SelectItem>
                      {members.map((m) => (
                        <SelectItem key={m.id} value={m.id.toString()}>
                          {m.memberName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('inventory:filter.unit', 'Einheit')}</Label>
                  <Select
                    value={filterUnit === null ? 'all' : filterUnit === -1 ? 'none' : filterUnit.toString()}
                    onValueChange={(value) => {
                      if (value === 'all') setFilterUnit(null);
                      else if (value === 'none') setFilterUnit(-1);
                      else setFilterUnit(Number(value));
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t('inventory:filter.allUnits', 'Alle Einheiten')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('inventory:filter.allUnits', 'Alle Einheiten')}</SelectItem>
                      <SelectItem value="none">{t('inventory:filter.noUnit', 'Ohne Einheit')}</SelectItem>
                      {units.map((u) => (
                        <SelectItem key={u.id} value={u.id.toString()}>
                          {u.name}{u.symbol ? ` (${u.symbol})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
              {/* Management buttons – stacked, both left-aligned, auto-width */}
              <div className="px-6 pb-4 flex flex-col items-start gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCategoryDialog(true)}
                  className="gap-1.5"
                >
                  <FolderPlus className="h-4 w-4" />
                  {t('inventory:categories.manage', 'Kategorien verwalten')}
                </Button>
                {household && (
                  <ManageUnitsDialog householdId={household.householdId} />
                )}
              </div>
            </>
          )}
        </Card>

        {/* Toolbar above item list: count + image toggle */}
        {!isLoading && filteredItems.length > 0 && (
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">
              {filteredItems.length} {t('inventory:messages.itemCount', 'Artikel')}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowImages((v) => !v)}
              className="gap-1.5"
            >
              {showImages ? <ImageOff className="h-4 w-4" /> : <Image className="h-4 w-4" />}
              <span className="hidden sm:inline">
                {showImages ? t('inventory:filter.hideImages', 'Ohne Bilder') : t('inventory:filter.showImages', 'Mit Bildern')}
              </span>
            </Button>
          </div>
        )}

        {/* Item List */}
        {isLoading ? (
          <p>{t('common:status.loading', 'Lade Inventar...')}</p>
        ) : filteredItems.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">
            {t('inventory:messages.noItems', 'Keine Artikel gefunden.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map((item) => {
              const unit = units.find((u: UnitOption) => u.id === item.unitId);
              const displayQty = quickEditQty[item.id] ?? item.quantity;
              const avail = (allAvailability as Record<number, any>)[item.id] ?? null;
              const hasPhoto = normalizePhotoUrls(item.photoUrls).length > 0;
              return (
                <Card key={item.id}>
                  {/* Image area – only shown when showImages=true */}
                  {showImages && (
                    <CardHeader className="p-0 relative">
                      {hasPhoto ? (
                        <img
                          src={normalizePhotoUrls(item.photoUrls)[0].url}
                          alt={item.name}
                          className="w-full h-40 object-cover rounded-t-lg cursor-pointer"
                          onClick={() => setLocation(`/inventory/${item.id}`)}
                        />
                      ) : (
                        <div className="w-full h-40 bg-muted rounded-t-lg flex items-center justify-center cursor-pointer" onClick={() => setLocation(`/inventory/${item.id}`)}>
                          <Package className="h-12 w-12 text-muted-foreground" />
                        </div>
                      )}
                      <div className="absolute top-2 right-2 flex gap-2">
                        <Button variant="ghost" size="icon" className="bg-background/80 hover:bg-background" onClick={() => setLocation(`/inventory/${item.id}?edit=true`)}>
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="bg-background/80 hover:bg-background" onClick={() => handleDeleteItem(item.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardHeader>
                  )}
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold truncate cursor-pointer flex-1" onClick={() => setLocation(`/inventory/${item.id}`)}>{item.name}</h3>
                      {/* Edit/delete buttons when images are hidden */}
                      {!showImages && (
                        <div className="flex gap-1 shrink-0">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setLocation(`/inventory/${item.id}?edit=true`)}>
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDeleteItem(item.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                    {item.categoryId && categories.find(c => c.id === item.categoryId) && (
                      <span
                        className="text-xs font-semibold px-2 py-1 rounded-full border"
                        style={getCategoryStyle(categories.find(c => c.id === item.categoryId)?.color || '#ccc')}
                      >
                        {categories.find(c => c.id === item.categoryId)?.name}
                      </span>
                    )}
                    {item.ownershipType === 'household' ? (
                      <p className="text-xs text-muted-foreground">{t('inventory:fields.ownershipHousehold', 'Eigentum: Haushalt')}</p>
                    ) : (
                      <p className="text-xs font-semibold">{t('inventory:fields.owners', 'Eigentümer:')} <span className="font-normal">{item.owners.map((o: any) => o.memberName).join(', ')}</span></p>
                    )}
                    {/* Quantity row with inline +/- and click-to-edit */}
                    {(displayQty != null || item.unitId != null) && (
                      <div className="flex items-center gap-1 pt-1">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => quickAdjustQty(item, -1)}
                          aria-label={t("units:decrement")}
                          disabled={updateItemMutation.isPending || (displayQty ?? 0) <= 0}
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        {/* Click on the badge to switch to text input */}
                        {inlineEditQty[item.id] != null ? (
                          <input
                            type="number"
                            min="0"
                            step="0.001"
                            aria-label={t("units:quantity")}
                            disabled={updateItemMutation.isPending}
                            autoFocus
                            className="w-16 h-6 text-xs text-center rounded border border-input bg-background px-1 focus:outline-none focus:ring-1 focus:ring-ring"
                            value={inlineEditQty[item.id] ?? ''}
                            onChange={(e) => setInlineEditQty((prev) => ({ ...prev, [item.id]: e.target.value }))}
                            onBlur={() => commitInlineQty(item)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitInlineQty(item);
                              if (e.key === 'Escape') setInlineEditQty((prev) => { const n = { ...prev }; delete n[item.id]; return n; });
                            }}
                          />
                        ) : (
                          <button
                            type="button"
                            className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground min-w-[3rem] justify-center cursor-text hover:bg-muted/80"
                            title={t('inventory:actions.editQuantity', 'Menge direkt eingeben')}
                            disabled={updateItemMutation.isPending}
                            onClick={() => setInlineEditQty((prev) => ({
                              ...prev,
                              [item.id]: String(displayQty ?? ''),
                            }))}
                          >
                            {formatQuantityWithUnit(displayQty, unit)}
                          </button>
                        )}
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => quickAdjustQty(item, 1)}
                          aria-label={t("units:increment")}
                          disabled={updateItemMutation.isPending}
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                    {/* Availability badges (only when item has quantity and active borrows) */}
                    {avail && (avail.currentlyBorrowed > 0 || avail.currentlyReserved > 0) && (
                      <div className="flex flex-wrap gap-1 pt-1 text-xs">
                        {avail.currentlyBorrowed > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-destructive/15 text-destructive font-medium">
                            {avail.currentlyBorrowed} {unit?.symbol ?? t('inventory:quantity.units', 'Stk.')} {t('inventory:availability.borrowed', 'ausgeliehen')}
                          </span>
                        )}
                        {avail.currentlyReserved > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 font-medium">
                            {avail.currentlyReserved} {unit?.symbol ?? t('inventory:quantity.units', 'Stk.')} {t('inventory:availability.reserved', 'reserviert')}
                          </span>
                        )}
                        {avail.availableQuantity !== null && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-500/15 text-green-700 dark:text-green-400 font-medium">
                            {avail.availableQuantity} {unit?.symbol ?? t('inventory:quantity.units', 'Stk.')} {t('inventory:availability.available', 'verfügbar')}
                          </span>
                        )}
                        {/* Borrower names (only if visible) */}
                        {avail.borrowers?.filter((b: any) => b.borrowerName).map((b: any) => (
                          <span key={b.id} className="text-muted-foreground">
                            {b.borrowerName} ({b.status === 'active' ? t('inventory:availability.borrowed', 'ausgeliehen') : t('inventory:availability.reserved', 'reserviert')})
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex gap-2 pt-2">
                      <Button size="sm" onClick={() => setLocation(`/inventory/${item.id}`)}>
                        {t('inventory:actions.borrow', 'Ausleihen')}
                      </Button>
                      {pendingCountMap.has(item.id) && (
                        <Button size="sm" variant="outline" onClick={() => setLocation(`/inventory/${item.id}`)}>
                          {pendingCountMap.get(item.id) || 0} {t('inventory:actions.requests', 'Anfragen')}
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Manage Categories Dialog */}
      <Dialog open={showCategoryDialog} onOpenChange={setShowCategoryDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('inventory:categories.manage', 'Kategorien verwalten')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-64 overflow-y-auto pr-2">
            {categories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-muted">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded-full" style={{ backgroundColor: cat.color }}></div>
                  <span>{cat.name}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" onClick={() => setEditingCategory(cat)}>
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDeleteCategory(cat.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddCategory} className="space-y-4 border-t pt-4">
            <DialogHeader>
              <DialogTitle>{t('inventory:categories.new', 'Neue Kategorie')}</DialogTitle>
            </DialogHeader>
            <div>
              <Label htmlFor="categoryName">{t('inventory:fields.name')}</Label>
              <Input
                id="categoryName"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder={t('inventory:categories.namePlaceholder', 'z.B. Elektronik')}
              />
            </div>
            <div>
              <Label htmlFor="categoryColor">{t('common:labels.color')}</Label>
              <Input
                id="categoryColor"
                type="color"
                value={newCategoryColor}
                onChange={(e) => setNewCategoryColor(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowCategoryDialog(false)}>
                {t('common:actions.cancel')}
              </Button>
              <Button type="submit">{t('common:actions.add')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Category Dialog */}
      <Dialog open={!!editingCategory} onOpenChange={(open) => !open && setEditingCategory(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('inventory:categories.edit', 'Kategorie bearbeiten')}</DialogTitle>
          </DialogHeader>
          {editingCategory && (
            <form onSubmit={handleUpdateCategory} className="space-y-4">
              <div>
                <Label htmlFor="editCategoryName">{t('inventory:fields.name')}</Label>
                <Input
                  id="editCategoryName"
                  value={editingCategory.name}
                  onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="editCategoryColor">{t('common:labels.color')}</Label>
                <Input
                  id="editCategoryColor"
                  type="color"
                  value={editingCategory.color}
                  onChange={(e) => setEditingCategory({ ...editingCategory, color: e.target.value })}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditingCategory(null)}>
                  {t('common:actions.cancel')}
                </Button>
                <Button type="submit">{t('common:actions.save')}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Item Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('inventory:newItem')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddItem} className="space-y-4">
            <div>
              <Label htmlFor="itemName">{t('inventory:fields.name')} *</Label>
              <Input
                id="itemName"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder={t('inventory:fields.namePlaceholder', 'z.B. Laptop')}
                required
              />
            </div>

            <div>
              <Label htmlFor="itemDetails">{t('inventory:fields.details')}</Label>
              <Input
                id="itemDetails"
                value={newItemDetails}
                onChange={(e) => setNewItemDetails(e.target.value)}
                placeholder={t('inventory:fields.detailsPlaceholder', 'z.B. MacBook Pro 2023')}
              />
            </div>

            <div>
              <Label htmlFor="itemCategory">{t('inventory:fields.category')} *</Label>
              <Select
                value={newItemCategoryId?.toString() || ""}
                onValueChange={(value) => setNewItemCategoryId(Number(value))}
              >
                <SelectTrigger id="itemCategory">
                  <SelectValue placeholder={t('inventory:fields.selectCategory', 'Kategorie wählen')} />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id.toString()}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>{t('inventory:fields.quantity', 'Menge (optional)')}</Label>
              <QuantityInput
                value={newItemQuantity}
                onChange={setNewItemQuantity}
                units={units ?? []}
                unitId={newItemUnitId}
                onUnitChange={setNewItemUnitId}
                showUnitSelector={true}
              />
            </div>

            <div>
              <Label>{t('inventory:fields.photos', 'Fotos (max. 5)')}</Label>
              <div className="space-y-2">
                {newItemPhotos.map((photo, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <img src={photo.url} alt={photo.filename} className="w-16 h-16 object-cover rounded" />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemovePhoto(index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {newItemPhotos.length < 5 && (
                  <div>
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      disabled={uploadingPhoto}
                    />
                    {uploadingPhoto && <p className="text-sm text-muted-foreground mt-1">{t('common:status.uploading', 'Lädt hoch...')}</p>}
                  </div>
                )}
              </div>
            </div>

            <div>
              <Label>{t('inventory:fields.ownership', 'Eigentum')} *</Label>
              <Select
                value={newItemOwnershipType}
                onValueChange={(value: "personal" | "household") => {
                  setNewItemOwnershipType(value);
                  if (value === 'household') {
                    setNewItemOwnerIds([]);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="household">{t('inventory:fields.ownershipHousehold', 'Haushaltseigentum')}</SelectItem>
                  <SelectItem value="personal">{t('inventory:fields.ownershipPersonal', 'Persönliches Eigentum')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {newItemOwnershipType === 'personal' && (
              <div>
                <Label>{t('inventory:fields.selectOwners', 'Eigentümer auswählen')} *</Label>
                <div className="space-y-2 mt-2">
                  {members.map((m) => (
                    <div key={m.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id={`owner-${m.id}`}
                        checked={newItemOwnerIds.includes(m.id)}
                        onChange={() => handleToggleOwner(m.id)}
                        className="rounded"
                      />
                      <Label htmlFor={`owner-${m.id}`} className="cursor-pointer">
                        {m.memberName}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowAddDialog(false)}>
                {t('common:actions.cancel')}
              </Button>
              <Button type="submit">{t('common:actions.add')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {beta.enabled && <BarcodeScannerDialog
        open={showBarcodeScanner}
        onOpenChange={(open) => { if (!open) barcodeScope.cancel(); setShowBarcodeScanner(open); }}
        onDetected={handleBarcodeDetected}
      />}

      <BottomNav />
    </AppLayout>
  );
}
