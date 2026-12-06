import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useLocation } from "wouter";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Calendar, User, Repeat, Users, Edit, X, Check, History as HistoryIcon, ImageIcon, CheckCircle2, Target, Bell, RotateCcw, FileText, Plus, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, ArrowUp, ArrowDown, ArrowLeft, SkipForward, Trash2, Star, Variable, ClipboardPenLine } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useCompatAuth } from "@/hooks/useCompatAuth";
import { toast } from "sonner";
import { format } from "date-fns";
import { getDateFnsLocaleSync } from "@/lib/i18n";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState as useStateForTabs } from "react";
import { CompleteTaskDialog } from "@/components/CompleteTaskDialog";
import { MilestoneDialog } from "@/components/MilestoneDialog";
import { ReminderDialog } from "@/components/ReminderDialog";
import { RotationScheduleTable, type ScheduleOccurrence } from "./RotationScheduleTable";
import { UpcomingOccurrencesTable } from "./UpcomingOccurrencesTable";
import { RequiredItemsSection } from "./RequiredItemsSection";
import { SimpleRequiredItemsSection } from "./SimpleRequiredItemsSection";
import { PhotoViewer } from "@/components/PhotoViewer";
import { PDFViewer } from "@/components/PDFViewer";
import { useTranslation } from "react-i18next";
import { DatePickerInput } from "@/components/DatePickerInput";
import { TaskCategorySelector } from "@/components/TaskCategorySelector";
import { getTaskCategoryIds, haveSameTaskCategoryIds, normalizeTaskCategoryIds } from "../../../shared/taskCategories";
import { getStableProposalChanges } from "../../../shared/taskProposalFields";
import { getWordDiff } from "../../../shared/textDiff";
import { buildProposalDisplayEntries, recurrenceProposalFields } from "../../../shared/taskProposalDisplay";
import { canDirectlyManageTask, canReviewTaskProposal } from "../../../shared/taskPermissions";
import { ProjectVarText } from "@/components/ProjectVarText";
import { TaskVariableInputDialog } from "@/components/TaskVariableInputDialog";
import { isProjectRuntimeInputVariable } from "../../../shared/projectVariableAvailability";
import { formatActivityAction, formatTaskHistoryValue, getHistoryChangeValue } from "@/lib/activityHistoryDisplay";
import {
  getFollowupClosure,
  getPrerequisiteClosure,
  wouldCreatePrerequisiteCycle,
  type TaskDependencyEdge,
} from "../../../shared/taskDependencies";

interface Task {
  id: number;
  name: string;
  description?: string | null;
  monthlyRecurrenceMode?: "same_date" | "same_weekday" | null;
  monthlyWeekday?: number | null;
  monthlyOccurrence?: number | null;
  assignedTo?: number[] | null; // Array of member IDs
  dueDate?: string | Date | null;
  enableRepeat?: boolean | null;
  repeatInterval?: number | null;
  repeatUnit?: string | null;
  enableRotation?: boolean | null;
  requiredPersons?: number | null;
  projectIds?: number[] | null;
  completed?: boolean;
  isCompleted?: boolean;
  createdBy?: number | null;
  createdAt?: string | Date | null;
  frequency?: string | null;
  customFrequencyDays?: number | null;
  householdId?: number | null;
  householdName?: string | null;
  sharedHouseholdNames?: string | null;
  isSharedWithUs?: boolean | null;
  nonResponsiblePermission?: "full" | "milestones_reminders" | "view_only" | null;
  durationDays?: number | null;
  durationMinutes?: number | null;
  variableInputNames?: string[] | null;
}

interface Member {
  memberId: number;
  memberName: string;
}

interface TaskDetailDialogProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: Member[];
  onTaskUpdated?: (updatedTask: Task) => void;
  onNavigateToTask?: (taskId: number) => void;
  taskList?: Task[]; // Full list of tasks for navigation
  currentTaskIndex?: number; // Current task index in the list
  onNavigatePrevious?: () => void; // Navigate to previous task
  onNavigateNext?: () => void; // Navigate to next task
}

export function TaskDetailDialog({ task, open, onOpenChange, members, onTaskUpdated, onNavigateToTask, taskList, currentTaskIndex, onNavigatePrevious, onNavigateNext }: TaskDetailDialogProps) {
  const [, setLocation] = useLocation();
  const { t, i18n } = useTranslation(["tasks", "common"]);
  const dateFnsLocale = getDateFnsLocaleSync(i18n.language);
  const { household, member } = useCompatAuth();
  const utils = trpc.useUtils();
  const [isEditing, setIsEditing] = useState(false);
  const [activeTab, setActiveTab] = useState("details");
  const [showProjectVariablesDialog, setShowProjectVariablesDialog] = useState(false);
  const [showTaskVariableInputDialog, setShowTaskVariableInputDialog] = useState(false);
  const [taskProjectVariableValues, setTaskProjectVariableValues] = useState<Record<string, string>>({});
  
  // Action dialog states
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);
  // Standalone special occurrence dialog (independent of enableRotation)
  const [showSpecialOccurrenceDialog, setShowSpecialOccurrenceDialog] = useState(false);
  const [specialOccurrenceName, setSpecialOccurrenceName] = useState("");
  const [specialOccurrenceDate, setSpecialOccurrenceDate] = useState<Date | undefined>(undefined);
  const [showMilestoneDialog, setShowMilestoneDialog] = useState(false);
  const [showReminderDialog, setShowReminderDialog] = useState(false);
  const [showShoppingItemDetail, setShowShoppingItemDetail] = useState(false);
  const [selectedShoppingItem, setSelectedShoppingItem] = useState<any>(null);
  
  // Viewer states
  const [showPhotoViewer, setShowPhotoViewer] = useState(false);
  const [viewerPhotos, setViewerPhotos] = useState<{url: string, filename: string}[]>([]);
  const [viewerPhotoIndex, setViewerPhotoIndex] = useState(0);
  const [showPDFViewer, setShowPDFViewer] = useState(false);
  const [viewerPDF, setViewerPDF] = useState<{url: string, filename: string} | null>(null);
  
  // Load task history
  const { data: taskHistory = [] } = trpc.activities.getByTaskId.useQuery(
    { taskId: task?.id ?? 0, householdId: household?.householdId ?? 0 },
    { enabled: !!task?.id && !!household && open && activeTab === "history" }
  );

  const [commentDraft, setCommentDraft] = useState("");
  const [isProposingChange, setIsProposingChange] = useState(false);
  const [isProposalEditing, setIsProposalEditing] = useState(false);
  const [proposalName, setProposalName] = useState("");
  const [proposalDescription, setProposalDescription] = useState("");
  const [proposalNote, setProposalNote] = useState("");
  const [editorResetKey, setEditorResetKey] = useState(0);
  const { data: taskComments = [] } = trpc.tasks.listTaskComments.useQuery(
    { householdId: household?.householdId ?? 0, taskId: task?.id ?? 0 },
    { enabled: !!task?.id && !!household?.householdId && open },
  );
  const addTaskCommentMutation = trpc.tasks.addTaskComment.useMutation({
    onSuccess: () => {
      setCommentDraft("");
      if (task?.id && household?.householdId) {
        utils.tasks.listTaskComments.invalidate({ householdId: household.householdId, taskId: task.id });
        utils.notifications.getUnreadCount.invalidate({ householdId: household.householdId, memberId: member?.memberId ?? 0 });
      }
    },
    onError: () => toast.error(t("messages.genericError", "Kommentar konnte nicht gespeichert werden")),
  });
  const hasDirectPermission = canDirectlyManageTask(task?.assignedTo, member?.memberId ?? 0);
  const canReviewProposals = canReviewTaskProposal(task?.assignedTo, member?.memberId ?? 0);
  const { data: taskChangeProposals = [] } = trpc.tasks.listTaskChangeProposals.useQuery(
    { householdId: household?.householdId ?? 0, taskId: task?.id ?? 0 },
    { enabled: !!task?.id && !!household?.householdId && open },
  );
  const { data: householdCategories = [] } = trpc.shopping.listCategories.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household?.householdId && open },
  );
  const proposeTaskChangeMutation = trpc.tasks.proposeTaskChange.useMutation({
    onSuccess: () => {
      setIsProposingChange(false);
      setIsProposalEditing(false);
      setIsEditing(false);
      setProposalNote("");
      setProposalName("");
      setProposalDescription("");
      setEditorResetKey((current) => current + 1);
      if (task?.id && household?.householdId) {
        utils.tasks.listTaskChangeProposals.invalidate({ householdId: household.householdId, taskId: task.id });
        utils.activities.getByTaskId.invalidate({ householdId: household.householdId, taskId: task.id });
      }
      toast.success(t("dialog.proposalSent", "Änderungsvorschlag gesendet"));
    },
    onError: () => toast.error(t("messages.genericError", "Änderungsvorschlag konnte nicht gespeichert werden")),
  });
  const reviewTaskChangeProposalMutation = trpc.tasks.reviewTaskChangeProposal.useMutation({
    onSuccess: async () => {
      if (task?.id && household?.householdId) {
        await Promise.all([
          utils.tasks.listTaskChangeProposals.invalidate({ householdId: household.householdId, taskId: task.id }),
          utils.tasks.list.invalidate({ householdId: household.householdId }),
          utils.tasks.getTaskCategories.invalidate({ taskId: task.id }),
          utils.tasks.getRotationSchedule.invalidate({ taskId: task.id }),
          utils.tasks.getRotationExclusions.invalidate({ taskId: task.id }),
          utils.tasks.getSharedHouseholds.invalidate({ taskId: task.id }),
          utils.projects.getTaskDependencies.invalidate({ taskId: task.id }),
          utils.projects.getDependencies.invalidate({ taskId: task.id, householdId: household.householdId }),
          utils.projects.getAllDependencies.invalidate({ householdId: household.householdId }),
          utils.activities.getByTaskId.invalidate({ householdId: household.householdId, taskId: task.id }),
        ]);
        const refreshedTasks = await utils.tasks.list.fetch({ householdId: household.householdId });
        const updatedTask = refreshedTasks.find((candidate) => candidate.id === task.id);
        if (updatedTask && onTaskUpdated) onTaskUpdated(updatedTask);
      }
      setEditorResetKey((current) => current + 1);
      toast.success(t("dialog.proposalReviewed", "Änderungsvorschlag entschieden"));
    },
    onError: () => toast.error(t("messages.genericError", "Änderungsvorschlag konnte nicht entschieden werden")),
  });
  const withdrawTaskChangeProposalMutation = trpc.tasks.withdrawTaskChangeProposal.useMutation({
    onSuccess: () => {
      if (task?.id && household?.householdId) {
        utils.tasks.listTaskChangeProposals.invalidate({ householdId: household.householdId, taskId: task.id });
        utils.activities.getByTaskId.invalidate({ householdId: household.householdId, taskId: task.id });
      }
      toast.success(t("dialog.proposalWithdrawn", "Änderungsvorschlag zurückgezogen"));
    },
    onError: () => toast.error(t("messages.genericError", "Änderungsvorschlag konnte nicht zurückgezogen werden")),
  });
  
  // Sub-tab state for history tab
  const [historySubTab, setHistorySubTab] = useState<"activities" | "past_appointments">("activities");
  // Expanded entries in past_appointments tab
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Set<number>>(new Set());
  const toggleHistoryExpand = (id: number) => setExpandedHistoryIds(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });

  // Restore skipped date mutation
  const restoreSkippedMutation = trpc.tasks.restoreSkippedDate.useMutation({
    onSuccess: () => {
      utils.activities.getByTaskId.invalidate({ taskId: task?.id ?? 0, householdId: household?.householdId ?? 0 });
      utils.tasks.list.invalidate();
      toast.success("Termin wiederhergestellt");
    },
    onError: () => toast.error("Fehler beim Wiederherstellen"),
  });
  
  // Delete activity mutation
  const deleteActivityMutation = trpc.activities.deleteById.useMutation({
    onSuccess: () => {
      utils.activities.getByTaskId.invalidate({ taskId: task?.id ?? 0, householdId: household?.householdId ?? 0 });
      toast.success("Eintrag gelöscht");
    },
    onError: () => toast.error("Fehler beim Löschen"),
  });
  
  // Project state (must be declared before queries that use it)
  const [isProjectTask, setIsProjectTask] = useState(false);
  const [selectedProjectIds, setSelectedProjectIds] = useState<number[]>([]);
  const [selectedTaskPhaseId, setSelectedTaskPhaseId] = useState("unphased");
  const [selectedVariableInputNames, setSelectedVariableInputNames] = useState<string[]>([]);
  const [prerequisites, setPrerequisites] = useState<number[]>([]);
  const [followups, setFollowups] = useState<number[]>([]);
  const [prerequisitesTouched, setPrerequisitesTouched] = useState(false);
  const [followupsTouched, setFollowupsTouched] = useState(false);
  
  // Neighborhood sharing state
  const [enableSharing, setEnableSharing] = useState(false);
  const [selectedSharedHouseholds, setSelectedSharedHouseholds] = useState<number[]>([]);
  const [nonResponsiblePermission, setNonResponsiblePermission] = useState<"full" | "milestones_reminders" | "view_only">("full");
  
  // Load projects
  const { data: projects = [] } = trpc.projects.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open }
  );
  const activeVariableProjectIds = isEditing ? selectedProjectIds : (task?.projectIds ?? []);
  const { data: projectGroupingData = {} } = trpc.planProjects.getTaskGroupingData.useQuery(
    { projectIds: activeVariableProjectIds },
    { enabled: Boolean(activeVariableProjectIds.length) && open },
  );
  const primaryProjectId = isEditing ? selectedProjectIds[0] : task?.projectIds?.[0];
  const primaryProjectGrouping = primaryProjectId ? (projectGroupingData as Record<number, any>)[primaryProjectId] : undefined;
  const selectableProjectPhases = Array.isArray(primaryProjectGrouping?.phases) ? primaryProjectGrouping.phases : [];
  const { data: projectVariables = {} } = trpc.planProjects.getVariablesForProjects.useQuery(
    { projectIds: activeVariableProjectIds },
    { enabled: Boolean(activeVariableProjectIds.length) && open }
  );
  const selectableProjectVariables = activeVariableProjectIds
    .flatMap((projectId) => projectVariables[projectId] ?? [])
    .filter((variable: any) => isProjectRuntimeInputVariable(variable));
  const taskProjectId = task?.projectIds?.[0];
  const { data: taskProjectData } = trpc.planProjects.getWithPlanData.useQuery(
    { projectId: taskProjectId ?? 0 },
    { enabled: Boolean(taskProjectId) && open && showProjectVariablesDialog },
  );
  const updateTaskProjectVariablesMutation = trpc.planProjects.updatePlanData.useMutation({
    onSuccess: () => {
      if (taskProjectId) {
        utils.planProjects.getWithPlanData.invalidate({ projectId: taskProjectId });
        utils.planProjects.getVariablesForProjects.invalidate({ projectIds: task?.projectIds ?? [] });
      }
      setShowProjectVariablesDialog(false);
      toast.success(t("plankiste:project.varsSaved", "Variablen gespeichert"));
    },
  });
  useEffect(() => {
    if (!showProjectVariablesDialog || !taskProjectData) return;
    setTaskProjectVariableValues(Object.fromEntries(
      ((taskProjectData.planVariables ?? []) as any[]).map((variable) => [variable.name, variable.value ?? ""]),
    ));
  }, [showProjectVariablesDialog, taskProjectData]);

  const { data: sharedHouseholds = [] } = trpc.tasks.getSharedHouseholds.useQuery(
    { taskId: task?.id ?? 0 },
    { enabled: !!task && open }
  );
  
  // Load connected households for sharing
  // Load own household members
  const { data: ownMembers = [] } = trpc.household.getHouseholdMembers.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open }
  );
  
  const { data: connectedHouseholds = [] } = trpc.neighborhood.getConnectedHouseholds.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open && isEditing }
  );
  
  // Load members from connected households when sharing is enabled
  const { data: connectedMembers = [] } = trpc.neighborhood.getConnectedMembers.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open && isEditing && enableSharing }
  );
  
  // Load available tasks for dependencies
  const { data: allAvailableTasks = [] } = trpc.projects.getAvailableTasks.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open }
  );
  
  // Exclude current task from available tasks (can't depend on itself)
  const availableTasks = allAvailableTasks.filter((t: any) => t.id !== task?.id);
  
  // Load task dependencies
  const { data: taskDependencies } = trpc.projects.getTaskDependencies.useQuery(
    { taskId: task?.id ?? 0 },
    { enabled: !!task?.id && open }
  );

  const { data: allDependencies = [] } = trpc.projects.getAllDependencies.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && open && !!task?.id && isProjectTask },
  );

  const dependencyGraph = useMemo<TaskDependencyEdge[]>(() => {
    if (!task?.id) return [];
    const remainingDependencies = (allDependencies as TaskDependencyEdge[]).filter(
      (dependency) => dependency.taskId !== task.id && dependency.dependsOnTaskId !== task.id,
    );
    const draftDependencies: TaskDependencyEdge[] = [
      ...prerequisites.map((dependsOnTaskId) => ({ taskId: task.id, dependsOnTaskId, dependencyType: "prerequisite" as const })),
      ...followups.map((dependsOnTaskId) => ({ taskId: task.id, dependsOnTaskId, dependencyType: "followup" as const })),
    ];
    return [...remainingDependencies, ...draftDependencies];
  }, [allDependencies, task?.id, prerequisites, followups]);

  const transitivePrerequisites = useMemo(
    () => task?.id ? getPrerequisiteClosure(task.id, dependencyGraph) : new Set<number>(),
    [task?.id, dependencyGraph],
  );
  const transitiveFollowups = useMemo(
    () => task?.id ? getFollowupClosure(task.id, dependencyGraph) : new Set<number>(),
    [task?.id, dependencyGraph],
  );
  
  // Load rotation schedule
  const { data: rotationScheduleData } = trpc.tasks.getRotationSchedule.useQuery(
    { taskId: task?.id ?? 0 },
    { enabled: !!task?.id && open }
  );
  const { data: rotationExclusionData } = trpc.tasks.getRotationExclusions.useQuery(
    { taskId: task?.id ?? 0 },
    { enabled: !!task?.id && open && isEditing },
  );
  
  // Load task occurrence items
  const { data: taskOccurrenceItemsData } = trpc.taskOccurrenceItems.getTaskOccurrenceItems.useQuery(
    { taskId: task?.id ?? 0 },
    { enabled: !!task?.id && open }
  );
  
  // Load linked shopping items
  const { data: linkedShoppingItems = [] } = trpc.shopping.getLinkedItems.useQuery(
    { taskId: task?.id ?? 0 },
    { enabled: !!task?.id && open }
  );
  
  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState<number | null>(null);
  const [selectedAssignees, setSelectedAssignees] = useState<number[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [categoryIdsTouched, setCategoryIdsTouched] = useState(false);

  const toggleAssignee = (memberId: number) => {
    setSelectedAssignees(prev =>
      prev.includes(memberId)
        ? prev.filter(id => id !== memberId)
        : [...prev, memberId]
    );
  };
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [durationTime, setDurationTime] = useState("00:00"); // HH:MM format
  const [durationDays, setDurationDays] = useState("");
  const [frequency, setFrequency] = useState<"once" | "daily" | "weekly" | "monthly" | "custom">("once");
  const [customFrequencyDays, setCustomFrequencyDays] = useState(1);
  const [repeatMode, setRepeatMode] = useState<"none" | "irregular" | "regular">("none");
  const [repeatInterval, setRepeatInterval] = useState("1");
  const [repeatUnit, setRepeatUnit] = useState<"days" | "weeks" | "months" | "irregular">("weeks");
  const [monthlyRecurrenceMode, setMonthlyRecurrenceMode] = useState<"same_date" | "same_weekday">("same_date");
  const [monthlyWeekday, setMonthlyWeekday] = useState<number>(1); // 0-6 (Sunday-Saturday), default to Monday
  const [monthlyOccurrence, setMonthlyOccurrence] = useState<number>(1); // 1-5 (1st, 2nd, 3rd, 4th, last)
  const [enableRotation, setEnableRotation] = useState(false);
  const [requiredPersons, setRequiredPersons] = useState(1);
  const [excludedMembers, setExcludedMembers] = useState<number[]>([]);
  const [excludedMembersTouched, setExcludedMembersTouched] = useState(false);

  useEffect(() => {
    const incoming = (rotationExclusionData || []).map((entry) => entry.memberId).sort((left, right) => left - right);
    if (isEditing && !haveSameTaskCategoryIds([...excludedMembers].sort((left, right) => left - right), incoming)) {
      setExcludedMembers(incoming);
    }
  }, [rotationExclusionData, isEditing, excludedMembers]);
  const [rotationSchedule, setRotationSchedule] = useState<ScheduleOccurrence[]>([]);
  const [rotationScheduleTouched, setRotationScheduleTouched] = useState(false);
  const [isRotationPlanExpanded, setIsRotationPlanExpanded] = useState(true); // Default: expanded

  const { data: existingTaskCategories } = trpc.tasks.getTaskCategories.useQuery(
    { taskId: task?.id ?? 0 },
    { enabled: !!task?.id && open },
  );
  const loadedCategoryIds = useMemo(
    () => getTaskCategoryIds(existingTaskCategories ?? []),
    [existingTaskCategories],
  );

  useEffect(() => {
    if (task && open) {
      setSelectedCategoryIds((currentIds) => {
        return haveSameTaskCategoryIds(currentIds, loadedCategoryIds) ? currentIds : loadedCategoryIds;
      });
    }
  }, [task?.id, open, loadedCategoryIds, editorResetKey]);
  const [isDurationExpanded, setIsDurationExpanded] = useState(false); // Default: collapsed
  const [isRepeatExpanded, setIsRepeatExpanded] = useState(false); // Default: collapsed
  const [isUpcomingTermineExpanded, setIsUpcomingTermineExpanded] = useState(true); // Default: expanded
  const [isTerminePlanenExpanded, setIsTerminePlanenExpanded] = useState(false); // Default: collapsed
  const [isExemptExpanded, setIsExemptExpanded] = useState(false); // Default: collapsed
  
  // Ref to hold the function that opens the special occurrence dialog in RotationScheduleTable
  const openSpecialDialogFnRef = useRef<(() => void) | null>(null);
  const pendingOpenSpecialDialogRef = useRef(false);
  // Called by RotationScheduleTable when it mounts and registers its open function.
  // If a pending open request exists (button was clicked before mount), execute it immediately.
  const handleOpenSpecialDialogCallback = useCallback((openFn: () => void) => {
    openSpecialDialogFnRef.current = openFn;
    if (pendingOpenSpecialDialogRef.current) {
      pendingOpenSpecialDialogRef.current = false;
      openFn();
    }
  }, []);

  // Warn-dialog state: dueDate lands on a skipped date
  const [skippedDateWarnOpen, setSkippedDateWarnOpen] = useState(false);
  const [proposalToWithdraw, setProposalToWithdraw] = useState<number | null>(null);
  const [pendingSaveData, setPendingSaveData] = useState<null | (() => Promise<void>)>(null);
  // Info shown in the skip-save warning dialog
  const [skipSaveInfo, setSkipSaveInfo] = useState<{ skippedDate: string; nextDate: string | null } | null>(null);
  // Skip-chain warning before completing a recurring task
  const [skipCompleteWarnOpen, setSkipCompleteWarnOpen] = useState(false);
  const [skipCompleteInfo, setSkipCompleteInfo] = useState<{ skippedCount: number; nextDate: string | null; skippedOccurrenceDates: string[] } | null>(null);

  // Wrap setRotationSchedule in useCallback to prevent infinite re-renders in RotationScheduleTable
  // Memoize availableMembers to prevent infinite re-renders in RotationScheduleTable
  const availableMembers = useMemo(() => 
    ownMembers.map(m => ({ memberId: m.id, memberName: m.memberName })),
    [ownMembers]
  );

  // Memoize dueDateObject to prevent new Date() on every render
  const dueDateObject = useMemo(() => 
    dueDate ? new Date(dueDate) : null,
    [dueDate]
  );

  // Helper function to calculate date for an occurrence
  const calculateOccurrenceDate = useCallback((occurrenceNumber: number): Date | undefined => {
    if (!dueDateObject || repeatUnit === "irregular") return undefined;
    
    const baseDate = dueDateObject;
    const interval = parseInt(repeatInterval) || 1;
    const occNum = occurrenceNumber - 1; // 0-indexed for calculation
    
    let calculatedDate: Date | undefined = undefined;
    
    if (repeatUnit === "days") {
      calculatedDate = new Date(baseDate);
      calculatedDate.setDate(baseDate.getDate() + (interval * occNum));
    } else if (repeatUnit === "weeks") {
      calculatedDate = new Date(baseDate);
      calculatedDate.setDate(baseDate.getDate() + (interval * 7 * occNum));
    } else if (repeatUnit === "months") {
      if (monthlyRecurrenceMode === "same_weekday") {
        // First occurrence always uses the exact due date
        if (occNum === 0) {
          calculatedDate = new Date(baseDate);
        } else {
          // Calculate based on user-selected weekday occurrence (e.g., "3rd Monday")
          const targetMonth = baseDate.getMonth() + (interval * occNum);
          const targetYear = baseDate.getFullYear() + Math.floor(targetMonth / 12);
          const normalizedMonth = targetMonth % 12;
          
          // Use stored monthlyWeekday and monthlyOccurrence values
          const weekday = monthlyWeekday ?? baseDate.getDay();
          const occurrence = monthlyOccurrence ?? Math.ceil(baseDate.getDate() / 7);
          
          // Find the Nth occurrence of the weekday in target month
          calculatedDate = new Date(targetYear, normalizedMonth, 1);
          let count = 0;
          
          while (calculatedDate.getMonth() === normalizedMonth) {
            if (calculatedDate.getDay() === weekday) {
              count++;
              if (count === occurrence) {
                break;
              }
            }
            calculatedDate.setDate(calculatedDate.getDate() + 1);
          }
          
          // If we couldn't find the occurrence (e.g., 5th Monday doesn't exist), use last occurrence
          if (calculatedDate.getMonth() !== normalizedMonth) {
            calculatedDate.setDate(calculatedDate.getDate() - 7);
          }
        }
      } else {
        // Same date mode
        calculatedDate = new Date(baseDate);
        calculatedDate.setMonth(baseDate.getMonth() + (interval * occNum));
      }
    }
    
    return calculatedDate;
  }, [dueDateObject, repeatUnit, repeatInterval, monthlyRecurrenceMode, monthlyWeekday, monthlyOccurrence]);

  // Memoize handleRotationScheduleChange to prevent function recreation on every render
  const handleRotationScheduleChange = useCallback((schedule: ScheduleOccurrence[]) => {
    setRotationScheduleTouched(true);
    // For irregular appointments: don't sort or renumber, just update the schedule as-is
    if (repeatUnit === 'irregular') {
      setRotationSchedule(schedule);
      // Sync dueDate with the first occurrence's specialDate
      const firstOcc = schedule.find(occ => !occ.isSpecial && occ.occurrenceNumber === 1);
      if (firstOcc?.specialDate) {
        const d = new Date(firstOcc.specialDate);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        setDueDate(dateStr);
      }
      return;
    }
    
    // For regular appointments: sort by date and renumber
    // Calculate dates for sorting (special occurrences use specialDate, regular ones calculate from occurrence number)
    const withCalculatedDates = schedule.map(occ => {
      const calculatedDate = occ.isSpecial ? undefined : calculateOccurrenceDate(occ.occurrenceNumber);
      return { ...occ, _tempCalculatedDate: calculatedDate };
    });
    
    // Sort by date (use specialDate for special, _tempCalculatedDate for regular)
    const sorted = [...withCalculatedDates].sort((a, b) => {
      const dateA = a.isSpecial ? a.specialDate : a._tempCalculatedDate;
      const dateB = b.isSpecial ? b.specialDate : b._tempCalculatedDate;
      if (!dateA && !dateB) return 0;
      if (!dateA) return 1;
      if (!dateB) return -1;
      return new Date(dateA).getTime() - new Date(dateB).getTime();
    });
    
    // Renumber: Regular occurrences get 1, 2, 3..., Special occurrences get 1000, 1001, 1002...
    let regularCount = 1;
    let specialCount = 1000;
    const renumbered = sorted.map(occ => {
      // Remove temp field
      const { _tempCalculatedDate, ...occWithoutTemp } = occ as any;
      
      if (occ.isSpecial) {
        // Special occurrences: high numbers, keep specialDate
        return {
          ...occWithoutTemp,
          occurrenceNumber: specialCount++,
        };
      } else {
        // Regular occurrences: sequential numbers
        return {
          ...occWithoutTemp,
          occurrenceNumber: regularCount++,
        };
      }
    });
    
    setRotationSchedule(renumbered);
  }, [calculateOccurrenceDate, repeatUnit]);

  // Auto-fill monthlyWeekday and monthlyOccurrence from dueDate when switching to same_weekday mode
  useEffect(() => {
    if (monthlyRecurrenceMode === "same_weekday" && dueDateObject) {
      // Only auto-fill if values haven't been manually set (still at defaults)
      const weekday = dueDateObject.getDay();
      const occurrence = Math.ceil(dueDateObject.getDate() / 7);
      
      // Update the values to match the dueDate
      setMonthlyWeekday(weekday);
      setMonthlyOccurrence(occurrence);
    }
  }, [monthlyRecurrenceMode, dueDateObject]);

  // Reset edit mode when dialog closes
  useEffect(() => {
    if (!open) {
      setIsEditing(false);
    }
  }, [open]);
  
  // Load task data when dialog opens or task changes
  useEffect(() => {
    if (task && open) {
      setCategoryIdsTouched(false);
      setExcludedMembersTouched(false);
      setRotationScheduleTouched(false);
      setPrerequisitesTouched(false);
      setFollowupsTouched(false);
      setName(task.name || "");
      setDescription(task.description || "");
      const assigneeArr = Array.isArray(task.assignedTo) ? task.assignedTo : (task.assignedTo ? (typeof task.assignedTo === 'string' ? (() => { try { const p = JSON.parse(task.assignedTo); return Array.isArray(p) ? p : [p]; } catch { return []; } })() : [task.assignedTo]) : []);
      setAssignedTo(assigneeArr.length > 0 ? assigneeArr[0] : null);
      setSelectedAssignees(assigneeArr);
      
      if (task.dueDate) {
        const date = new Date(task.dueDate);
        // Wall-clock strategy: DB stores time as entered by user.
        // normalizeDatetimeFromRawSQL returns new Date(str) WITHOUT 'Z',
        // so getHours() returns the correct wall-clock time (same as displayed).
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        setDueDate(`${year}-${month}-${day}`);
        setDueTime(`${hours}:${minutes}`);
      } else {
        setDueDate("");
        setDueTime("");
      }
      
      // Load duration
      setDurationDays(task.durationDays && task.durationDays > 0 ? String(task.durationDays) : "");
      const minutes = task.durationMinutes || 0;
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      setDurationTime(`${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`);
      
      // Map task data to repeat mode
      // Primary source of truth: repeatUnit (null = no repeat, set = has repeat)
      // Fallback: enableRepeat flag for legacy data
      const hasRepeat = Boolean(task.repeatUnit) || Boolean(task.enableRepeat);
      if (!hasRepeat) {
        setRepeatMode("none");
      } else if (task.repeatUnit === "irregular") {
        setRepeatMode("irregular");
      } else {
        setRepeatMode("regular");
      }
      
      if (hasRepeat) {
        // For irregular repeat mode, use repeatUnit directly
        if (task.repeatUnit === "irregular") {
          setRepeatUnit("irregular");
          if (task.repeatInterval) {
            setRepeatInterval(task.repeatInterval.toString());
          }
        } else if (task.repeatUnit) {
          // Use repeatUnit as primary source of truth
          setRepeatUnit(task.repeatUnit as "days" | "weeks" | "months" | "irregular");
          setRepeatInterval(task.repeatInterval ? task.repeatInterval.toString() : "1");
          if (task.monthlyRecurrenceMode) {
            setMonthlyRecurrenceMode(task.monthlyRecurrenceMode as "same_date" | "same_weekday");
            if (task.monthlyWeekday !== undefined && task.monthlyWeekday !== null) {
              setMonthlyWeekday(task.monthlyWeekday);
            }
            if (task.monthlyOccurrence !== undefined && task.monthlyOccurrence !== null) {
              setMonthlyOccurrence(task.monthlyOccurrence);
            }
          }
        } else if (task.frequency && task.frequency !== "once") {
          // Fallback: derive from frequency field (legacy data)
          if (task.frequency === "daily") {
            setRepeatInterval("1");
            setRepeatUnit("days");
          } else if (task.frequency === "weekly") {
            setRepeatInterval("1");
            setRepeatUnit("weeks");
          } else if (task.frequency === "monthly") {
            setRepeatInterval("1");
            setRepeatUnit("months");
          } else if (task.frequency === "custom" && task.customFrequencyDays) {
            setRepeatInterval(task.customFrequencyDays.toString());
            setRepeatUnit("days");
          }
        }
      } else {
        setRepeatInterval("1");
        setRepeatUnit("weeks");
      }
      setEnableRotation(task.enableRotation || false);
      setRequiredPersons(task.requiredPersons || 1);
      
      // Initialize project state
      setIsProjectTask(!!task.projectIds && task.projectIds.length > 0);
      setSelectedProjectIds(task.projectIds || []);
      setSelectedTaskPhaseId("unphased");
      setSelectedVariableInputNames(Array.isArray(task.variableInputNames) ? task.variableInputNames : []);
      
      // Initialize permission
      setNonResponsiblePermission(task.nonResponsiblePermission || "full");
      
      // Initialize sharing state from sharedHouseholds query (loaded separately)
      // This will be set in a separate useEffect when sharedHouseholds loads
    }
  }, [task, open, editorResetKey]);

  useEffect(() => {
    if (!task?.id || !open || !task.projectIds?.[0]) return;
    const grouping = (projectGroupingData as Record<number, any>)[task.projectIds[0]];
    const phaseItem = Array.isArray(grouping?.taskItems)
      ? grouping.taskItems.find((item: any) => Number(item.id ?? item.taskId) === task.id)
      : undefined;
    setSelectedTaskPhaseId(phaseItem?.phaseId ?? "unphased");
  }, [task?.id, task?.projectIds, open, projectGroupingData]);
  
  // Load rotation schedule when data arrives (for rotation AND recurring tasks)
  useEffect(() => {
    if (rotationScheduleData && task && open && (task.enableRotation || task.repeatUnit)) {
      // Group items by occurrence number
      const itemsByOccurrence = new Map<number, Array<{ itemId: number; itemName: string }>>();
      if (taskOccurrenceItemsData) {
        for (const item of taskOccurrenceItemsData) {
          if (!itemsByOccurrence.has(item.occurrenceNumber)) {
            itemsByOccurrence.set(item.occurrenceNumber, []);
          }
          itemsByOccurrence.get(item.occurrenceNumber)!.push({
            itemId: item.inventoryItemId,
            itemName: item.itemName || '',
          });
        }
      }
      
      const scheduleWithDates = rotationScheduleData.map((occ: any) => {
        // Calculate date for regular recurring occurrences
        let calculatedDate: Date | undefined;
        if (occ.occurrenceDate) {
          calculatedDate = new Date(occ.occurrenceDate);
        } else if (occ.specialDate) {
          calculatedDate = new Date(occ.specialDate);
        } else if (task.dueDate && task.repeatUnit && task.repeatUnit !== "irregular") {
          const baseDate = new Date(task.dueDate);
          const interval = task.repeatInterval || 1;
          const occNum = occ.occurrenceNumber - 1; // 0-indexed for calculation
          
          if (task.repeatUnit === "days") {
            calculatedDate = new Date(baseDate);
            calculatedDate.setDate(baseDate.getDate() + (interval * occNum));
          } else if (task.repeatUnit === "weeks") {
            calculatedDate = new Date(baseDate);
            calculatedDate.setDate(baseDate.getDate() + (interval * 7 * occNum));
          } else if (task.repeatUnit === "months") {
            if (task.monthlyRecurrenceMode === "same_weekday") {
              if (occNum === 0) {
                calculatedDate = new Date(baseDate);
              } else {
                const targetMonth = baseDate.getMonth() + (interval * occNum);
                const targetYear = baseDate.getFullYear() + Math.floor(targetMonth / 12);
                const normalizedMonth = targetMonth % 12;
                const weekday = task.monthlyWeekday ?? baseDate.getDay();
                const occurrence = task.monthlyOccurrence ?? Math.ceil(baseDate.getDate() / 7);
                calculatedDate = new Date(targetYear, normalizedMonth, 1);
                let count = 0;
                while (calculatedDate.getMonth() === normalizedMonth) {
                  if (calculatedDate.getDay() === weekday) {
                    count++;
                    if (count === occurrence) break;
                  }
                  calculatedDate.setDate(calculatedDate.getDate() + 1);
                }
                if (calculatedDate.getMonth() !== normalizedMonth) {
                  calculatedDate.setDate(calculatedDate.getDate() - 7);
                }
              }
            } else {
              calculatedDate = new Date(baseDate);
              calculatedDate.setMonth(baseDate.getMonth() + (interval * occNum));
            }
          }
        }

        // occurrenceNotes.isSkipped is the single source of truth for skip status
        const isSkipped = occ.isSkipped || false;

        return {
          occurrenceNumber: occ.occurrenceNumber,
          members: occ.members,
          notes: occ.notes,
          date: calculatedDate, // Calculated date for regular occurrences
          isSkipped,
          isSpecial: occ.isSpecial || false,
          specialName: occ.specialName,
          specialDate: occ.specialDate ? new Date(occ.specialDate) : undefined,
          items: itemsByOccurrence.get(occ.occurrenceNumber) || [],
        };
      });
      setRotationSchedule(scheduleWithDates);
    }
  }, [rotationScheduleData, taskOccurrenceItemsData, task?.id, task?.enableRotation, task?.repeatUnit, task?.repeatInterval, task?.dueDate, task?.monthlyRecurrenceMode, task?.monthlyWeekday, task?.monthlyOccurrence, open, editorResetKey]);
  
  // Load existing dependencies when taskDependencies are fetched
  useEffect(() => {
    if (taskDependencies && task && open) {
      // taskDependencies is an object with { prerequisites: [], followups: [] }
      const prereqIds = taskDependencies.prerequisites?.map(dep => dep.id) || [];
      const followupIds = taskDependencies.followups?.map(dep => dep.id) || [];
      
      console.log('[TaskDetailDialog] Loading dependencies:', { prereqIds, followupIds, taskDependencies });
      
      setPrerequisites(prereqIds);
      setFollowups(followupIds);
    }
  }, [taskDependencies, task, open, editorResetKey]);
  
  // Track previous sharedHouseholds to prevent infinite loop
  const prevSharedHouseholdsRef = useRef<number[]>([]);
  
  // Load existing shared households when sharedHouseholds are fetched
  useEffect(() => {
    if (sharedHouseholds && task && open) {
      const householdIds = sharedHouseholds.map((sh: any) => sh.id);
      
      // Only update if values actually changed (deep comparison)
      const hasChanged = 
        householdIds.length !== prevSharedHouseholdsRef.current.length ||
        !householdIds.every((id, i) => id === prevSharedHouseholdsRef.current[i]);
      
      if (hasChanged) {
        prevSharedHouseholdsRef.current = householdIds;
        
        setEnableSharing(householdIds.length > 0);
        setSelectedSharedHouseholds(householdIds);
      }
    }
  }, [sharedHouseholds, task, open, editorResetKey]);

  // Update task mutation
  const updateTask = trpc.tasks.update.useMutation({
    onSuccess: async (data, variables) => {
      // All coordination happens in handleSave
    },
    onError: (error) => {
      toast.error(t("messages.genericError", { message: error.message }));
    },
  });
  const assignTaskPhaseMutation = trpc.planProjects.assignTaskPhase.useMutation();

  const setTaskCategoriesMutation = trpc.tasks.setTaskCategories.useMutation({
    onSuccess: () => {
      if (household) {
        utils.tasks.getTaskCategoryAssignments.invalidate({ householdId: household.householdId });
      }
      if (task?.id) {
        utils.tasks.getTaskCategories.invalidate({ taskId: task.id });
      }
    },
  });
  
  const setRotationScheduleMutation = trpc.tasks.setRotationSchedule.useMutation({
    onSuccess: () => {
      // Invalidate rotation schedule data so it reloads when dialog reopens
      if (task?.id) {
        utils.tasks.getRotationSchedule.invalidate({ taskId: task.id });
      }
      utils.tasks.list.invalidate();
      utils.activities.getByTaskId.invalidate();
    },
  });
  const addItemToOccurrenceMutation = trpc.taskOccurrenceItems.addItemToOccurrence.useMutation();
  const removeItemFromOccurrenceMutation = trpc.taskOccurrenceItems.removeItemFromOccurrence.useMutation();
  const removeAllTaskItemsMutation = trpc.taskOccurrenceItems.removeAllTaskItems.useMutation();
  const skipRotationOccurrenceMutation = trpc.tasks.skipRotationOccurrence.useMutation({
    onSuccess: async () => {
      // Reload rotation schedule from server after skip
      if (task?.id) {
        const updated = await utils.tasks.getRotationSchedule.fetch({ taskId: task.id });
        setRotationSchedule(updated);
      }
    },
  });

  // skipOccurrence for repeatInterval tasks (System B: task.skippedDates)
  const skipOccurrenceMutation = trpc.tasks.skipOccurrence.useMutation({
    onSuccess: (_data, variables) => {
      utils.tasks.list.invalidate();
      // Optimistically update rotationSchedule to reflect the new skip status
      setRotationSchedule((prev: any[]) =>
        prev.map((occ: any) => {
          if (!occ.date) return occ;
          const dateStr = format(occ.date, "yyyy-MM-dd");
          if (dateStr === variables.dateToSkip) return { ...occ, isSkipped: true };
          return occ;
        })
      );
      // Update occurrenceNotes optimistically in parent (occurrenceNotes is single source of truth)
      if (onTaskUpdated && task) {
        const occNotes: any[] = (task as any).occurrenceNotes || [];
        // Find the occurrence number for this date from rotationSchedule
        const matchingOcc = rotationSchedule.find((occ: any) => {
          if (!occ.date) return false;
          return format(occ.date, "yyyy-MM-dd") === variables.dateToSkip;
        });
        if (matchingOcc) {
          const occNum = matchingOcc.occurrenceNumber;
          const existing = occNotes.find((n: any) => n.occurrenceNumber === occNum);
          const updatedNotes = existing
            ? occNotes.map((n: any) => n.occurrenceNumber === occNum ? { ...n, isSkipped: true } : n)
            : [...occNotes, { occurrenceNumber: occNum, notes: "", isSkipped: true }];
          onTaskUpdated({ ...task, occurrenceNotes: updatedNotes } as any);
        }
      }
    },
    onError: () => {
      toast.error(t("messages.skipError"));
    },
  });

  // restoreSkippedOccurrence for repeatInterval tasks (System B)
  const restoreSkippedOccurrenceMutation = trpc.tasks.restoreSkippedDate.useMutation({
    onSuccess: (_data, variables) => {
      utils.tasks.list.invalidate();
      setRotationSchedule((prev: any[]) =>
        prev.map((occ: any) => {
          if (!occ.date) return occ;
          const dateStr = format(occ.date, "yyyy-MM-dd");
          if (dateStr === variables.dateToRestore) return { ...occ, isSkipped: false };
          return occ;
        })
      );
      // Update occurrenceNotes optimistically in parent (occurrenceNotes is single source of truth)
      if (onTaskUpdated && task) {
        const occNotes: any[] = (task as any).occurrenceNotes || [];
        const matchingOcc = rotationSchedule.find((occ: any) => {
          if (!occ.date) return false;
          return format(occ.date, "yyyy-MM-dd") === variables.dateToRestore;
        });
        if (matchingOcc) {
          const occNum = matchingOcc.occurrenceNumber;
          const updatedNotes = occNotes.map((n: any) => n.occurrenceNumber === occNum ? { ...n, isSkipped: false } : n);
          onTaskUpdated({ ...task, occurrenceNotes: updatedNotes } as any);
        }
      }
    },
    onError: () => {
      toast.error(t("messages.restoreSkipError"));
    },
  });
  
  const addDependenciesMutation = trpc.projects.addDependencies.useMutation();
  const updateDependenciesMutation = trpc.projects.updateDependencies.useMutation();
  
  // Delete task mutation
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const deleteTaskMutation = trpc.tasks.delete.useMutation({
    onSuccess: () => {
      toast.success(t("messages.taskDeleted", "Aufgabe gelöscht"));
      utils.tasks.list.invalidate();
      onOpenChange(false);
    },
    onError: () => {
      toast.error(t("messages.deleteError"));
    },
  });

  // Restore task mutation
  const restoreTask = trpc.tasks.toggleComplete.useMutation({
    onSuccess: () => {
      toast.success(t("messages.restored"));
      utils.tasks.list.invalidate();
      utils.activities.getByTaskId.invalidate();
      if (onTaskUpdated && task) {
        onTaskUpdated({ ...task, isCompleted: false, completed: false });
      }
    },
    onError: () => {
      toast.error(t("messages.restoreError"));
    },
  });
  
  // Restore skipped date mutation
  const restoreSkippedDateMutation = trpc.tasks.restoreSkippedDate.useMutation({
    onSuccess: (_data, variables) => {
      toast.success(t("messages.occurrenceRestored"));
      utils.tasks.list.invalidate();
      // Update occurrenceNotes optimistically in parent (occurrenceNotes is single source of truth)
      if (onTaskUpdated && task) {
        const occNotes: any[] = (task as any).occurrenceNotes || [];
        const updatedNotes = occNotes.map((n: any) =>
          format(new Date(variables.dateToRestore), "yyyy-MM-dd") === variables.dateToRestore
            ? n // can't match by date here without occNum, just invalidate
            : n
        );
        // Invalidate is sufficient since we already call utils.tasks.list.invalidate()
        onTaskUpdated({ ...task } as any);
      }
    },
    onError: () => {
      toast.error(t("messages.occurrenceRestoreError"));
    },
  });

  const handleSave = async () => {
    if (!household || !task) return;

    if (isProposalEditing) {
      await submitFullChangeProposal();
      return;
    }
    
    if (selectedAssignees.length === 0) {
      toast.error(t("messages.assigneeRequired"));
      return;
    }

    // Check if occurrence 1 was marked as skipped in the rotation plan
    // (Server already advanced task.dueDate when skipOccurrence was called)
    // Show an informative confirmation before saving.
    const occNotes: any[] = (task as any).occurrenceNotes || [];
    if (dueDate) {
      const occ1 = occNotes.find((n: any) => n.occurrenceNumber === 1);
      if (occ1?.isSkipped) {
        // Find the skipped date from rotationSchedule (occurrence 1)
        const skippedOcc = rotationSchedule.find((o: any) => o.occurrenceNumber === 1);
        const skippedDate = skippedOcc?.date
          ? format(new Date(skippedOcc.date), "PPP", { locale: dateFnsLocale })
          : dueDate;
        // The new next date is the current task.dueDate (server already advanced it)
        const freshTask = (await utils.tasks.list.getData({ householdId: household.householdId })
          ?? []).find((t: any) => t.id === task.id);
        const nextDateRaw = freshTask?.dueDate ? new Date(freshTask.dueDate) : null;
        const nextDate = nextDateRaw
          ? format(nextDateRaw, "PPP", { locale: dateFnsLocale })
          : null;
        setSkipSaveInfo({ skippedDate, nextDate });
        setPendingSaveData(() => () => doSave());
        setSkippedDateWarnOpen(true);
        return;
      }
    }

    await doSave();
  };

  const submitFullChangeProposal = async () => {
    if (!household || !task || !member) return;
    let proposedFrequency: "once" | "daily" | "weekly" | "monthly" | "custom" = "once";
    let proposedCustomFrequencyDays: number | null = null;
    if (repeatMode !== "none") {
      const interval = parseInt(repeatInterval) || 1;
      if (repeatUnit === "days" && interval === 1) proposedFrequency = "daily";
      else if (repeatUnit === "weeks" && interval === 1) proposedFrequency = "weekly";
      else if (repeatUnit === "months" && interval === 1) proposedFrequency = "monthly";
      else {
        proposedFrequency = "custom";
        proposedCustomFrequencyDays = repeatUnit === "days" ? interval : repeatUnit === "weeks" ? interval * 7 : interval * 30;
      }
    }
    const proposedValues: Record<string, unknown> = {
      name: name.trim(), description: description || null, assignedTo: selectedAssignees,
      frequency: proposedFrequency, customFrequencyDays: proposedCustomFrequencyDays,
      repeatInterval: repeatMode !== "none" ? (parseInt(repeatInterval) || 1) : null,
      repeatUnit: repeatMode !== "none" ? repeatUnit : null,
      irregularRecurrence: repeatMode === "irregular",
      monthlyRecurrenceMode: repeatMode === "regular" && repeatUnit === "months" ? monthlyRecurrenceMode : null,
      monthlyWeekday: repeatMode === "regular" && repeatUnit === "months" && monthlyRecurrenceMode === "same_weekday" ? monthlyWeekday : null,
      monthlyOccurrence: repeatMode === "regular" && repeatUnit === "months" && monthlyRecurrenceMode === "same_weekday" ? monthlyOccurrence : null,
      enableRotation: repeatMode !== "none" && enableRotation,
      requiredPersons: repeatMode !== "none" && enableRotation ? requiredPersons : null,
      dueDate: dueDate || null, dueTime: dueTime || null,
      durationDays: parseInt(durationDays) || 0,
      durationMinutes: (() => { const [hours, minutes] = durationTime.split(":").map(Number); return (hours || 0) * 60 + (minutes || 0); })(),
      projectIds: isProjectTask ? selectedProjectIds : [],
      sharedHouseholdIds: enableSharing ? selectedSharedHouseholds : [],
      nonResponsiblePermission: enableSharing && selectedSharedHouseholds.length > 0 ? nonResponsiblePermission : "full",
      categoryIds: normalizeTaskCategoryIds(selectedCategoryIds),
      excludedMembers,
      prerequisites,
      followups,
      rotationSchedule: rotationSchedule.map((occurrence) => ({
        occurrenceNumber: occurrence.occurrenceNumber,
        members: occurrence.members.filter((member) => member.memberId !== 0).map((member) => ({ position: member.position, memberId: member.memberId })),
        notes: occurrence.notes || "", isSkipped: !!occurrence.isSkipped, isSpecial: !!occurrence.isSpecial,
        specialName: occurrence.specialName || null,
        occurrenceDate: occurrence.date ? new Date(occurrence.date).toISOString() : null,
        specialDate: occurrence.specialDate ? new Date(occurrence.specialDate).toISOString() : null,
      })),
    };
    const rawTask = task as any;
    const currentValues: Record<string, unknown> = {
      name: task.name, description: task.description || null, assignedTo: task.assignedTo || [],
      frequency: task.frequency, customFrequencyDays: task.customFrequencyDays ?? null,
      repeatInterval: task.repeatInterval ?? null, repeatUnit: task.repeatUnit ?? null,
      irregularRecurrence: !!rawTask.irregularRecurrence, monthlyRecurrenceMode: task.monthlyRecurrenceMode ?? null,
      monthlyWeekday: task.monthlyWeekday ?? null, monthlyOccurrence: task.monthlyOccurrence ?? null,
      enableRotation: !!task.enableRotation, requiredPersons: task.requiredPersons ?? null,
      dueDate: task.dueDate ? format(new Date(task.dueDate), "yyyy-MM-dd") : null,
      dueTime: task.dueDate ? format(new Date(task.dueDate), "HH:mm") : null,
      durationDays: task.durationDays || 0, durationMinutes: task.durationMinutes || 0,
      projectIds: task.projectIds || [], sharedHouseholdIds: rawTask.sharedHouseholdIds || [],
      nonResponsiblePermission: task.nonResponsiblePermission || "full",
      categoryIds: getTaskCategoryIds(existingTaskCategories || []),
      excludedMembers: (rotationExclusionData || []).map((entry) => entry.memberId).sort((left, right) => left - right),
      prerequisites: taskDependencies?.prerequisites?.map((dependency) => dependency.id) || [],
      followups: taskDependencies?.followups?.map((dependency) => dependency.id) || [],
      rotationSchedule: (rotationScheduleData || []).map((occurrence: any) => ({
        occurrenceNumber: occurrence.occurrenceNumber,
        members: (occurrence.members || []).filter((member: any) => member.memberId !== 0).map((member: any) => ({ position: member.position, memberId: member.memberId })),
        notes: occurrence.notes || "", isSkipped: !!occurrence.isSkipped, isSpecial: !!occurrence.isSpecial,
        specialName: occurrence.specialName || null,
        occurrenceDate: occurrence.occurrenceDate ? new Date(occurrence.occurrenceDate).toISOString() : null,
        specialDate: occurrence.specialDate ? new Date(occurrence.specialDate).toISOString() : null,
      })),
    };
    const changes = getStableProposalChanges(proposedValues, currentValues, {
      categoryIds: categoryIdsTouched,
      excludedMembers: excludedMembersTouched,
      prerequisites: prerequisitesTouched,
      followups: followupsTouched,
      rotationSchedule: rotationScheduleTouched,
    });
    if (Object.keys(changes).length === 0) {
      toast.info(t("dialog.noChanges", "Es wurden keine Änderungen vorgenommen."));
      return;
    }
    proposeTaskChangeMutation.mutate({
      householdId: household.householdId,
      taskId: task.id,
      memberId: member.memberId,
      note: proposalNote.trim() || undefined,
      changes,
    });
  };

  const doSave = async () => {
    if (!household || !task) return;

    // Send date and time separately to avoid timezone issues
    const dueDateString = dueDate || null;
    const dueTimeString = dueTime || null;

    // Determine frequency based on repeat settings
    let frequency: "once" | "daily" | "weekly" | "monthly" | "custom" = "once";
    let customFrequencyDays: number | undefined = undefined;
    
    if (repeatMode !== "none") {
      const interval = parseInt(repeatInterval) || 1;
      if (repeatUnit === "days" && interval === 1) {
        frequency = "daily";
      } else if (repeatUnit === "weeks" && interval === 1) {
        frequency = "weekly";
      } else if (repeatUnit === "months" && interval === 1) {
        frequency = "monthly";
      } else {
        frequency = "custom";
        customFrequencyDays = repeatUnit === "days" ? interval : repeatUnit === "weeks" ? interval * 7 : interval * 30;
      }
    }

    try {
      // Step 1: Update task
      await updateTask.mutateAsync({
        householdId: household.householdId,
        memberId: member?.memberId || 0,
        taskId: task.id,
        name: name || undefined,
        description: description !== undefined ? description : undefined,
        assignedTo: selectedAssignees.length > 0 ? selectedAssignees : undefined,
        dueDate: dueDateString || undefined,
        dueTime: dueTimeString || undefined,
        durationDays: parseInt(durationDays) || 0,
        durationMinutes: (() => {
          const [hours, minutes] = durationTime.split(':').map(Number);
          return (hours || 0) * 60 + (minutes || 0);
        })(),
        frequency: frequency,
        customFrequencyDays: customFrequencyDays,
        // When repeatMode is "none", explicitly send null to clear old values in DB
        repeatInterval: repeatMode !== "none" ? parseInt(repeatInterval) : null,
        repeatUnit: repeatMode !== "none" ? repeatUnit : null,
        irregularRecurrence: repeatMode === "irregular" ? true : false,
        monthlyRecurrenceMode: repeatMode === "regular" && repeatUnit === "months" ? monthlyRecurrenceMode : undefined,
        monthlyWeekday: repeatMode === "regular" && repeatUnit === "months" && monthlyRecurrenceMode === "same_weekday" ? monthlyWeekday : undefined,
        monthlyOccurrence: repeatMode === "regular" && repeatUnit === "months" && monthlyRecurrenceMode === "same_weekday" ? monthlyOccurrence : undefined,
        enableRotation: repeatMode !== "none" ? enableRotation : false,
        requiredPersons: repeatMode !== "none" && enableRotation ? requiredPersons : undefined,
        excludedMembers: repeatMode !== "none" && enableRotation ? excludedMembers : undefined,
        projectIds: isProjectTask ? selectedProjectIds : [],
        variableInputNames: isProjectTask && selectedProjectIds.length > 0
          ? selectedVariableInputNames.filter((name) => selectableProjectVariables.some((variable: any) => variable.name === name))
          : [],
        sharedHouseholdIds: enableSharing ? selectedSharedHouseholds : [],
        nonResponsiblePermission: enableSharing && selectedSharedHouseholds.length > 0 ? nonResponsiblePermission : "full",
      });

      const previousPrimaryProjectId = task.projectIds?.[0];
      const nextPrimaryProjectId = isProjectTask ? selectedProjectIds[0] : undefined;
      if (previousPrimaryProjectId && previousPrimaryProjectId !== nextPrimaryProjectId) {
        await assignTaskPhaseMutation.mutateAsync({
          householdId: household.householdId,
          projectId: previousPrimaryProjectId,
          taskId: task.id,
          phaseId: null,
        });
      }
      if (nextPrimaryProjectId) {
        await assignTaskPhaseMutation.mutateAsync({
          householdId: household.householdId,
          projectId: nextPrimaryProjectId,
          taskId: task.id,
          phaseId: selectedTaskPhaseId === "unphased" ? null : selectedTaskPhaseId,
        });
        utils.planProjects.getTaskGroupingData.invalidate({ projectIds: selectedProjectIds });
        utils.planProjects.getWithPlanData.invalidate({ projectId: nextPrimaryProjectId });
      }

      await setTaskCategoriesMutation.mutateAsync({
        taskId: task.id,
        categoryIds: normalizeTaskCategoryIds(selectedCategoryIds),
      });
      
      // Step 1.5: Save rotation schedule if repeat mode is not none and schedule exists
      if (repeatMode !== "none" && rotationSchedule.length > 0) {
        const schedulePayload = rotationSchedule.map(occ => ({
          occurrenceNumber: occ.occurrenceNumber,
          // Filter out unassigned; for special occurrences allow more than requiredPersons
          members: occ.members
            .filter(m => m.memberId !== 0)
            .slice(0, occ.isSpecial ? occ.members.length : (requiredPersons || occ.members.length)),
          notes: occ.notes,
          isSkipped: occ.isSkipped, // Preserve skip status
          isSpecial: occ.isSpecial, // Preserve special occurrence flag
          specialName: occ.specialName, // Preserve special occurrence name
          occurrenceDate: occ.date, // Datumstabiler Schlüssel für reguläre Termine
          specialDate: occ.specialDate, // For special occurrences and irregular appointments
        }));
        
        console.log('🔍 Sending rotation schedule to server:', JSON.stringify(schedulePayload, null, 2));
        
        if (!household?.householdId || !member?.memberId) throw new Error(t("common:errors.notAuthenticated"));
        await setRotationScheduleMutation.mutateAsync({
          taskId: task.id,
          householdId: household.householdId,
          memberId: member.memberId,
          schedule: schedulePayload,
        });
        
        // Save items for each occurrence (intelligent update)
        // Load existing items from database
        const existingItems = await utils.taskOccurrenceItems.getTaskOccurrenceItems.fetch({ taskId: task.id });
        
        // Build map of current items from rotationSchedule
        const currentItemsMap = new Map<string, { occurrenceNumber: number; itemId: number }>();
        for (const occ of rotationSchedule) {
          if (occ.items && occ.items.length > 0) {
            for (const item of occ.items) {
              const key = `${occ.occurrenceNumber}-${item.itemId}`;
              currentItemsMap.set(key, { occurrenceNumber: occ.occurrenceNumber, itemId: item.itemId });
            }
          }
        }
        
        // Build map of existing items from database
        const existingItemsMap = new Map<string, number>();
        for (const item of existingItems) {
          const key = `${item.occurrenceNumber}-${item.inventoryItemId}`;
          existingItemsMap.set(key, item.id);
        }
        
        // Delete items that are in DB but not in current list
        for (const [key, itemId] of Array.from(existingItemsMap)) {
          if (!currentItemsMap.has(key)) {
            await removeItemFromOccurrenceMutation.mutateAsync({ itemId });
          }
        }
        
        // Add items that are in current list but not in DB
        for (const [key, { occurrenceNumber, itemId }] of Array.from(currentItemsMap)) {
          if (!existingItemsMap.has(key)) {
            await addItemToOccurrenceMutation.mutateAsync({
              taskId: task.id,
              occurrenceNumber,
              inventoryItemId: itemId,
            });
          }
        }
        // Items that are in both lists are left unchanged (preserves borrow details)
      }
      
      // Step 2: Update dependencies (BEFORE invalidating)
      // If isProjectTask is false, clear all dependencies
      // If isProjectTask is true, update with current selections
      await updateDependenciesMutation.mutateAsync({
        taskId: task.id,
        householdId: household.householdId,
        prerequisites: isProjectTask && prerequisites.length > 0 ? prerequisites : undefined,
        followups: isProjectTask && followups.length > 0 ? followups : undefined,
      });
      
      // Step 3: Invalidate all queries ONCE (after both mutations complete)
      await utils.tasks.list.invalidate();
      await utils.tasks.getRotationSchedule.invalidate({ taskId: task.id });
      await utils.tasks.getSharedHouseholds.invalidate({ taskId: task.id });
      await utils.projects.getTaskDependencies.invalidate({ taskId: task.id });
      await utils.projects.getDependencies.invalidate({ taskId: task.id, householdId: household.householdId });
      await utils.projects.getAllDependencies.invalidate({ householdId: household.householdId });
      await utils.taskOccurrenceItems.getTaskOccurrenceItems.invalidate({ taskId: task.id });
      
      // Step 4: Refetch dependencies to update dialog UI
      const updatedDependencies = await utils.projects.getTaskDependencies.fetch({ taskId: task.id });
      if (updatedDependencies) {
        setPrerequisites(updatedDependencies.prerequisites?.map(dep => dep.id) || []);
        setFollowups(updatedDependencies.followups?.map(dep => dep.id) || []);
      }
      
      // Step 5: Fetch fresh task and notify parent
      const refreshedTasks = await utils.tasks.list.fetch({ householdId: household.householdId });
      const updatedTask = refreshedTasks.find(t => t.id === task.id);
      
      if (updatedTask && onTaskUpdated) {
        onTaskUpdated(updatedTask);
      }
      
      // Step 6: Update UI state
      setIsEditing(false);
      toast.success(t("messages.updated"));
    } catch (error: any) {
      toast.error(error.message || t("messages.updateError"));
    }
  };

  const handleCancel = () => {
    setIsProposalEditing(false);
    // Reset form to original values
    if (task) {
      setName(task.name || "");
      setDescription(task.description || "");
      const assigneeArr = Array.isArray(task.assignedTo) ? task.assignedTo : (task.assignedTo ? (typeof task.assignedTo === 'string' ? (() => { try { const p = JSON.parse(task.assignedTo); return Array.isArray(p) ? p : [p]; } catch { return []; } })() : [task.assignedTo]) : []);
      setAssignedTo(assigneeArr.length > 0 ? assigneeArr[0] : null);
      setSelectedAssignees(assigneeArr);
      
      if (task.dueDate) {
        const date = new Date(task.dueDate);
        // Wall-clock strategy: DB stores time as entered by user.
        // normalizeDatetimeFromRawSQL returns new Date(str) WITHOUT 'Z',
        // so getHours() returns the correct wall-clock time (same as displayed).
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        setDueDate(`${year}-${month}-${day}`);
        setDueTime(`${hours}:${minutes}`);
      } else {
        setDueDate("");
        setDueTime("");
      }
      
      // Load duration
      setDurationDays(task.durationDays && task.durationDays > 0 ? String(task.durationDays) : "");
      const minutes = task.durationMinutes || 0;
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      setDurationTime(`${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`);
      
      // Map task data to repeat mode
      // Primary source of truth: repeatUnit (null = no repeat, set = has repeat)
      // Fallback: enableRepeat flag for legacy data
      const hasRepeat = Boolean(task.repeatUnit) || Boolean(task.enableRepeat);
      if (!hasRepeat) {
        setRepeatMode("none");
      } else if (task.repeatUnit === "irregular") {
        setRepeatMode("irregular");
      } else {
        setRepeatMode("regular");
      }
      
      if (hasRepeat) {
        // For irregular repeat mode, use repeatUnit directly
        if (task.repeatUnit === "irregular") {
          setRepeatUnit("irregular");
          if (task.repeatInterval) {
            setRepeatInterval(task.repeatInterval.toString());
          }
        } else if (task.repeatUnit) {
          // Use repeatUnit as primary source of truth
          setRepeatUnit(task.repeatUnit as "days" | "weeks" | "months" | "irregular");
          setRepeatInterval(task.repeatInterval ? task.repeatInterval.toString() : "1");
          if (task.monthlyRecurrenceMode) {
            setMonthlyRecurrenceMode(task.monthlyRecurrenceMode as "same_date" | "same_weekday");
            if (task.monthlyWeekday !== undefined && task.monthlyWeekday !== null) {
              setMonthlyWeekday(task.monthlyWeekday);
            }
            if (task.monthlyOccurrence !== undefined && task.monthlyOccurrence !== null) {
              setMonthlyOccurrence(task.monthlyOccurrence);
            }
          }
        } else if (task.frequency && task.frequency !== "once") {
          // Fallback: derive from frequency field (legacy data)
          if (task.frequency === "daily") {
            setRepeatInterval("1");
            setRepeatUnit("days");
          } else if (task.frequency === "weekly") {
            setRepeatInterval("1");
            setRepeatUnit("weeks");
          } else if (task.frequency === "monthly") {
            setRepeatInterval("1");
            setRepeatUnit("months");
          } else if (task.frequency === "custom" && task.customFrequencyDays) {
            setRepeatInterval(task.customFrequencyDays.toString());
            setRepeatUnit("days");
          }
        }
      } else {
        setRepeatInterval("1");
        setRepeatUnit("weeks");
      }
      setEnableRotation(task.enableRotation || false);
      setRequiredPersons(task.requiredPersons || 1);
    }
    setIsEditing(false);
  };

  const handleClose = () => {
    setIsEditing(false);
    onOpenChange(false);
  };

  if (!task) return null;

  const assignedMemberIds = Array.isArray(task.assignedTo) ? task.assignedTo : (task.assignedTo ? (typeof task.assignedTo === 'string' ? (() => { try { const p = JSON.parse(task.assignedTo as any); return Array.isArray(p) ? p : [p]; } catch { return []; } })() : [task.assignedTo as any]) : []);
  const assignedMemberNames = assignedMemberIds.map((id: number) => {
    const member = ownMembers.find(m => m.id === id) || members.find(m => m.memberId === id);
    return member?.memberName || t("dialog.unknown");
  }).join(", ") || t("dialog.unassigned");

  return (
    <>
    <Dialog open={open} onOpenChange={(val) => {
      if (!val) setShowDeleteConfirm(false);
      onOpenChange(val);
    }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {taskList && taskList.length > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => { setShowDeleteConfirm(false); onNavigatePrevious?.(); }}
                    disabled={currentTaskIndex === 0}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-xs text-muted-foreground px-2">
                    {(currentTaskIndex ?? 0) + 1} / {taskList.length}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => { setShowDeleteConfirm(false); onNavigateNext?.(); }}
                    disabled={currentTaskIndex === (taskList.length - 1)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <span>{isEditing ? (isProposalEditing ? t("dialog.proposeChange", "Änderung vorschlagen") : t("dialog.editTitle")) : t("dialog.viewTitle")}</span>
            </div>
            {!isEditing && hasDirectPermission && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsEditing(true)}
                className="gap-2"
              >
                <Edit className="h-4 w-4" />
                {t("common:actions.edit")}
              </Button>
            )}
            {!isEditing && !hasDirectPermission && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setProposalNote("");
                  setEditorResetKey((current) => current + 1);
                  setIsProposalEditing(true);
                  setIsEditing(true);
                }}
                className="gap-2"
              >
                <Edit className="h-4 w-4" />
                {t("dialog.proposeChange", "Änderung vorschlagen")}
              </Button>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4 min-w-0 overflow-x-hidden">
          {isEditing ? (
            // Edit Mode
            <>
              <div className="space-y-2">
                <Label htmlFor="task-name">{t("dialog.taskName")} *</Label>
                <Input
                  id="task-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("dialog.namePlaceholder")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="task-description">{t("dialog.description")}</Label>
                <Textarea
                  id="task-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t("dialog.descriptionPlaceholder")}
                  rows={3}
                />
              </div>

              {household && member && (
                <TaskCategorySelector
                  householdId={household.householdId}
                  memberId={member.memberId}
                  selectedCategoryIds={selectedCategoryIds}
                  onChange={(categoryIds) => {
                    setCategoryIdsTouched(true);
                    setSelectedCategoryIds(categoryIds);
                  }}
                />
              )}

              <div className="space-y-2">
                <Label>{t("dialog.assignees")} *</Label>
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                  {/* Own household members */}
                  {ownMembers.map((m) => (
                    <div key={m.id} className="flex items-center space-x-2 p-2 rounded-lg border hover:bg-muted/50 transition-colors">
                      <Checkbox
                        id={`edit-assignee-${m.id}`}
                        checked={selectedAssignees.includes(m.id)}
                        onCheckedChange={() => toggleAssignee(m.id)}
                      />
                      <Label htmlFor={`edit-assignee-${m.id}`} className="cursor-pointer flex-1">
                        {m.memberName}
                      </Label>
                    </div>
                  ))}
                  
                  {/* Connected household members (only if sharing enabled and households selected) */}
                  {enableSharing && selectedSharedHouseholds.length > 0 && connectedMembers
                    .filter((cm: any) => {
                      // Filter out duplicates: if member exists in own household (same userId), don't show from connected
                      return !ownMembers.some((m: any) => {
                        // If both have userId and they match, it's a duplicate
                        if (m.userId && cm.userId && m.userId === cm.userId) {
                          return true;
                        }
                        // If both have NULL userId, check name + household to avoid duplicates
                        if (!m.userId && !cm.userId && m.memberName === cm.memberName) {
                          return true;
                        }
                        return false;
                      });
                    })
                    .map((m: any) => (
                      <div key={`connected-${m.id}`} className="flex items-center space-x-2 p-2 rounded-lg border hover:bg-muted/50 transition-colors bg-blue-50 dark:bg-blue-950">
                        <Checkbox
                          id={`edit-connected-assignee-${m.id}`}
                          checked={selectedAssignees.includes(m.id)}
                          onCheckedChange={() => toggleAssignee(m.id)}
                        />
                        <Label htmlFor={`edit-connected-assignee-${m.id}`} className="cursor-pointer flex-1 text-sm">
                          {m.memberName} <span className="text-xs text-muted-foreground">({m.householdName})</span>
                        </Label>
                      </div>
                    ))
                  }
                </div>
                {selectedAssignees.length === 0 && (
                  <p className="text-xs text-destructive">{t("messages.assigneeRequired")}</p>
                )}
              </div>

              {/* Connected Households Info */}
              {task && (task.isSharedWithUs || (task.sharedHouseholdNames && task.sharedHouseholdNames.length > 0)) && (
                <div className="p-3 border rounded-lg bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800">
                  <div className="flex items-start gap-2">
                    <Users className="h-4 w-4 text-blue-600 dark:text-blue-400 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-blue-900 dark:text-blue-100">
                        {task.isSharedWithUs ? (
                          <>
                            {t("tasks:detail.linkedWith", { household: task.householdName || t("tasks:detail.otherHousehold") })}
                          </>
                        ) : (
                          <>
                            {t("tasks:detail.sharedWith", { households: task.sharedHouseholdNames })}
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Neighborhood Sharing */}
              <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="enable-sharing"
                    checked={enableSharing}
                    onCheckedChange={(checked) => {
                      setEnableSharing(!!checked);
                      if (!checked) {
                        setSelectedSharedHouseholds([]);
                      }
                    }}
                  />
                  <Label htmlFor="enable-sharing" className="cursor-pointer font-semibold">
                    {t("tasks:detail.shareWithOtherHouseholds", t("tasks:detail.shareWithNeighbors"))}
                  </Label>
                </div>

                {enableSharing && (
                  <>
                    <div className="space-y-2">
                      <Label className="text-sm">{t("dialog.selectHouseholds")}</Label>
                      <div className="grid grid-cols-1 gap-2 max-h-32 overflow-y-auto">
                        {connectedHouseholds.length === 0 ? (
                          <p className="text-xs text-muted-foreground">{t("dialog.noConnectedHouseholds")}</p>
                        ) : (
                          connectedHouseholds.map((h: any) => (
                            <div key={h.id} className="flex items-center space-x-2 p-2 rounded border hover:bg-muted/50 transition-colors">
                              <Checkbox
                                id={`household-${h.id}`}
                                checked={selectedSharedHouseholds.includes(h.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setSelectedSharedHouseholds([...selectedSharedHouseholds, h.id]);
                                  } else {
                                    setSelectedSharedHouseholds(selectedSharedHouseholds.filter(id => id !== h.id));
                                  }
                                }}
                              />
                              <Label htmlFor={`household-${h.id}`} className="cursor-pointer flex-1">
                                {h.name}
                              </Label>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Permission selector for shared tasks */}
                    {selectedSharedHouseholds.length > 0 && (
                      <div className="space-y-2">
                        <Label className="text-sm">{t("dialog.permissionsForNonResponsible", "Berechtigungen für nicht-verantwortliche Mitglieder")}:</Label>
                        <Select value={nonResponsiblePermission} onValueChange={(value: any) => setNonResponsiblePermission(value)}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="full">{t("dialog.fullAccess")}</SelectItem>
                            <SelectItem value="milestones_reminders">{t("dialog.milestonesReminders")}</SelectItem>
                            <SelectItem value="view_only">{t("dialog.viewOnly")}</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          {t("dialog.permissionHint")}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="task-due-date">{repeatMode !== "none" ? t("dialog.firstOccurrence") : t("dialog.dueDate")}</Label>
                  <DatePickerInput
                    id="task-due-date"
                    value={dueDate}
                    onChange={(val) => setDueDate(val)}
                    />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="task-due-time">{t("dialog.time")}</Label>
                  <Input
                    id="task-due-time"
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                  />
                </div>
              </div>

              {/* Duration fields - collapsible */}
              <div className="space-y-0">
                <button
                  type="button"
                  onClick={() => setIsDurationExpanded(!isDurationExpanded)}
                  className="flex items-center gap-2 w-full text-left hover:opacity-70 transition-opacity py-1"
                >
                  <ChevronDown className={`h-4 w-4 transition-transform ${isDurationExpanded ? 'rotate-0' : '-rotate-90'}`} />
                  <Label className="cursor-pointer font-medium">{t("fields.duration", "Dauer")}</Label>
                </button>
                {isDurationExpanded && (
                  <div className="space-y-3 mt-2">
                    <div className="grid grid-cols-2 gap-4 items-end">
                      <div className="flex flex-col">
                        <Label htmlFor="task-duration-days" className="flex items-end" style={{minHeight: '2.5rem'}}>{t("fields.durationDaysLabel", "Dauer (Tage)")}</Label>
                        <Input
                          id="task-duration-days"
                          type="number"
                          min="0"
                          value={durationDays}
                          onChange={(e) => setDurationDays(e.target.value)}
                          placeholder="0"
                          className="mt-2"
                        />
                      </div>
                      <div className="flex flex-col">
                        <Label htmlFor="task-duration-time" className="flex items-end" style={{minHeight: '2.5rem'}}>{t("fields.durationTime")}</Label>
                        <Input
                          id="task-duration-time"
                          type="time"
                          value={durationTime}
                          onChange={(e) => setDurationTime(e.target.value)}
                          placeholder="00:00"
                          className="mt-2"
                        />
                      </div>
                    </div>
                    {(dueDate && (parseInt(durationDays) > 0 || durationTime !== "00:00")) && (
                      <div className="p-3 rounded-lg bg-muted/50 border border-border">
                        <p className="text-sm text-muted-foreground">
                          <strong>{t("fields.taskEnd", "Terminende")}:</strong>{" "}
                          {(() => {
                            const start = new Date(dueDate + (dueTime ? `T${dueTime}` : 'T00:00'));
                            const daysInMs = (parseInt(durationDays) || 0) * 24 * 60 * 60 * 1000;
                            const [hours, minutes] = durationTime.split(':').map(Number);
                            const timeInMs = ((hours || 0) * 60 + (minutes || 0)) * 60 * 1000;
                            const end = new Date(start.getTime() + daysInMs + timeInMs);
                            return end.toLocaleDateString("de-DE", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            });
                          })()}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {/* Repeat section - collapsible */}
              <div className="space-y-0 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setIsRepeatExpanded(!isRepeatExpanded)}
                  className="flex items-center gap-2 w-full text-left hover:opacity-70 transition-opacity py-1"
                >
                  <ChevronDown className={`h-4 w-4 transition-transform ${isRepeatExpanded ? 'rotate-0' : '-rotate-90'}`} />
                  <Label className="cursor-pointer font-medium flex items-center gap-2">
                    <Repeat className="h-4 w-4" />
                    {t("repeat.repeatMode")}
                  </Label>
                </button>
                {isRepeatExpanded && (
                <div className="space-y-4 mt-2">
                <div className="space-y-2">
                  <Select value={repeatMode} onValueChange={(v) => {
                    setRepeatMode(v as any);
                    if (v === "irregular") {
                      setRepeatUnit("irregular");
                    } else if (v === "regular" && repeatUnit === "irregular") {
                      setRepeatUnit("weeks");
                    }
                  }}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t("repeat.noRepeat")}</SelectItem>
                      <SelectItem value="irregular">{t("repeat.irregularMode")}</SelectItem>
                      <SelectItem value="regular">{t("repeat.regularMode")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {repeatMode !== "none" && (
                  <div className="space-y-4 pl-6 border-l-2 border-primary/20">
                    {repeatMode === "irregular" && (
                      <p className="text-sm text-muted-foreground">
                        {t("repeat.irregularHint")}
                      </p>
                    )}
                    
                    {repeatMode === "regular" && (
                      <div className="space-y-2">
                        <Label>{t("repeat.intervalLabel")}</Label>
                        <div className="flex gap-2">
                          <Input
                            type="number"
                            min="1"
                            value={repeatInterval}
                            onChange={(e) => setRepeatInterval(e.target.value)}
                            className="w-20"
                          />
                          <Select value={repeatUnit} onValueChange={(v) => setRepeatUnit(v as any)}>
                            <SelectTrigger className="flex-1">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="days">{t("repeat.days")}</SelectItem>
                              <SelectItem value="weeks">{t("repeat.weeks")}</SelectItem>
                              <SelectItem value="months">{t("repeat.months")}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    )}

                    {/* Monthly recurrence mode - only shown when repeatUnit is months and mode is regular */}
                    {repeatMode === "regular" && repeatUnit === "months" && (
                      <div className="space-y-2 pl-6 border-l-2 border-muted">
                        <Label>{t("repeat.monthlyRepeat")}</Label>
                        <Select value={monthlyRecurrenceMode} onValueChange={(v) => setMonthlyRecurrenceMode(v as any)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="same_date">{t("repeat.sameDate")}</SelectItem>
                            <SelectItem value="same_weekday">{t("repeat.sameWeekday")}</SelectItem>
                          </SelectContent>
                        </Select>
                        
                        {/* Weekday and occurrence selection - only shown for same_weekday mode */}
                        {monthlyRecurrenceMode === "same_weekday" && (
                          <div className="space-y-3 mt-3 pl-4 border-l-2 border-muted">
                            <div className="space-y-2">
                              <Label>{t("repeat.whichInMonth")}</Label>
                              <Select value={monthlyOccurrence.toString()} onValueChange={(v) => setMonthlyOccurrence(parseInt(v))}>
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="1">{t("repeat.first")}</SelectItem>
                                  <SelectItem value="2">{t("repeat.second")}</SelectItem>
                                  <SelectItem value="3">{t("repeat.third")}</SelectItem>
                                  <SelectItem value="4">{t("repeat.fourth")}</SelectItem>
                                  <SelectItem value="5">{t("weekdays.last")}</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            
                            <div className="space-y-2">
                              <Label>{t("weekdays.weekday")}</Label>
                              <Select value={monthlyWeekday.toString()} onValueChange={(v) => setMonthlyWeekday(parseInt(v))}>
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="1">{t("weekdays.monday")}</SelectItem>
                                  <SelectItem value="2">{t("weekdays.tuesday")}</SelectItem>
                                  <SelectItem value="3">{t("weekdays.wednesday")}</SelectItem>
                                  <SelectItem value="4">{t("weekdays.thursday")}</SelectItem>
                                  <SelectItem value="5">{t("weekdays.friday")}</SelectItem>
                                  <SelectItem value="6">{t("weekdays.saturday")}</SelectItem>
                                  <SelectItem value="0">{t("weekdays.sunday")}</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Rotation Schedule Planning - shown when repeat mode is not none */}
                    <div className="space-y-3 pl-6 border-l-2 border-muted">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setIsTerminePlanenExpanded(!isTerminePlanenExpanded)}
                            className="flex items-center gap-2 flex-1 text-left hover:opacity-70 transition-opacity"
                          >
                            <ChevronDown className={`h-4 w-4 transition-transform ${isTerminePlanenExpanded ? 'rotate-0' : '-rotate-90'}`} />
                            <div className="space-y-1">
                              <Label className="text-sm font-medium cursor-pointer">{t("repeat.planAppointments")}</Label>
                              <p className="text-xs text-muted-foreground">
                                {t("repeat.planAppointmentsHint")}
                              </p>
                            </div>
                          </button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowSpecialOccurrenceDialog(true)}
                            className="gap-2 shrink-0"
                          >
                            <Star className="h-4 w-4" />
                            {t("tasks:detail.specialAppointment")}
                          </Button>
                        </div>
                        
                        {isTerminePlanenExpanded && (<>
                        
                        {/* Notes Table */}
                        <div className="border rounded-lg overflow-hidden w-full">
                          <div className="overflow-x-auto w-full">
                          <table className="w-full min-w-[500px]">
                            <thead className="bg-muted">
                              <tr>
                                <th className="p-2 text-left text-sm font-medium w-32">{t("dialog.date")}</th>
                                <th className="p-2 text-center text-sm font-medium w-24">{t("dialog.actionsCol")}</th>
                                <th className="p-2 text-left text-sm font-medium">{t("dialog.notes")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {rotationSchedule.map((occ) => {
                                const hasNotes = occ.notes && occ.notes.trim().length > 0;
                                return (
                                  <tr key={occ.occurrenceNumber} className={`border-t ${occ.isSkipped ? 'opacity-60' : ''}`}>
                                     <td className="p-2">
                                      <div className="flex flex-col gap-1">
                                        {occ.isSpecial ? (
                                          // Editable special appointment name
                                          <div className="flex items-center gap-1">
                                            <Star className="h-3 w-3 text-yellow-600 fill-yellow-600 shrink-0" />
                                            <Input
                                              value={occ.specialName || ""}
                                              onChange={(e) => {
                                                handleRotationScheduleChange(
                                                  rotationSchedule.map(o =>
                                                    o.occurrenceNumber === occ.occurrenceNumber
                                                      ? { ...o, specialName: e.target.value }
                                                      : o
                                                  )
                                                );
                                              }}
                                              className="h-7 text-sm text-yellow-700 dark:text-yellow-500 bg-transparent border-none focus-visible:ring-1 focus-visible:ring-yellow-500 px-1"
                                              placeholder={t("dialog.specialOccurrenceName")}
                                            />
                                          </div>
                                        ) : (
                                          // Regular appointment (non-editable)
                                          <span className={`text-sm font-medium ${occ.isSkipped ? 'line-through' : ''}`}>
                                            Termin {occ.occurrenceNumber}
                                          </span>
                                        )}
                                        {occ.isSpecial || repeatUnit === 'irregular' ? (
                                          // Editable date with calendar (special appointments or irregular schedules)
                                          <Popover>
                                            <PopoverTrigger asChild>
                                              <Button
                                                type="button"
                                                variant="ghost"
                                                className={`h-6 text-xs px-1 justify-start ${
                                                  occ.isSpecial 
                                                    ? 'hover:bg-yellow-100 dark:hover:bg-yellow-950 text-muted-foreground' 
                                                    : occ.specialDate
                                                      ? 'hover:bg-accent text-muted-foreground'
                                                      : 'hover:bg-accent text-muted-foreground italic'
                                                }`}
                                              >
                                                <Calendar className="h-3 w-3 mr-1" />
                                                {occ.specialDate 
                                                  ? format(new Date(occ.specialDate), "dd.MM.yyyy", { locale: dateFnsLocale })
                                                  : t("dialog.enterDate")
                                                }
                                              </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0" align="start">
                                              <CalendarComponent
                                                mode="single"
                                                selected={occ.specialDate ? new Date(occ.specialDate) : undefined}
                                                onSelect={(date) => {
                                                  if (date) {
                                                    handleRotationScheduleChange(
                                                      rotationSchedule.map(o =>
                                                        o.occurrenceNumber === occ.occurrenceNumber
                                                          ? { ...o, specialDate: date }
                                                          : o
                                                      )
                                                    );
                                                  }
                                                }}
                                                locale={dateFnsLocale}
                                              />
                                            </PopoverContent>
                                          </Popover>
                                        ) : (
                                          // Regular appointment date (auto-calculated, non-editable)
                                          calculateOccurrenceDate(occ.occurrenceNumber) && (
                                            <span className="text-xs text-muted-foreground">
                                              {format(calculateOccurrenceDate(occ.occurrenceNumber)!, "dd.MM.yyyy", { locale: dateFnsLocale })}
                                            </span>
                                          )
                                        )}
                                      </div>
                                    </td>
                                    <td className="p-2">
                                      <div className="flex gap-1 justify-center items-start">
                                        <Button
                                          type="button"
                                          variant={occ.isSkipped ? "default" : "ghost"}
                                          size="sm"
                                          onClick={async () => {
                                            if (task?.id) {
                                              // For repeatInterval tasks (no rotation plan): use skipOccurrence (System B)
                                              if (!task.enableRotation && occ.date) {
                                                const dateStr = format(occ.date, "yyyy-MM-dd");
                                                if (occ.isSkipped) {
                                                  // Restore
                                                  restoreSkippedOccurrenceMutation.mutate({
                                                    taskId: task.id,
                                                    householdId: household?.householdId ?? task.householdId ?? 0,
                                                    memberId: member?.memberId ?? 0,
                                                    dateToRestore: dateStr,
                                                  });
                                                } else {
                                                  // Skip
                                                  skipOccurrenceMutation.mutate({
                                                    taskId: task.id,
                                                    householdId: household?.householdId ?? task.householdId ?? 0,
                                                    memberId: member?.memberId ?? 0,
                                                    dateToSkip: dateStr,
                                                  });
                                                }
                                              } else {
                                                // For rotation plan tasks: use unified skipOccurrence/restoreSkippedDate
                                                // Calculate the date for this occurrence to use the unified API
                                                const occDate = calculateOccurrenceDate(occ.occurrenceNumber) || occ.date;
                                                if (occDate) {
                                                  const dateStr = format(occDate, "yyyy-MM-dd");
                                                  try {
                                                    if (occ.isSkipped) {
                                                      await restoreSkippedOccurrenceMutation.mutateAsync({
                                                        taskId: task.id,
                                                        householdId: household?.householdId ?? task.householdId ?? 0,
                                                        memberId: member?.memberId ?? 0,
                                                        dateToRestore: dateStr,
                                                      });
                                                    } else {
                                                      await skipOccurrenceMutation.mutateAsync({
                                                        taskId: task.id,
                                                        householdId: household?.householdId ?? task.householdId ?? 0,
                                                        memberId: member?.memberId ?? 0,
                                                        dateToSkip: dateStr,
                                                      });
                                                    }
                                                  } catch (error) {
                                                    console.error('Failed to skip occurrence:', error);
                                                  }
                                                } else {
                                                  // Fallback for irregular occurrences without calculable date
                                                  try {
                                                    if (!household?.householdId || !member?.memberId) return;
                                                    await skipRotationOccurrenceMutation.mutateAsync({
                                                      taskId: task.id,
                                                      occurrenceNumber: occ.occurrenceNumber,
                                                      householdId: household.householdId,
                                                      memberId: member.memberId,
                                                    });
                                                    handleRotationScheduleChange(
                                                      rotationSchedule.map(o =>
                                                        o.occurrenceNumber === occ.occurrenceNumber
                                                          ? { ...o, isSkipped: !o.isSkipped }
                                                          : o
                                                      )
                                                    );
                                                  } catch (error) {
                                                    console.error('Failed to skip occurrence (fallback):', error);
                                                  }
                                                }
                                              }
                                            } else {
                                              // No taskId: just update local state (for task creation)
                                              handleRotationScheduleChange(
                                                rotationSchedule.map(o =>
                                                  o.occurrenceNumber === occ.occurrenceNumber
                                                    ? { ...o, isSkipped: !o.isSkipped }
                                                    : o
                                                )
                                              );
                                            }
                                          }}
                                          title={occ.isSkipped ? t("dialog.skipUndo") : t("dialog.skip")}
                                          className={`h-7 w-7 p-0 ${occ.isSkipped ? 'bg-orange-500 hover:bg-orange-600' : ''}`}
                                        >
                                          <SkipForward className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          disabled={!occ.isSpecial && occ.occurrenceNumber <= 3}
                                          onClick={() => {
                                            const updated = rotationSchedule.filter(o => o.occurrenceNumber !== occ.occurrenceNumber);
                                            const renumbered = updated.map((o, i) => ({ ...o, occurrenceNumber: i + 1 }));
                                            handleRotationScheduleChange(renumbered);
                                          }}
                                          title={!occ.isSpecial && occ.occurrenceNumber <= 3 ? t("dialog.cannotDeleteFirstOccurrences", "Termin 1–3 kann nicht gelöscht werden (Überspringen möglich)") : t("dialog.delete")}
                                          className="h-7 w-7 p-0 text-destructive hover:text-destructive disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                      </div>
                                    </td>
                                    <td className="p-2">
                                      <Textarea
                                        placeholder={t("dialog.addNote")}
                                        value={occ.notes || ""}
                                        onChange={(e) => {
                                          handleRotationScheduleChange(
                                            rotationSchedule.map(o =>
                                              o.occurrenceNumber === occ.occurrenceNumber
                                                ? { ...o, notes: e.target.value }
                                                : o
                                            )
                                          );
                                        }}
                                        className="min-h-[60px] resize-none"
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                          </div>
                        </div>
                        
                        {/* Add Occurrence Button */}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const nextOccurrenceNumber = rotationSchedule.length + 1;
                            const newOccurrence: ScheduleOccurrence = {
                              occurrenceNumber: nextOccurrenceNumber,
                              members: Array.from({ length: requiredPersons }, (_, i) => ({
                                position: i + 1,
                                memberId: 0,
                              })),
                              notes: "",
                            };
                            handleRotationScheduleChange([...rotationSchedule, newOccurrence]);
                          }}
                          className="w-full gap-2"
                        >
                          <Plus className="h-4 w-4" />
                          {t("repeat.addAppointment")}
                        </Button>
                        </>)}
                      </div>

                    {/* Rotation checkbox - nested under repeat */}
                    <div className="flex items-center space-x-2 p-3 rounded-lg bg-muted/50">
                      <Switch
                        id="enableRotation"
                        checked={enableRotation}
                        onCheckedChange={(checked) => {
                          setEnableRotation(checked);
                          // Initialize empty schedule when rotation is first enabled
                          if (checked && rotationSchedule.length === 0) {
                            setRotationSchedule([]);
                          }
                        }}
                      />
                      <Label htmlFor="enableRotation" className="cursor-pointer flex items-center gap-2">
                        <Users className="h-4 w-4" />
                        {t("repeat.rotateResponsibility")}
                      </Label>
                    </div>

                    {enableRotation && (
                      <div className="space-y-4 pl-6 border-l-2 border-primary/20">
                        <div className="space-y-2">
                          <Label htmlFor="required-persons">{t("fields.personsPerRound", "Anzahl Personen pro Durchgang")}</Label>
                          <Input
                            id="required-persons"
                            type="number"
                            min="1"
                            max={members.length}
                            value={requiredPersons}
                            onChange={(e) => setRequiredPersons(parseInt(e.target.value) || 1)}
                          />
                        </div>
                        
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => setIsExemptExpanded(!isExemptExpanded)}
                            className="flex items-center gap-2 w-full text-left hover:opacity-70 transition-opacity"
                          >
                            <ChevronDown className={`h-4 w-4 transition-transform ${isExemptExpanded ? 'rotate-0' : '-rotate-90'}`} />
                            <div className="space-y-0.5">
                              <Label className="text-sm font-medium cursor-pointer">{t("repeat.exempt")}</Label>
                              {!isExemptExpanded && excludedMembers.length > 0 && (
                                <p className="text-xs text-muted-foreground">{excludedMembers.length} Mitglied(er) ausgenommen</p>
                              )}
                            </div>
                          </button>
                          {isExemptExpanded && (
                            <>
                              <p className="text-xs text-muted-foreground mb-2">
                                {t("repeat.exemptHint")}
                              </p>
                              <div className="space-y-1 max-h-48 overflow-y-auto border rounded-lg p-2">
                                {ownMembers.map((m) => (
                                  <div key={m.id} className="flex items-center space-x-2 p-1.5 rounded hover:bg-muted/50">
                                    <Checkbox
                                      id={`exclude-${m.id}`}
                                      checked={excludedMembers.includes(m.id)}
                                      onCheckedChange={(checked) => {
                                        setExcludedMembersTouched(true);
                                        setExcludedMembers(prev =>
                                          checked
                                            ? [...prev, m.id]
                                            : prev.filter(id => id !== m.id)
                                        );
                                      }}
                                    />
                                    <Label htmlFor={`exclude-${m.id}`} className="cursor-pointer text-sm flex-1">
                                      {m.memberName}
                                    </Label>
                                  </div>
                                ))}
                              </div>
                            </>
                          )}
                        </div>

                        {/* Rotation Schedule Table - Only show in edit mode */}
                        {task?.id ? (
                          <div className="space-y-2 border-t pt-4 mt-4">
                            <button
                              type="button"
                              onClick={() => setIsRotationPlanExpanded(!isRotationPlanExpanded)}
                              className="flex items-center gap-2 w-full text-left hover:opacity-70 transition-opacity"
                            >
                              <ChevronDown className={`h-4 w-4 transition-transform ${isRotationPlanExpanded ? 'rotate-0' : '-rotate-90'}`} />
                              <Label className="text-sm font-medium cursor-pointer">{t("repeat.rotationPlan")}</Label>
                            </button>
                            {isRotationPlanExpanded && (
                              <div className="space-y-3 w-full min-w-0 overflow-x-hidden">
                                <p className="text-xs text-muted-foreground">
                                  {t("repeat.planRotationHint")}
                                </p>
                                <RotationScheduleTable
                            taskId={task?.id}
                            householdId={household?.householdId ?? 0}
                            requiredPersons={requiredPersons}
                            availableMembers={availableMembers}
                            currentAssignees={selectedAssignees}
                            repeatInterval={parseInt(repeatInterval) || 1}
                            repeatUnit={repeatUnit}
                            monthlyRecurrenceMode={monthlyRecurrenceMode}
                            monthlyWeekday={monthlyWeekday}
                            monthlyOccurrence={monthlyOccurrence}
                            dueDate={dueDateObject}
                            onChange={handleRotationScheduleChange}
                            initialSchedule={rotationSchedule}
                            excludedMemberIds={excludedMembers}
                            onOpenSpecialDialog={handleOpenSpecialDialogCallback}
                            onSkipOccurrence={async (occurrenceNumber: number, isSkipped: boolean) => {
                              if (!task?.id) return;
                              // Unified skip: calculate the date for this occurrence and use
                              // skipOccurrence / restoreSkippedDate which write to both systems.
                              const occDate = calculateOccurrenceDate(occurrenceNumber) ||
                                rotationSchedule.find(o => o.occurrenceNumber === occurrenceNumber)?.date;
                              if (occDate) {
                                const dateStr = format(occDate, "yyyy-MM-dd");
                                if (isSkipped) {
                                  await skipOccurrenceMutation.mutateAsync({
                                    taskId: task.id,
                                    householdId: household?.householdId ?? task.householdId ?? 0,
                                    memberId: member?.memberId ?? 0,
                                    dateToSkip: dateStr,
                                  });
                                } else {
                                  await restoreSkippedOccurrenceMutation.mutateAsync({
                                    taskId: task.id,
                                    householdId: household?.householdId ?? task.householdId ?? 0,
                                    memberId: member?.memberId ?? 0,
                                    dateToRestore: dateStr,
                                  });
                                }
                              } else {
                                // Fallback: use skipRotationOccurrence for irregular/special occurrences
                                if (!household?.householdId || !member?.memberId) return;
                                await skipRotationOccurrenceMutation.mutateAsync({
                                  taskId: task.id,
                                  occurrenceNumber,
                                  householdId: household.householdId,
                                  memberId: member.memberId,
                                });
                              }
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              const newOccurrence: ScheduleOccurrence = {
                                occurrenceNumber: rotationSchedule.length + 1,
                                members: selectedAssignees.map((id, i) => ({
                                  position: i + 1,
                                  memberId: id,
                                })),
                                notes: "",
                              };
                              handleRotationScheduleChange([...rotationSchedule, newOccurrence]);
                            }}
                            className="w-full gap-2 mt-3"
                          >
                            <Plus className="h-4 w-4" />
                            {t("repeat.addAppointment")}
                          </Button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2 border-t pt-4 mt-4">
                            <div className="p-4 border rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
                              <Calendar className="h-8 w-8 mx-auto mb-2 opacity-50" />
                              <p>{t("repeat.rotationAvailableAfterCreate")}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
                
                {/* Skipped Dates - derived from rotationSchedule (occurrenceNotes is single source of truth) */}
                {(() => {
                  const skippedOccs = rotationSchedule.filter((occ: any) => occ.isSkipped && occ.date);
                  if (!task.repeatInterval || !task.repeatUnit || skippedOccs.length === 0) return null;
                  return (
                    <div className="border-t pt-4 mt-4">
                      <h4 className="text-sm font-semibold mb-3">{t("tasks:skippedDates", "Ausgelassene Termine")} ({skippedOccs.length})</h4>
                      <div className="space-y-2">
                        {skippedOccs.map((occ: any) => {
                          const dateStr = format(occ.date, "yyyy-MM-dd");
                          return (
                            <div key={`${occ.occurrenceNumber}-${dateStr}`} className="flex items-center justify-between p-2 bg-orange-50 rounded border border-orange-200">
                              <span className="text-sm">
                                {format(occ.date, "PPP", { locale: dateFnsLocale })}
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() => {
                                  if (confirm(`Möchten Sie den ausgelassenen Termin vom ${format(occ.date, "PPP", { locale: dateFnsLocale })} wiederherstellen?`)) {
                                    restoreSkippedDateMutation.mutate({
                                      taskId: task.id,
                                      householdId: household?.householdId ?? 0,
                                      memberId: member?.memberId ?? 0,
                                      dateToRestore: dateStr,
                                    });
                                  }
                                }}
                              >
                                <RotateCcw className="h-3 w-3 mr-1" />
                                {t("common:actions.restore")}
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
                </div>
                )}
              </div>
              {/* Project Task Section */}
              <div className="space-y-4">
                <div className="flex items-center space-x-2 p-3 rounded-lg bg-muted/50">
                  <Checkbox
                    id="isProjectTask"
                    checked={isProjectTask}
                    onCheckedChange={(checked) => setIsProjectTask(checked as boolean)}
                  />
                  <Label htmlFor="isProjectTask" className="cursor-pointer flex items-center gap-2">
                    {t("dialog.taskLinks")}
                  </Label>
                </div>

                {isProjectTask && (
                  <div className="space-y-4 pl-6 border-l-2 border-primary/20">
                    <div className="space-y-2">
                      <Label>{t("dialog.selectProjects")}</Label>
                      <div className="border rounded-md p-3 max-h-48 overflow-y-auto space-y-2">
                        {projects.length === 0 ? (
                          <p className="text-sm text-muted-foreground text-center py-4">
                            {t("dialog.noProjects")}
                          </p>
                        ) : (
                          projects.map((project: any) => (
                            <div key={project.id} className="flex items-center space-x-2">
                              <Checkbox
                                id={`edit-project-${project.id}`}
                                checked={selectedProjectIds.includes(project.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setSelectedProjectIds([...selectedProjectIds, project.id]);
                                  } else {
                                    setSelectedProjectIds(selectedProjectIds.filter(id => id !== project.id));
                                  }
                                }}
                              />
                              <Label
                                htmlFor={`edit-project-${project.id}`}
                                className="cursor-pointer flex-1"
                              >
                                {project.name}
                              </Label>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {selectedProjectIds.length > 0 && (
                      <div className="space-y-2">
                        <Label>{t("projects:phases.taskPhase", "Projektphase")}</Label>
                        {selectedProjectIds.length > 1 && <p className="text-xs text-muted-foreground">{t("tasks:projectPhase.primaryProjectHint", "Die Phase wird für das zuerst ausgewählte Projekt festgelegt.")}</p>}
                        <Select value={selectedTaskPhaseId} onValueChange={setSelectedTaskPhaseId}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unphased">{t("projects:phases.unphased", "Ohne Phase – sofort sichtbar")}</SelectItem>
                            {selectableProjectPhases.map((phase: any) => (
                              <SelectItem key={phase.id} value={phase.id}>{phase.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {selectableProjectPhases.length === 0 && <p className="text-xs text-muted-foreground">{t("tasks:projectPhase.noPhases", "Für dieses Projekt wurden noch keine Phasen angelegt.")}</p>}
                      </div>
                    )}

                    {selectedProjectIds.length > 0 && (
                      <div className="space-y-2">
                        <Label>{t("tasks:variableInput.assignmentTitle", "Für diese Aufgabe zu dokumentierende Variablen")}</Label>
                        <p className="text-xs text-muted-foreground">
                          {t("tasks:variableInput.assignmentHint", "Diese Werte können auf der Aufgabenkarte oder beim Abschluss mit Notiz, Foto und PDF festgehalten werden.")}
                        </p>
                        <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">
                          {selectableProjectVariables.length === 0 ? (
                            <p className="p-2 text-xs text-muted-foreground">{t("tasks:variableInput.noProjectVariables", "Für das ausgewählte Projekt sind keine Variablen vorhanden.")}</p>
                          ) : (
                            selectableProjectVariables.map((variable: any) => (
                              <div key={variable.name} className="flex items-center gap-2 rounded p-1.5 hover:bg-muted/50">
                                <Checkbox
                                  id={`task-variable-input-${variable.name}`}
                                  checked={selectedVariableInputNames.includes(variable.name)}
                                  onCheckedChange={(checked) => {
                                    setSelectedVariableInputNames((current) => checked
                                      ? Array.from(new Set([...current, variable.name]))
                                      : current.filter((name) => name !== variable.name),
                                    );
                                  }}
                                />
                                <Label htmlFor={`task-variable-input-${variable.name}`} className="flex-1 cursor-pointer text-sm">
                                  {variable.name}{variable.unit ? ` (${variable.unit})` : ""}
                                </Label>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}

                    {/* Prerequisites and Follow-ups */}
                    <div className="space-y-3">
                      <Label className="text-base font-semibold">{t("dialog.taskLinks")}</Label>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Prerequisites */}
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">{t("dialog.prerequisites")}</Label>
                          <p className="text-xs text-muted-foreground mb-2">
                            {t("dialog.prerequisitesHint")}
                          </p>
                          <div className="space-y-1 max-h-48 overflow-y-auto border rounded-lg p-2">
                            {availableTasks.length === 0 ? (
                              <p className="text-xs text-muted-foreground p-2">{t("dialog.noTasksAvailable")}</p>
                            ) : (
                              availableTasks.map((availableTask: any) => (
                                <div key={availableTask.id} className="flex items-center space-x-2 p-1.5 rounded hover:bg-muted/50">
                                  <Checkbox
                                    id={`prereq-${availableTask.id}`}
                                    checked={prerequisites.includes(availableTask.id) || transitivePrerequisites.has(availableTask.id)}
                                    disabled={
                                      (transitivePrerequisites.has(availableTask.id) && !prerequisites.includes(availableTask.id)) ||
                                      (!prerequisites.includes(availableTask.id) && !!task?.id && wouldCreatePrerequisiteCycle(task.id, availableTask.id, dependencyGraph))
                                    }
                                    onCheckedChange={(checked) => {
                                      setPrerequisitesTouched(true);
                                      setPrerequisites(prev =>
                                        checked
                                          ? Array.from(new Set([...prev, availableTask.id]))
                                          : prev.filter(id => id !== availableTask.id)
                                      );
                                    }}
                                  />
                                  <Label htmlFor={`prereq-${availableTask.id}`} className="cursor-pointer text-sm flex-1">
                                    {availableTask.name}
                                    {transitivePrerequisites.has(availableTask.id) && !prerequisites.includes(availableTask.id) && (
                                      <span className="ml-1 text-xs text-muted-foreground">({t("dialog.requiredByDependency", "über Abhängigkeit")})</span>
                                    )}
                                  </Label>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Follow-ups */}
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">{t("dialog.followUpTasks")}</Label>
                          <p className="text-xs text-muted-foreground mb-2">
                            {t("dialog.followUpHint")}
                          </p>
                          <div className="space-y-1 max-h-48 overflow-y-auto border rounded-lg p-2">
                            {availableTasks.length === 0 ? (
                              <p className="text-xs text-muted-foreground p-2">{t("dialog.noTasksAvailable")}</p>
                            ) : (
                              availableTasks.map((availableTask: any) => (
                                <div key={availableTask.id} className="flex items-center space-x-2 p-1.5 rounded hover:bg-muted/50">
                                  <Checkbox
                                    id={`followup-${availableTask.id}`}
                                    checked={followups.includes(availableTask.id) || transitiveFollowups.has(availableTask.id)}
                                    disabled={
                                      (transitiveFollowups.has(availableTask.id) && !followups.includes(availableTask.id)) ||
                                      (!followups.includes(availableTask.id) && !!task?.id && wouldCreatePrerequisiteCycle(availableTask.id, task.id, dependencyGraph))
                                    }
                                    onCheckedChange={(checked) => {
                                      setFollowupsTouched(true);
                                      setFollowups(prev =>
                                        checked
                                          ? Array.from(new Set([...prev, availableTask.id]))
                                          : prev.filter(id => id !== availableTask.id)
                                      );
                                    }}
                                  />
                                  <Label htmlFor={`followup-${availableTask.id}`} className="cursor-pointer text-sm flex-1">
                                    {availableTask.name}
                                    {transitiveFollowups.has(availableTask.id) && !followups.includes(availableTask.id) && (
                                      <span className="ml-1 text-xs text-muted-foreground">({t("dialog.requiredByDependency", "über Abhängigkeit")})</span>
                                    )}
                                  </Label>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {isProposalEditing && (
                      <div className="space-y-1 rounded-md border border-amber-200 bg-amber-50/60 p-3">
                        <Label htmlFor="proposal-note">{t("dialog.proposalNote", "Hinweis für Verantwortliche (optional)")}</Label>
                        <Textarea id="proposal-note" value={proposalNote} onChange={(event) => setProposalNote(event.target.value)} rows={2} />
                      </div>
                    )}
                  </div>
                 )}
              </div>
            </>
          ) : (
            // View Mode with Tabs
            <>
              {!hasDirectPermission && (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {t("dialog.permissionProposalHint", "Du bist nicht verantwortlich. Du kannst eine Änderung vorschlagen; Verantwortliche entscheiden darüber.")}
                </p>
              )}
              {isProposingChange && household && member && task && (
                <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
                  <div>
                    <h3 className="font-medium">{t("dialog.proposeChange", "Änderung vorschlagen")}</h3>
                    <p className="text-sm text-muted-foreground">{t("dialog.proposalDescription", "Verantwortliche Mitglieder werden benachrichtigt und können deinen Vorschlag annehmen oder ablehnen.")}</p>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="proposal-name">{t("dialog.taskName", "Aufgabenname")}</Label>
                    <Input id="proposal-name" value={proposalName} onChange={(event) => setProposalName(event.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="proposal-description">{t("dialog.description", "Beschreibung")}</Label>
                    <Textarea id="proposal-description" value={proposalDescription} onChange={(event) => setProposalDescription(event.target.value)} rows={3} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="proposal-note">{t("dialog.proposalNote", "Hinweis für Verantwortliche (optional)")}</Label>
                    <Textarea id="proposal-note" value={proposalNote} onChange={(event) => setProposalNote(event.target.value)} rows={2} />
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setIsProposingChange(false)}>{t("common:actions.cancel", "Abbrechen")}</Button>
                    <Button
                      type="button"
                      disabled={!proposalName.trim() || proposeTaskChangeMutation.isPending}
                      onClick={() => proposeTaskChangeMutation.mutate({
                        householdId: household.householdId,
                        taskId: task.id,
                        memberId: member.memberId,
                        name: proposalName.trim(),
                        description: proposalDescription.trim() || null,
                        note: proposalNote.trim() || undefined,
                      })}
                    >
                      {t("dialog.sendProposal", "Vorschlag senden")}
                    </Button>
                  </div>
                </div>
              )}
              {taskChangeProposals.length > 0 && household && member && task && (
                <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/50 p-4">
                  <h3 className="font-medium">{t("dialog.pendingProposals", "Offene Änderungsvorschläge")}</h3>
                  {taskChangeProposals.map((proposal) => {
                    const payload = proposal.payload as Record<string, unknown>;
                    const fieldLabels: Record<string, string> = {
                      name: t("dialog.taskName", "Aufgabenname"), description: t("dialog.description", "Beschreibung"),
                      assignedTo: t("dialog.responsible", "Verantwortlich"), dueDate: t("dialog.dueDate", "Fällig am"),
                      dueTime: t("dialog.dueTime", "Uhrzeit"), frequency: t("dialog.frequency", "Wiederholung"),
                      monthlyRecurrenceMode: t("repeat.monthlyRepeat", "Monatliche Wiederholung"),
                      monthlyWeekday: t("repeat.whichWeekday", "Wochentag"), monthlyOccurrence: t("repeat.whichInMonth", "Woche im Monat"),
                      repeatInterval: t("dialog.repeatInterval", "Intervall"), repeatUnit: t("dialog.repeatUnit", "Einheit"),
                      durationDays: t("dialog.durationDays", "Dauer in Tagen"), durationMinutes: t("dialog.durationMinutes", "Dauer"),
                      categoryIds: t("dialog.categories", "Kategorien"), projectIds: t("dialog.projects", "Projekte"),
                      sharedHouseholdIds: t("dialog.sharedHouseholds", "Geteilte Haushalte"), enableRotation: t("dialog.enableRotation", "Verantwortung rotieren"),
                      excludedMembers: t("dialog.excludedMembers", "Ausgeschlossene Mitglieder"),
                      prerequisites: t("dialog.prerequisites", "Voraussetzungen"), followups: t("dialog.followUpTasks", "Folgeaufgaben"),
                      rotationSchedule: t("dialog.rotationSchedule", "Rotationsplan"),
                    };
                    const valueText = (value: unknown, field?: string) => {
                      if (field === "assignedTo" && Array.isArray(value)) {
                        const names = value.map(Number).map((memberId) => ownMembers.find((candidate) => candidate.id === memberId)?.memberName ?? `#${memberId}`);
                        return names.length > 0 ? names.join(", ") : "—";
                      }
                      if (field === "categoryIds" && Array.isArray(value)) {
                        const names = value.map(Number).map((categoryId) => householdCategories.find((category: any) => category.id === categoryId)?.name ?? `#${categoryId}`);
                        return names.length > 0 ? names.join(", ") : "—";
                      }
                      if (field === "monthlyRecurrenceMode") {
                        return value === "same_date" ? t("repeat.sameDate", "Am gleichen Kalendertag") : value === "same_weekday" ? t("repeat.sameWeekday", "Am gleichen Wochentag") : "—";
                      }
                      if ((field === "prerequisites" || field === "followups") && Array.isArray(value)) {
                        const names = value.map(Number).map((taskId) => allAvailableTasks.find((candidate: any) => candidate.id === taskId)?.name ?? `#${taskId}`);
                        return names.length > 0 ? names.join(", ") : "—";
                      }
                      return Array.isArray(value) ? value.join(", ") : value === null ? "—" : value === true ? t("common:yes", "Ja") : value === false ? t("common:no", "Nein") : String(value);
                    };
                    const formatDueDateTime = (dateValue: unknown, timeValue: unknown) => {
                      if (!dateValue) return "—";
                      const rawDate = String(dateValue).slice(0, 10);
                      const rawTime = typeof timeValue === "string" && timeValue ? timeValue.slice(0, 5) : String(dateValue).includes("T") ? String(dateValue).slice(11, 16) : "";
                      const date = new Date(`${rawDate}T${rawTime || "00:00"}:00`);
                      return Number.isNaN(date.getTime()) ? `${rawDate}${rawTime ? `, ${rawTime} Uhr` : ""}` : `${format(date, "dd.MM.yyyy")}${rawTime ? `, ${rawTime} Uhr` : ""}`;
                    };
                    const formatRecurrence = (source: Record<string, unknown>) => {
                      const frequency = source.frequency;
                      if (source.irregularRecurrence || source.repeatUnit === "irregular") return t("repeat.irregular", "Unregelmäßig / eigene Termine");
                      if (!frequency || frequency === "once") return t("repeat.none", "Keine Wiederholung");
                      const interval = Number(source.repeatInterval ?? 1) || 1;
                      const unit = source.repeatUnit;
                      const unitLabel = unit === "days" ? t("repeat.days", "Tage") : unit === "weeks" ? t("repeat.weeks", "Wochen") : unit === "months" ? t("repeat.months", "Monate") : frequency === "daily" ? t("repeat.days", "Tage") : frequency === "weekly" ? t("repeat.weeks", "Wochen") : t("repeat.months", "Monate");
                      const base = t("repeat.every", { interval, unit: unitLabel, defaultValue: `Alle ${interval} ${unitLabel}` });
                      if ((unit === "months" || frequency === "monthly") && source.monthlyRecurrenceMode === "same_weekday") return `${base} – ${t("repeat.sameWeekday", "am gleichen Wochentag")}`;
                      if (unit === "months" || frequency === "monthly") return `${base} – ${t("repeat.sameDate", "am gleichen Kalendertag")}`;
                      return base;
                    };
                    const formatRotationSchedule = (value: unknown) => {
                      if (!Array.isArray(value) || value.length === 0) return [] as string[];
                      return value.map((entry: any) => {
                        const dateValue = entry.specialDate || entry.occurrenceDate || entry.date;
                        const dateText = dateValue ? formatDueDateTime(dateValue, null) : t("dialog.noDate", "Kein Datum");
                        const memberNames = Array.isArray(entry.members)
                          ? entry.members.map((assignment: any) => ownMembers.find((candidate) => candidate.id === Number(assignment.memberId))?.memberName ?? `#${assignment.memberId}`).join(", ")
                          : "";
                        const special = entry.isSpecial && entry.specialName ? ` – ${entry.specialName}` : "";
                        const skipped = entry.isSkipped ? ` (${t("dialog.skipped", "übersprungen")})` : "";
                        return `${dateText}: ${memberNames || "—"}${special}${skipped}`;
                      });
                    };
                    const currentRecurrence: Record<string, unknown> = {
                      frequency: task.frequency, repeatInterval: task.repeatInterval, repeatUnit: task.repeatUnit,
                      irregularRecurrence: (task as any).irregularRecurrence, monthlyRecurrenceMode: task.monthlyRecurrenceMode,
                    };
                    const currentDue = { dueDate: task.dueDate, dueTime: task.dueDate ? format(new Date(task.dueDate), "HH:mm") : null };
                    const changedEntries = buildProposalDisplayEntries(payload);
                    return (
                      <div key={proposal.id} className="space-y-2 rounded-md border bg-background p-3">
                        <p className="text-sm"><strong>{proposal.proposedByMemberName}</strong> {t("dialog.suggests", "schlägt vor:")}</p>
                        <div className="space-y-1">
                          {changedEntries.map(([field, proposedValue]) => {
                            const currentValue = field === "__recurrence" ? currentRecurrence : field === "__dueDate" ? currentDue : field === "rotationSchedule" ? rotationScheduleData : (task as any)[field];
                            const descriptionDiff = field === "description"
                              ? getWordDiff(String(currentValue ?? ""), String(proposedValue ?? ""))
                              : null;
                            const isRecurrence = field === "__recurrence";
                            const isDueDate = field === "__dueDate";
                            const isRotationSchedule = field === "rotationSchedule";
                            const previousRotation = isRotationSchedule ? formatRotationSchedule(currentValue) : [];
                            const proposedRotation = isRotationSchedule ? formatRotationSchedule(proposedValue) : [];
                            return (
                              <div key={field} className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-sm">
                                <strong>{isRecurrence ? t("dialog.frequency", "Wiederholung") : isDueDate ? t("dialog.dueDate", "Fälligkeitsdatum") : fieldLabels[field] ?? field}:</strong>{" "}
                                {descriptionDiff ? (
                                  <span className="leading-6">
                                    {descriptionDiff.map((part, index) => (
                                      <span key={`${part.type}-${index}`} className={part.type === "removed" ? "bg-red-100 text-red-800 line-through" : part.type === "added" ? "bg-green-100 font-medium text-green-800" : ""}>{part.value}</span>
                                    ))}
                                  </span>
                                ) : isRecurrence ? (
                                  <><span className="mr-1 text-muted-foreground line-through">{formatRecurrence(currentRecurrence)}</span><span className="font-medium text-amber-900">→ {formatRecurrence({ ...currentRecurrence, ...payload })}</span></>
                                ) : isDueDate ? (
                                  <><span className="mr-1 text-muted-foreground line-through">{formatDueDateTime(currentDue.dueDate, currentDue.dueTime)}</span><span className="font-medium text-amber-900">→ {formatDueDateTime(payload.dueDate, payload.dueTime)}</span></>
                                ) : isRotationSchedule ? (
                                  <div className="mt-1 space-y-1">
                                    {previousRotation.length > 0 && <div className="text-muted-foreground line-through">{previousRotation.map((line, index) => <div key={`old-${index}`}>{line}</div>)}</div>}
                                    <div className="font-medium text-amber-900">{proposedRotation.map((line, index) => <div key={`new-${index}`}>{line}</div>)}</div>
                                  </div>
                                ) : (
                                  <>
                                    {currentValue !== undefined && <span className="mr-1 text-muted-foreground line-through">{valueText(currentValue, field)}</span>}
                                    <span className="font-medium text-amber-900">→ {valueText(proposedValue, field)}</span>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        {proposal.note && <p className="text-sm text-muted-foreground">{proposal.note}</p>}
                        {canReviewProposals && (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="outline" onClick={() => reviewTaskChangeProposalMutation.mutate({ householdId: household.householdId, taskId: task.id, proposalId: proposal.id, memberId: member.memberId, decision: "rejected" })}>{t("dialog.rejectProposal", "Ablehnen")}</Button>
                            <Button size="sm" onClick={() => reviewTaskChangeProposalMutation.mutate({ householdId: household.householdId, taskId: task.id, proposalId: proposal.id, memberId: member.memberId, decision: "approved" })}>{t("dialog.approveProposal", "Annehmen")}</Button>
                          </div>
                        )}
                        {proposal.proposedByMemberId === member.memberId && (
                          <div className="flex justify-end">
                            <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setProposalToWithdraw(proposal.id)}>
                              {t("dialog.withdrawProposal", "Vorschlag zurückziehen")}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="details">{t("dialog.tabDetails")}</TabsTrigger>
                <TabsTrigger value="history">
                  <HistoryIcon className="h-4 w-4 mr-2" />
                  {t("dialog.tabHistory")} ({taskHistory.length})
                </TabsTrigger>
              </TabsList>
              
              <TabsContent value="details" className="space-y-4 mt-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-lg font-semibold"><ProjectVarText text={task.name} variables={projectVariables[task.projectIds?.[0] ?? -1]} /></h3>
                    {Array.isArray(task.variableInputNames) && task.variableInputNames.length > 0 ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        disabled={!hasDirectPermission}
                        onClick={() => setShowTaskVariableInputDialog(true)}
                      >
                        <ClipboardPenLine className="mr-1.5 h-3.5 w-3.5" />
                        {t("tasks:variableInput.open", "Variablen eingeben")}
                      </Button>
                    ) : taskProjectId && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        onClick={() => {
                          const values = Object.fromEntries(((taskProjectData?.planVariables ?? []) as any[]).map((variable) => [variable.name, variable.value ?? ""]));
                          setTaskProjectVariableValues(values);
                          setShowProjectVariablesDialog(true);
                        }}
                      >
                        <Variable className="h-3.5 w-3.5 mr-1.5" />
                        {t("plankiste:project.enterVariables", "Variablen eingeben")}
                      </Button>
                    )}
                  </div>
                  {task.description && (
                    <p className="text-sm text-muted-foreground mt-2"><ProjectVarText text={task.description} variables={projectVariables[task.projectIds?.[0] ?? -1]} /></p>
                  )}
                </div>

                <section className="space-y-3 border-t pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-semibold">{t("comments.title", "Kommentare")}</h4>
                    <span className="text-xs text-muted-foreground">{taskComments.length}</span>
                  </div>
                  {taskComments.length > 0 && (
                    <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                      {taskComments.map((comment) => (
                        <div key={comment.id} className="rounded-md bg-muted/55 px-3 py-2">
                          <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">{comment.memberName}</span>
                            <time>{format(new Date(comment.createdAt), "Pp", { locale: dateFnsLocale })}</time>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-sm">{comment.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="space-y-2">
                    <Textarea
                      value={commentDraft}
                      onChange={(event) => setCommentDraft(event.target.value)}
                      placeholder={t("comments.placeholder", "Kommentar schreiben …")}
                      rows={2}
                      maxLength={2000}
                    />
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        disabled={!member?.memberId || !commentDraft.trim() || addTaskCommentMutation.isPending}
                        onClick={() => {
                          if (!task || !household || !member || !commentDraft.trim()) return;
                          addTaskCommentMutation.mutate({
                            householdId: household.householdId,
                            taskId: task.id,
                            memberId: member.memberId,
                            content: commentDraft.trim(),
                          });
                        }}
                      >
                        {t("comments.add", "Kommentar hinzufügen")}
                      </Button>
                    </div>
                  </div>
                </section>

                {assignedMemberIds.length > 0 && (
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">
                      <span className="text-muted-foreground">{t("dialog.responsible")}:</span>{" "}
                      <strong>{assignedMemberNames}</strong>
                    </span>
                  </div>
                )}

                {task.dueDate && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">
                      <span className="text-muted-foreground">
                        {(task.enableRepeat || task.repeatUnit) ? t("dialog.nextOccurrence") : t("dialog.dueLabel")}
                      </span>{" "}
                      <strong>
                        {format(new Date(task.dueDate), i18n.language === "de" ? "PPP 'um' HH:mm 'Uhr'" : "PPP 'at' HH:mm", { locale: dateFnsLocale })}
                      </strong>
                    </span>
                  </div>
                )}

                {/* End date display */}
                {task.dueDate && ((task.durationDays && task.durationDays > 0) || (task.durationMinutes && task.durationMinutes > 0)) && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">
                      <span className="text-muted-foreground">{t("fields.taskEnd", "Terminende")}:</span>{" "}
                      <strong>
                        {(() => {
                          const start = new Date(task.dueDate);
                          const daysInMs = (task.durationDays || 0) * 24 * 60 * 60 * 1000;
                          const minutesInMs = (task.durationMinutes || 0) * 60 * 1000;
                          const end = new Date(start.getTime() + daysInMs + minutesInMs);
                          return format(end, i18n.language === "de" ? "PPP 'um' HH:mm 'Uhr'" : "PPP 'at' HH:mm", { locale: dateFnsLocale });
                        })()}
                      </strong>
                    </span>
                  </div>
                )}

                {(task.enableRepeat || task.repeatUnit) && (
                  <div className="flex items-center gap-2">
                    <Repeat className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">
                      <span className="text-muted-foreground">{t("dialog.repeatLabel")}:</span>{" "}
                      <strong>
                        {task.repeatUnit === "irregular" 
                          ? t("repeat.irregular")
                          : task.repeatUnit === "months"
                            ? (() => {
                                const base = t("repeat.monthly", "Monatlich");
                                if (task.monthlyRecurrenceMode === "same_weekday") {
                                  const occurrenceLabels: Record<number, string> = {
                                    1: t("repeat.first", "1."),
                                    2: t("repeat.second", "2."),
                                    3: t("repeat.third", "3."),
                                    4: t("repeat.fourth", "4."),
                                    5: t("weekdays.last", "Letzter"),
                                  };
                                  const weekdayLabels: Record<number, string> = {
                                    0: t("weekdays.sunday", "Sonntag"),
                                    1: t("weekdays.monday", "Montag"),
                                    2: t("weekdays.tuesday", "Dienstag"),
                                    3: t("weekdays.wednesday", "Mittwoch"),
                                    4: t("weekdays.thursday", "Donnerstag"),
                                    5: t("weekdays.friday", "Freitag"),
                                    6: t("weekdays.saturday", "Samstag"),
                                  };
                                  const occLabel = occurrenceLabels[task.monthlyOccurrence ?? 1] ?? "";
                                  const dayLabel = weekdayLabels[task.monthlyWeekday ?? 1] ?? "";
                                  return `${base} (${occLabel} ${dayLabel})`;
                                }
                                return base;
                              })()
                            : t("repeat.every", { interval: task.repeatInterval, unit: task.repeatUnit === "days" ? t("repeat.days") : task.repeatUnit === "weeks" ? t("repeat.weeks") : t("repeat.months") })}
                      </strong>
                    </span>
                  </div>
                )}

                {/* Kommende Termine */}
                {(task.enableRepeat || task.repeatUnit) && rotationScheduleData && rotationScheduleData.length > 0 && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setIsUpcomingTermineExpanded(!isUpcomingTermineExpanded)}
                      className="flex items-center gap-2 w-full text-left hover:opacity-70 transition-opacity"
                    >
                      <ChevronDown className={`h-4 w-4 transition-transform ${isUpcomingTermineExpanded ? 'rotate-0' : '-rotate-90'}`} />
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <Calendar className="h-4 w-4" />
                        {t("dialog.upcomingOccurrences")}
                      </div>
                    </button>
                    {isUpcomingTermineExpanded && (
                      <UpcomingOccurrencesTable
                      occurrences={rotationSchedule
                        .map((occ: any, index: number) => {
                        const memberNames = occ.members
                          .map((m: any) => members.find(mem => mem.memberId === m.memberId)?.memberName)
                          .filter((name: string | undefined): name is string => name !== undefined && name !== null);
                        
                        // Use specialDate for special occurrences and irregular appointments
                        let calculatedDate: Date | undefined;
                        if (occ.specialDate) {
                          calculatedDate = new Date(occ.specialDate);
                        }
                        // For regular appointments, calculate date if not already set
                        if (!calculatedDate && task.dueDate && task.repeatUnit !== "irregular") {
                          const baseDate = new Date(task.dueDate);
                          const interval = task.repeatInterval || 1;
                          const occNum = occ.occurrenceNumber - 1; // 0-indexed for calculation
                          
                          if (task.repeatUnit === "days") {
                            calculatedDate = new Date(baseDate);
                            calculatedDate.setDate(baseDate.getDate() + (interval * occNum));
                          } else if (task.repeatUnit === "weeks") {
                            calculatedDate = new Date(baseDate);
                            calculatedDate.setDate(baseDate.getDate() + (interval * 7 * occNum));
                          } else if (task.repeatUnit === "months") {
                            if (task.monthlyRecurrenceMode === "same_weekday") {
                              // First occurrence always uses the exact due date
                              if (occNum === 0) {
                                calculatedDate = new Date(baseDate);
                              } else {
                                // Calculate based on user-selected weekday occurrence (e.g., "3rd Monday")
                                const targetMonth = baseDate.getMonth() + (interval * occNum);
                                const targetYear = baseDate.getFullYear() + Math.floor(targetMonth / 12);
                                const normalizedMonth = targetMonth % 12;
                                
                                // Use stored monthlyWeekday and monthlyOccurrence values
                                const weekday = task.monthlyWeekday ?? baseDate.getDay();
                                const occurrence = task.monthlyOccurrence ?? Math.ceil(baseDate.getDate() / 7);
                                
                                // Find the Nth occurrence of the weekday in target month
                                calculatedDate = new Date(targetYear, normalizedMonth, 1);
                                let count = 0;
                                
                                while (calculatedDate.getMonth() === normalizedMonth) {
                                  if (calculatedDate.getDay() === weekday) {
                                    count++;
                                    if (count === occurrence) {
                                      break;
                                    }
                                  }
                                  calculatedDate.setDate(calculatedDate.getDate() + 1);
                                }
                                
                                // If we couldn't find the occurrence (e.g., 5th Monday doesn't exist), use last occurrence
                                if (calculatedDate.getMonth() !== normalizedMonth) {
                                  calculatedDate.setDate(calculatedDate.getDate() - 7);
                                }
                              }
                            } else {
                              // Same date mode
                              calculatedDate = new Date(baseDate);
                              calculatedDate.setMonth(baseDate.getMonth() + (interval * occNum));
                            }
                          }
                        }
                        
                        return {
                          occurrenceNumber: occ.occurrenceNumber,
                          date: calculatedDate,
                          time: task.dueDate ? format(new Date(task.dueDate), "HH:mm") : undefined,
                          responsiblePersons: memberNames,
                          memberIds: occ.members.filter((m: any) => m.memberId !== 0).map((m: any) => m.memberId),
                          notes: occ.notes,
                          isSkipped: occ.isSkipped || false,
                          isSpecial: occ.isSpecial || false,
                          specialName: occ.specialName,
                          _index: index,
                          _hasSpecialFeatures: memberNames.length > 0 || (occ.notes && occ.notes.trim().length > 0) || occ.isSpecial
                        };
                      })
                      .filter((occ: any) => {
                        // For irregular repeat mode: show all occurrences (they are all manually entered)
                        if (task.repeatUnit === "irregular") return true;
                        // For regular repeat mode: always show first 3 occurrences
                        if (occ._index < 3) return true;
                        // Show occurrences with assigned people, notes, or special features
                        return occ._hasSpecialFeatures;
                      })
                      .sort((a: any, b: any) => {
                        // Sort chronologically by date
                        const dateA = a.date ? new Date(a.date).getTime() : Infinity;
                        const dateB = b.date ? new Date(b.date).getTime() : Infinity;
                        return dateA - dateB;
                      })}
                    members={members}
                    requiredPersons={task.requiredPersons || 1}
                    onMembersChange={(occurrenceNumber, memberIds) => {
                      const updated = rotationSchedule.map((occ: any) => {
                        if (occ.occurrenceNumber !== occurrenceNumber) return occ;
                        const newMembers = memberIds.map((id, i) => ({ position: i + 1, memberId: id }));
                        return { ...occ, members: newMembers };
                      });
                      handleRotationScheduleChange(updated);
                      // Auto-save immediately
                      if (task?.id) {
                        setRotationScheduleMutation.mutate({
                          taskId: task.id,
                          householdId: household?.householdId,
                          memberId: member?.memberId,
                          schedule: updated.map((o: any) => ({
                            occurrenceNumber: o.occurrenceNumber,
                            members: o.members.filter((m: any) => m.memberId !== 0),
                            notes: o.notes,
                            isSkipped: o.isSkipped,
                            isSpecial: o.isSpecial,
                            specialName: o.specialName,
                            specialDate: o.specialDate,
                          })),
                        });
                      }
                    }}
                    onNotesChange={(occurrenceNumber, notes) => {
                      const updated = rotationSchedule.map((occ: any) =>
                        occ.occurrenceNumber === occurrenceNumber ? { ...occ, notes } : occ
                      );
                      handleRotationScheduleChange(updated);
                      // Auto-save immediately
                      if (task?.id) {
                        setRotationScheduleMutation.mutate({
                          taskId: task.id,
                          householdId: household?.householdId,
                          memberId: member?.memberId,
                          schedule: updated.map((o: any) => ({
                            occurrenceNumber: o.occurrenceNumber,
                            members: o.members.filter((m: any) => m.memberId !== 0),
                            notes: o.notes,
                            isSkipped: o.isSkipped,
                            isSpecial: o.isSpecial,
                            specialName: o.specialName,
                            specialDate: o.specialDate,
                          })),
                        });
                      }
                    }}
                    />
                    )}
                  </div>
                )}

                {task.enableRotation && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm">
                        <span className="text-muted-foreground">{t("fields.rotation", "Rotation")}:</span>{" "}
                        <strong>{task.requiredPersons} {t("fields.personsPerRoundShort", "Person(en) pro Durchgang")}</strong>
                      </span>
                    </div>
                    

                  </div>
                )}

                {sharedHouseholds.length > 0 && (
                  <div className="space-y-2 p-3 border rounded-lg bg-blue-50 dark:bg-blue-950">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-blue-700 dark:text-blue-300" />
                      <span className="text-sm font-semibold text-blue-700 dark:text-blue-300">
                        Geteilt mit {sharedHouseholds.length} Haushalt{sharedHouseholds.length > 1 ? 'en' : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sharedHouseholds.map((sh: any) => (
                        <Badge key={sh.id} variant="outline" className="bg-white dark:bg-blue-900">
                          {sh.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                             {task.projectIds && task.projectIds.length > 0 && (
                  <div className="space-y-2">
                    <Badge variant="outline">{t("dialog.projectTask")}</Badge>
                    <div className="flex flex-wrap gap-2">
                      {task.projectIds.map(projectId => {
                        const project = projects.find(p => p.id === projectId);
                        return project ? (
                          <Button
                            key={projectId}
                            variant="link"
                            className="p-0 h-auto text-sm"
                            onClick={() => {
                              onOpenChange(false);
                              window.location.href = `/projects#project-${projectId}`;
                            }}
                          >
                            → {project.name}
                          </Button>
                        ) : null;
                      })}
                    </div>
                  </div>
                )}

                {task.completed && (
                  <div className="flex items-center gap-2">
                    <Badge variant="default" className="bg-green-500">
                      <Check className="h-3 w-3 mr-1" />
                      {t("tasks:status.completed")}
                    </Badge>
                  </div>
                )}

                {/* Creation Info */}
                {(task.createdBy || task.createdAt) && (
                  <div className="border-t pt-4 mt-4">
                    <div className="text-xs text-muted-foreground space-y-1">
                      {task.createdBy && (
                        <div>
                          {t("dialog.createdBy")}: <strong>{ownMembers.find(m => m.id === task.createdBy)?.memberName || members.find(m => m.memberId === task.createdBy)?.memberName || t("dialog.unknown")}</strong>
                        </div>
                      )}
                      {task.createdAt && (
                        <div>
                          {t("dialog.createdAt")}: <strong>{format(new Date(task.createdAt), i18n.language === "de" ? "PPP 'um' HH:mm 'Uhr'" : "PPP 'at' HH:mm", { locale: dateFnsLocale })}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Linked Shopping Items */}
                {linkedShoppingItems.length > 0 && (
                  <div className="border-t pt-4 mt-4">
                    <h4 className="text-sm font-semibold mb-3">{t("tasks:linkedShoppingList", "Verknüpfte Einkaufsliste")} ({linkedShoppingItems.length})</h4>
                    <div className="space-y-2">
                      {linkedShoppingItems.map((item: any) => (
                        <button
                          key={item.id}
                          onClick={() => {
                            setSelectedShoppingItem(item);
                            setShowShoppingItemDetail(true);
                          }}
                          className="flex items-center gap-2 text-sm p-2 bg-muted rounded w-full text-left hover:bg-muted/80 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4 text-green-500" />
                          <span className="font-medium">{item.name}</span>
                          {item.details && <span className="text-muted-foreground">• {item.details}</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Required Items Section for repeating tasks (multi-column by occurrence) */}
                {task && rotationSchedule.length > 0 && task.repeatUnit && (
                  <RequiredItemsSection
                    taskId={task.id}
                    householdId={task.householdId ?? 0}
                    taskName={task.name}
                    members={members.map(m => ({ id: m.memberId, name: m.memberName }))}
                    rotationSchedule={[...rotationSchedule].sort((a, b) => {
                      const dateA = (a.specialDate || a.date) ? new Date(a.specialDate || a.date!).getTime() : Infinity;
                      const dateB = (b.specialDate || b.date) ? new Date(b.specialDate || b.date!).getTime() : Infinity;
                      return dateA - dateB;
                    })}
                    onItemAdded={() => {
                      // Invalidate queries to reload items
                      utils.taskOccurrenceItems.getTaskOccurrenceItems.invalidate({ taskId: task.id });
                    }}
                  />
                )}

                {/* Required Items Section for non-repeating tasks (single column) */}
                {task && !task.repeatUnit && (
                  <SimpleRequiredItemsSection
                    taskId={task.id}
                    householdId={task.householdId ?? 0}
                    taskName={task.name}
                  />
                )}
                
                {/* Dependencies */}
                {taskDependencies && (taskDependencies.prerequisites.length > 0 || taskDependencies.followups.length > 0) && (
                  <div className="border-t pt-4 mt-4">
                    <h4 className="text-sm font-semibold mb-3">{t("dialog.taskLinks")}</h4>
                    
                    {taskDependencies.prerequisites.length > 0 && (
                      <div className="mb-3">
                        <Label className="text-xs text-muted-foreground">{t("dialog.prerequisites")}</Label>
                        <div className="space-y-1 mt-1">
                          {taskDependencies.prerequisites.map((prereq: any) => (
                            <Button
                              key={prereq.id}
                              variant="ghost"
                              size="sm"
                              className="h-auto py-1 px-2 text-xs justify-start w-full"
                              onClick={() => {
                                if (onNavigateToTask) {
                                  onNavigateToTask(prereq.id);
                                }
                              }}
                            >
                              → {prereq.name}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {taskDependencies.followups.length > 0 && (
                      <div>
                        <Label className="text-xs text-muted-foreground">{t("dialog.followUpTasks")}</Label>
                        <div className="space-y-1 mt-1">
                          {taskDependencies.followups.map((followup: any) => (
                            <Button
                              key={followup.id}
                              variant="ghost"
                              size="sm"
                              className="h-auto py-1 px-2 text-xs justify-start w-full"
                              onClick={() => {
                                if (onNavigateToTask) {
                                  onNavigateToTask(followup.id);
                                }
                              }}
                            >
                              → {followup.name}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Action Buttons */}
                {!isEditing && (
                  <div className="border-t pt-4 mt-4">
                    <h4 className="text-sm font-semibold mb-3">{t("dialog.actionsSection")}</h4>
                    <div className="grid grid-cols-2 gap-2">
                      {task.isCompleted || task.completed ? (
                        <Button
                          variant="outline"
                          className="w-full"
                          onClick={() => {
                            if (!household || !member) return;
                            restoreTask.mutate({
                              taskId: task.id,
                              householdId: household.householdId,
                              memberId: member.memberId,
                              isCompleted: false,
                            });
                          }}
                          disabled={restoreTask.isPending}
                        >
                          <RotateCcw className="h-4 w-4 mr-2" />
                          {t("tasks:actions.restore")}
                        </Button>
                      ) : (
                        <>
                          <Button
                            variant="default"
                            className="w-full"
                            onClick={async () => {
                              // For recurring tasks: check if next occurrence is skipped
                              if ((task.enableRepeat || task.repeatUnit) && task.dueDate && household && member) {
                                try {
                                  const check = await utils.client.tasks.checkNextOccurrence.query({
                                    taskId: task.id,
                                    householdId: household.householdId,
                                  });
                                  if (check.skippedCount > 0) {
                                    setSkipCompleteInfo(check);
                                    setSkipCompleteWarnOpen(true);
                                    return;
                                  }
                                } catch {
                                  // ignore check errors, proceed normally
                                }
                              }
                              setShowCompleteDialog(true);
                            }}
                          >
                            <CheckCircle2 className="h-4 w-4 mr-2" />
                            {(task.enableRepeat || task.repeatUnit) ? t("dialog.completeOccurrence") : t("common:actions.complete")}
                          </Button>
                          <Button
                            variant="outline"
                            className="w-full"
                            onClick={() => setShowMilestoneDialog(true)}
                          >
                            <Target className="h-4 w-4 mr-2" />
                            {t("dialog.milestone")}
                          </Button>
                          <Button
                            variant="outline"
                            className="w-full"
                            onClick={() => setShowReminderDialog(true)}
                          >
                            <Bell className="h-4 w-4 mr-2" />
                            {t("dialog.sendReminder")}
                          </Button>
                          {!showDeleteConfirm ? (
                            <Button
                              variant="outline"
                              className="w-full text-destructive hover:bg-destructive hover:text-destructive-foreground border-destructive/40"
                              onClick={() => setShowDeleteConfirm(true)}
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              {t("common:actions.delete", "Löschen")}
                            </Button>
                          ) : (
                            <div className="col-span-2 flex gap-2 items-center p-2 rounded-lg bg-destructive/10 border border-destructive/30">
                              <span className="text-xs text-destructive flex-1">{t("messages.confirmDelete")}</span>
                              <Button
                                variant="destructive"
                                size="sm"
                                disabled={deleteTaskMutation.isPending}
                                onClick={() => {
                                  if (!household || !member) return;
                                  deleteTaskMutation.mutate({
                                    taskId: task.id,
                                    householdId: household.householdId,
                                    memberId: member.memberId,
                                  });
                                }}
                              >
                                {t("common:actions.confirmDelete", "Ja, löschen")}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setShowDeleteConfirm(false)}
                              >
                                {t("common:actions.cancel", "Abbrechen")}
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </TabsContent>
              
              <TabsContent value="history" className="space-y-4 mt-4">
                {/* Sub-tab selector */}
                <div className="flex gap-1 border-b pb-2">
                  <button
                    onClick={() => setHistorySubTab("activities")}
                    className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${
                      historySubTab === "activities"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent"
                    }`}
                  >
                    <HistoryIcon className="h-3.5 w-3.5 inline mr-1.5" />
                    Aktivitäten ({taskHistory.filter((a: any) => a.action !== 'completed').length})
                  </button>
                  <button
                    onClick={() => setHistorySubTab("past_appointments")}
                    className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${
                      historySubTab === "past_appointments"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent"
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5 inline mr-1.5" />
                    Vergangene Termine ({taskHistory.filter((a: any) => a.action === 'completed' || a.action === 'skipped').length})
                  </button>
                </div>

                {/* Activities sub-tab */}
                {historySubTab === "activities" && (
                  <>
                    {taskHistory.filter((a: any) => a.action !== 'completed').length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <HistoryIcon className="h-12 w-12 mx-auto mb-2 opacity-50" />
                        <p>{t("dialog.noHistory")}</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {taskHistory.filter((a: any) => a.action !== 'completed').map((activity: any) => {
                          const activityMember = ownMembers.find(m => m.id === activity.memberId) || members.find(m => m.memberId === activity.memberId);
                          const fieldChanges = activity.metadata?.fieldChanges as Record<string, any> | undefined;
                          const fieldLabels: Record<string, string> = {
                            name: t("dialog.taskName", "Aufgabenname"), description: t("dialog.description", "Beschreibung"),
                            assignedTo: t("dialog.responsible", "Verantwortlich"), dueDate: t("dialog.dueDate", "Fälligkeitsdatum"),
                            frequency: t("dialog.frequency", "Wiederholung"), repeatInterval: t("dialog.repeatInterval", "Intervall"),
                            repeatUnit: t("dialog.repeatUnit", "Einheit"), enableRotation: t("dialog.enableRotation", "Verantwortung rotieren"),
                            requiredPersons: t("dialog.requiredPersons", "Benötigte Personen"), projectIds: t("dialog.projects", "Projekte"),
                            sharedHouseholdIds: t("dialog.sharedHouseholds", "Geteilte Haushalte"), nonResponsiblePermission: t("dialog.nonResponsiblePermission", "Berechtigung"),
                            customFrequencyDays: t("dialog.customFrequencyDays", "Benutzerdefiniertes Intervall"),
                            irregularRecurrence: t("dialog.irregularRecurrence", "Unregelmäßige Wiederholung"),
                            monthlyRecurrenceMode: t("dialog.monthlyRecurrence", "Monatliche Wiederholung"),
                            monthlyWeekday: t("dialog.monthlyWeekday", "Monatlicher Wochentag"),
                            monthlyOccurrence: t("dialog.monthlyOccurrence", "Monatliches Vorkommen"),
                            durationDays: t("dialog.durationDays", "Dauer in Tagen"), durationMinutes: t("dialog.durationMinutes", "Dauer in Minuten"),
                          };
                          const formatHistoryValue = (field: string, change: any, direction: "old" | "new") => {
                            return formatTaskHistoryValue(
                              t,
                              field,
                              getHistoryChangeValue(change, direction),
                              (id) => ownMembers.find((candidate) => candidate.id === Number(id))?.memberName ?? `#${id}`,
                            );
                          };
                          return (
                            <div key={activity.id} className="border rounded-lg p-4 space-y-2">
                              <div className="flex items-start justify-between">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                    <Badge variant="outline" className="max-w-[calc(100%-6.5rem)] whitespace-normal break-words py-1 text-center text-xs leading-tight sm:max-w-none">
                                      {formatActivityAction(t, activity.action)}
                                    </Badge>
                                    <span className="ml-auto w-[5.75rem] shrink-0 text-right text-xs leading-tight text-muted-foreground">
                                      {format(new Date(activity.createdAt), i18n.language === "de" ? "PPP 'um' HH:mm 'Uhr'" : "PPP 'at' HH:mm", { locale: dateFnsLocale })}
                                    </span>
                                  </div>
                                  <p className="text-sm">{activity.description}</p>
                                  {fieldChanges && Object.keys(fieldChanges).length > 0 && (
                                    <div className="mt-2 space-y-1 rounded-md bg-muted/50 p-2 text-xs">
                                      {Object.entries(fieldChanges).map(([field, change]) => (
                                        <div key={field} className="break-words">
                                          <strong>{fieldLabels[field] ?? field}:</strong>{" "}
                                          <span className="text-muted-foreground line-through">{formatHistoryValue(field, change, "old")}</span>
                                          <span className="mx-1">→</span>
                                          <span className="font-medium text-green-700">{formatHistoryValue(field, change, "new")}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {activity.comment && (
                                    <p className="text-sm text-muted-foreground mt-2 italic">"{activity.comment}"</p>
                                  )}
                                  {activityMember && (
                                    <p className="text-xs text-muted-foreground mt-1">von {activityMember.memberName}</p>
                                  )}
                                </div>
                              </div>
                              {activity.photoUrls && activity.photoUrls.length > 0 && (
                                <div className="grid grid-cols-3 gap-2 mt-3">
                                  {activity.photoUrls.map((photo: {url: string, filename: string}, idx: number) => (
                                    <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border">
                                      <img src={photo.url} alt={photo.filename} className="w-full h-full object-cover cursor-pointer hover:opacity-90" onClick={() => { setViewerPhotos(activity.photoUrls); setViewerPhotoIndex(idx); setShowPhotoViewer(true); }} />
                                    </div>
                                  ))}
                                </div>
                              )}
                              {activity.fileUrls && activity.fileUrls.length > 0 && (
                                <div className="space-y-2 mt-3">
                                  {activity.fileUrls.map((file: {url: string, filename: string}, idx: number) => (
                                    <button key={idx} onClick={() => { setViewerPDF(file); setShowPDFViewer(true); }} className="flex items-center gap-2 p-2 rounded-lg border hover:border-primary hover:bg-accent/5 transition-colors w-full text-left">
                                      <FileText className="h-5 w-5 text-red-600 shrink-0" />
                                      <span className="text-sm truncate">{file.filename}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {/* Past appointments sub-tab */}
                {historySubTab === "past_appointments" && (
                  <>
                    {taskHistory.filter((a: any) => a.action === 'completed' || a.action === 'skipped').length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <Calendar className="h-12 w-12 mx-auto mb-2 opacity-50" />
                        <p>{t("tasks:dialog.noPastOccurrences", "Noch keine vergangenen Termine")}</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {taskHistory
                          .filter((a: any) => a.action === 'completed' || a.action === 'skipped')
                          .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                          .map((activity: any) => {
                          const activityMember = ownMembers.find(m => m.id === activity.memberId) || members.find(m => m.memberId === activity.memberId);
                          const meta = activity.metadata || {};
                          const occ = meta.occurrence || {};
                          const isSkipped = activity.action === 'skipped';
                          const isSpecial = occ.isSpecial || false;
                          const specialName = occ.specialName;
                          const originalDate = isSkipped
                            ? (meta.skippedDate ? new Date(meta.skippedDate) : new Date(activity.createdAt))
                            : (meta.originalDueDate ? new Date(meta.originalDueDate) : new Date(activity.createdAt));
                          const isExpanded = expandedHistoryIds.has(activity.id);
                          const hasDetails = !!(activity.comment || (activity.photoUrls && activity.photoUrls.length > 0) || (occ.memberNames && occ.memberNames.length > 0) || activityMember || isSpecial);
                          return (
                            <div key={activity.id} className={`border rounded-lg overflow-hidden ${isSkipped ? 'border-gray-200 bg-gray-50' : 'border-border'}`}>
                              {/* Header row – always visible */}
                              <div
                                className="flex items-center gap-2 p-3 cursor-pointer select-none"
                                onClick={() => hasDetails && toggleHistoryExpand(activity.id)}
                              >
                                <div className="flex-1 flex items-center gap-2 flex-wrap min-w-0">
                                  {isSkipped ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 bg-gray-200 rounded px-1.5 py-0.5">
                                      <X className="h-3 w-3" /> Ausgelassen
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-100 rounded px-1.5 py-0.5">
                                      <Check className="h-3 w-3" /> Erledigt
                                    </span>
                                  )}
                                  <span className="text-sm font-medium">
                                    {format(originalDate, i18n.language === "de" ? "dd.MM.yyyy" : "MM/dd/yyyy")}
                                  </span>
                                  {isSpecial && specialName && (
                                    <Badge className="text-xs bg-amber-100 text-amber-800 border-amber-300">⭐ {specialName}</Badge>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {isSkipped ? (
                                    <button
                                      onClick={e => { e.stopPropagation(); if (task && household && member) { restoreSkippedMutation.mutate({ taskId: task.id, householdId: household.householdId, memberId: member.memberId, dateToRestore: format(originalDate, 'yyyy-MM-dd') }); } }}
                                      className="p-1.5 rounded hover:bg-green-100 text-muted-foreground hover:text-green-700 text-xs"
                                      title="Auslassen rückgängig"
                                    >
                                      <ArrowLeft className="h-3.5 w-3.5" />
                                    </button>
                                  ) : null}
                                  <button
                                    onClick={e => { e.stopPropagation(); if (confirm("Diesen Eintrag aus dem Verlauf löschen?")) { deleteActivityMutation.mutate({ activityId: activity.id, householdId: household?.householdId ?? 0 }); } }}
                                    className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                                    title="Löschen"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                  {hasDetails && (
                                    <span className="text-muted-foreground">{isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</span>
                                  )}
                                </div>
                              </div>
                              {/* Expandable details */}
                              {isExpanded && hasDetails && (
                                <div className="px-3 pb-3 pt-0 border-t text-sm space-y-1.5">
                                  {activityMember && (
                                    <p className="text-xs text-muted-foreground">{t("tasks:dialog.completedByLabel", "Abgeschlossen von:")} <span className="font-medium">{activityMember.memberName}</span></p>
                                  )}
                                  {occ.memberNames && occ.memberNames.length > 0 && (
                                    <p className="text-xs text-muted-foreground">{t("tasks:dialog.responsible", "Verantwortlich:")}: <span className="font-medium">{occ.memberNames.join(", ")}</span></p>
                                  )}
                                  {activity.comment && (
                                    <p className="text-xs text-muted-foreground italic">"{activity.comment}"</p>
                                  )}
                                  {activity.photoUrls && activity.photoUrls.length > 0 && (
                                    <div className="flex gap-1 mt-1 flex-wrap">
                                      {activity.photoUrls.slice(0, 5).map((photo: {url: string, filename: string}, idx: number) => (
                                        <div key={idx} className="w-12 h-12 rounded overflow-hidden border cursor-pointer" onClick={() => { setViewerPhotos(activity.photoUrls); setViewerPhotoIndex(idx); setShowPhotoViewer(true); }}>
                                          <img src={photo.url} alt={photo.filename} className="w-full h-full object-cover" />
                                        </div>
                                      ))}
                                      {activity.photoUrls.length > 5 && <span className="text-xs text-muted-foreground self-center">+{activity.photoUrls.length - 5}</span>}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </TabsContent>
              </Tabs>
            </>
          )}
        </div>

        <DialogFooter>
          {isEditing ? (
            <>
              <Button variant="outline" onClick={handleCancel}>
                <X className="h-4 w-4 mr-2" />
                {t("common:actions.cancel")}
              </Button>
              <Button onClick={handleSave} disabled={!name || updateTask.isPending || proposeTaskChangeMutation.isPending}>
                <Check className="h-4 w-4 mr-2" />
                {isProposalEditing ? t("dialog.sendProposal", "Vorschlag senden") : t("common:actions.save")}
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={handleClose}>
              {t("common:actions.close")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    
    {/* Action Dialogs */}
    {task && household && member && (
      <>
         <CompleteTaskDialog
           open={showCompleteDialog}
           onOpenChange={setShowCompleteDialog}
           task={{
             id: task.id,
             name: task.name,
             description: task.description || undefined,
             isRecurring: Boolean(task.repeatUnit),
             dueDate: task.dueDate ? new Date(task.dueDate) : undefined,
             isSpecialOccurrence: (() => {
               // The current occurrence is the chronologically earliest non-skipped entry.
               // Special occurrences use specialDate; regular ones use calculated date from task.dueDate.
               if (!rotationSchedule || !task.dueDate) return false;
               const taskDueDate = new Date(task.dueDate);
               const nonSkipped = rotationSchedule.filter((occ: any) => !occ.isSkipped);
               const getEffDate = (occ: any) => {
                 if (occ.isSpecial && occ.specialDate) return new Date(occ.specialDate);
                 const steps = occ.occurrenceNumber - 1;
                 const d = new Date(taskDueDate);
                 if (task.repeatUnit === 'days') d.setDate(d.getDate() + (task.repeatInterval || 1) * steps);
                 else if (task.repeatUnit === 'weeks') d.setDate(d.getDate() + (task.repeatInterval || 1) * 7 * steps);
                 else if (task.repeatUnit === 'months') d.setMonth(d.getMonth() + (task.repeatInterval || 1) * steps);
                 return d;
               };
               const sorted = [...nonSkipped].sort((a: any, b: any) => getEffDate(a).getTime() - getEffDate(b).getTime());
               const currentOcc = sorted[0];
               return currentOcc?.isSpecial === true && currentOcc?.specialDate != null;
             })(),
             specialName: (() => {
               if (!rotationSchedule || !task.dueDate) return undefined;
               const taskDueDate = new Date(task.dueDate);
               const nonSkipped = rotationSchedule.filter((occ: any) => !occ.isSkipped);
               const getEffDate = (occ: any) => {
                 if (occ.isSpecial && occ.specialDate) return new Date(occ.specialDate);
                 const steps = occ.occurrenceNumber - 1;
                 const d = new Date(taskDueDate);
                 if (task.repeatUnit === 'days') d.setDate(d.getDate() + (task.repeatInterval || 1) * steps);
                 else if (task.repeatUnit === 'weeks') d.setDate(d.getDate() + (task.repeatInterval || 1) * 7 * steps);
                 else if (task.repeatUnit === 'months') d.setMonth(d.getMonth() + (task.repeatInterval || 1) * steps);
                 return d;
               };
               const sorted = [...nonSkipped].sort((a: any, b: any) => getEffDate(a).getTime() - getEffDate(b).getTime());
               const currentOcc = sorted[0];
               if (currentOcc?.isSpecial === true) return currentOcc?.specialName || undefined;
               return undefined;
             })(),
           }}
          taskId={task.id}
          linkedShoppingItems={linkedShoppingItems}
          onComplete={async (data) => {
            if (!household || !member) return;
            try {
              const result = await utils.client.tasks.completeTask.mutate({
                taskId: task.id,
                householdId: household.householdId,
                memberId: member.memberId,
                comment: data.comment,
                balanceEfforts: data.balanceEfforts,
                photoUrls: data.photoUrls,
                fileUrls: data.fileUrls,
                shoppingItemsToInventory: data.shoppingItemsToInventory,
              });
              setShowCompleteDialog(false);
              setActiveTab("history");
              
              // Invalidate all relevant queries
              await utils.tasks.list.invalidate();
              await utils.activities.getByTaskId.invalidate();
              await utils.tasks.getRotationSchedule.invalidate({ taskId: task.id });
              await utils.taskOccurrenceItems.getTaskOccurrenceItems.invalidate({ taskId: task.id });
              
              // For recurring tasks: refetch the updated task from server
              // instead of assuming isCompleted: true
              if (result.isRecurring) {
                const refreshedTasks = await utils.tasks.list.fetch({ householdId: household.householdId });
                const updatedTask = refreshedTasks.find((t: any) => t.id === task.id);
                if (updatedTask && onTaskUpdated) {
                  onTaskUpdated(updatedTask);
                }
                toast.success(t("messages.completedRecurring"));
              } else {
                if (onTaskUpdated) {
                  onTaskUpdated({ ...task, isCompleted: true, completed: true });
                }
                toast.success(t("messages.completed"));
              }
            } catch (error: any) {
              console.error('[TaskDetailDialog] completeTask error:', error);
              toast.error(error.message || t("messages.completeError"));
              throw error; // Der Abschlussdialog darf einen fehlgeschlagenen Abschluss nicht als Erfolg behandeln.
            }
          }}
        />
        
        <MilestoneDialog
          open={showMilestoneDialog}
          onOpenChange={setShowMilestoneDialog}
          task={{
            id: task.id,
            name: task.name,
            description: task.description || undefined,
          }}
          onAddMilestone={async (data) => {
            if (!household || !member) return;
            await utils.client.tasks.addMilestone.mutate({
              taskId: task.id,
              householdId: household.householdId,
              memberId: member.memberId,
              comment: data.comment,
              balanceEfforts: data.balanceEfforts,
              photoUrls: data.photoUrls,
              fileUrls: data.fileUrls,
            });
            setShowMilestoneDialog(false);
            setActiveTab("history");
            utils.activities.getByTaskId.invalidate();
            toast.success(t("messages.milestoneDocumented"));
          }}
        />
        
        <ReminderDialog
          open={showReminderDialog}
          onOpenChange={setShowReminderDialog}
          task={{
            id: task.id,
            name: task.name,
            description: task.description || undefined,
            assignedTo: task.assignedTo && task.assignedTo.length > 0 
              ? task.assignedTo.map(id => ownMembers.find(m => m.id === id)?.memberName).filter(Boolean).join(", ")
              : undefined,
          }}
          onSendReminder={async (data) => {
            if (!household || !member) return;
            await utils.client.tasks.sendReminder.mutate({
              taskId: task.id,
              householdId: household.householdId,
              memberId: member.memberId,
              comment: data.comment,
            });
            setShowReminderDialog(false);
            setActiveTab("history");
            utils.activities.getByTaskId.invalidate();
            toast.success(t("messages.reminderSentShort"));
          }}
        />
      </>
    )}
    
    {/* Shopping Item Detail Dialog */}
    {showShoppingItemDetail && selectedShoppingItem && (
      <Dialog open={showShoppingItemDetail} onOpenChange={setShowShoppingItemDetail}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("shopping:itemDetails", "Artikel-Details")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-lg">{selectedShoppingItem.name}</h3>
            </div>
            
            {selectedShoppingItem.details && (
              <div>
                <Label className="text-muted-foreground">{t("dialog.tabDetails")}</Label>
                <p className="text-sm">{selectedShoppingItem.details}</p>
              </div>
            )}
            
            {selectedShoppingItem.photoUrls && selectedShoppingItem.photoUrls.length > 0 && (
              <div>
                <Label className="text-muted-foreground">{t("dialog.photos")}</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {(() => {
                    const normalizePhotoUrls = (photoUrls: any): Array<{ url: string; filename: string }> => {
                      if (!photoUrls || !Array.isArray(photoUrls)) return [];
                      return photoUrls.map((item: any) => {
                        if (typeof item === 'object' && item.url && item.filename) {
                          return item;
                        }
                        if (typeof item === 'string') {
                          const filename = item.split('/').pop() || 'unknown.jpg';
                          return { url: item, filename };
                        }
                        return { url: String(item), filename: 'unknown.jpg' };
                      });
                    };
                    return normalizePhotoUrls(selectedShoppingItem.photoUrls).map((photo, index) => (
                      <img 
                        key={index} 
                        src={photo.url} 
                        alt={photo.filename} 
                        className="w-24 h-24 object-cover rounded cursor-pointer hover:opacity-80"
                        onClick={() => window.open(photo.url, '_blank')}
                      />
                    ));
                  })()}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={() => setShowShoppingItemDetail(false)}>
              {t("common:actions.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )}
    
    {/* Photo Viewer */}
    <PhotoViewer
      photos={viewerPhotos}
      initialIndex={viewerPhotoIndex}
      open={showPhotoViewer}
      onOpenChange={setShowPhotoViewer}
    />
    
    {/* PDF Viewer */}
    {viewerPDF && (
      <PDFViewer
        url={viewerPDF.url}
        filename={viewerPDF.filename}
        open={showPDFViewer}
        onOpenChange={setShowPDFViewer}
      />
    )}

    {/* Warning: dueDate is a skipped date */}
    {/* Skip-chain warning before completing a recurring task */}
    <AlertDialog open={proposalToWithdraw !== null} onOpenChange={(open) => { if (!open) setProposalToWithdraw(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("dialog.withdrawProposalTitle", "Vorschlag zurückziehen?")}</AlertDialogTitle>
          <AlertDialogDescription>{t("dialog.withdrawProposalDescription", "Der Änderungsvorschlag wird zurückgezogen und kann danach nicht mehr angenommen werden.")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common:actions.cancel", "Abbrechen")}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => {
              if (proposalToWithdraw && household && task && member) {
                withdrawTaskChangeProposalMutation.mutate({ householdId: household.householdId, taskId: task.id, proposalId: proposalToWithdraw, memberId: member.memberId });
              }
              setProposalToWithdraw(null);
            }}
          >
            {t("dialog.withdrawProposal", "Vorschlag zurückziehen")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog open={skipCompleteWarnOpen} onOpenChange={setSkipCompleteWarnOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <span className="text-orange-500">⚠️</span>
            {t("calendar:skipChainWarning.title", "Folgetermine werden übersprungen")}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>
              <p className="mb-2">
                {t("calendar:skipChainWarning.body", "Beim Abschluss werden {{count}} Termin(e) übersprungen:", { count: skipCompleteInfo?.skippedCount ?? 0 })}
              </p>
              {skipCompleteInfo && skipCompleteInfo.skippedOccurrenceDates.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-muted-foreground">
                  {skipCompleteInfo.skippedOccurrenceDates.map((d: string) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
              {skipCompleteInfo?.nextDate && (
                <p className="text-sm text-muted-foreground">
                  {t("calendar:skipChainWarning.nextDate", "Nächster offener Termin: {{date}}", { date: skipCompleteInfo.nextDate.split('T')[0] })}
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => { setSkipCompleteWarnOpen(false); setSkipCompleteInfo(null); }}>
            {t("common:actions.cancel", "Abbrechen")}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setSkipCompleteWarnOpen(false);
              setSkipCompleteInfo(null);
              setShowCompleteDialog(true);
            }}
          >
            {t("calendar:skipChainWarning.confirm", "Trotzdem abschließen")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    {/* Standalone Special Occurrence Dialog - independent of enableRotation */}
    <Dialog open={showSpecialOccurrenceDialog} onOpenChange={(open) => {
      setShowSpecialOccurrenceDialog(open);
      if (!open) {
        setSpecialOccurrenceName("");
        setSpecialOccurrenceDate(undefined);
      }
    }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Star className="h-5 w-5 text-yellow-500" />
            {t("tasks:detail.specialAppointment", "Sondertermin")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>{t("tasks:repeat.specialName", "Name des Sondertermins")}</Label>
            <Input
              value={specialOccurrenceName}
              onChange={(e) => setSpecialOccurrenceName(e.target.value)}
              placeholder={t("tasks:repeat.specialNamePlaceholder", "z.B. Weihnachtsputz")}
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label>{t("tasks:fields.dueDate", "Datum")}</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start text-left font-normal">
                  <Calendar className="mr-2 h-4 w-4" />
                  {specialOccurrenceDate
                    ? format(specialOccurrenceDate, "dd.MM.yyyy", { locale: dateFnsLocale })
                    : t("tasks:fields.selectDate", "Datum auswählen")}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CalendarComponent
                  mode="single"
                  selected={specialOccurrenceDate}
                  onSelect={setSpecialOccurrenceDate}
                  locale={dateFnsLocale}
                />
              </PopoverContent>
            </Popover>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setShowSpecialOccurrenceDialog(false)}>
            {t("common:actions.cancel", "Abbrechen")}
          </Button>
          <Button
            disabled={!specialOccurrenceName || !specialOccurrenceDate}
            onClick={async () => {
              if (!task?.id || !specialOccurrenceName || !specialOccurrenceDate || !household || !member) return;
              // Build new special occurrence and merge with existing schedule
              const newOcc = {
                occurrenceNumber: 1000 + rotationSchedule.filter((o: any) => o.isSpecial).length,
                members: [],
                notes: "",
                isSpecial: true,
                specialName: specialOccurrenceName,
                specialDate: specialOccurrenceDate,
              };
              const updatedSchedule = [...rotationSchedule, newOcc];
              try {
                await setRotationScheduleMutation.mutateAsync({
                  taskId: task.id,
                  householdId: household.householdId,
                  memberId: member.memberId,
                  schedule: updatedSchedule.map((o: any) => ({
                    occurrenceNumber: o.occurrenceNumber,
                    members: o.members || [],
                    notes: o.notes || "",
                    isSkipped: o.isSkipped || false,
                    isSpecial: o.isSpecial || false,
                    specialName: o.specialName || null,
                    specialDate: o.specialDate ? new Date(o.specialDate) : undefined,
                  })),
                });
                setShowSpecialOccurrenceDialog(false);
                setSpecialOccurrenceName("");
                setSpecialOccurrenceDate(undefined);
                toast.success(t("tasks:messages.specialOccurrenceAdded", "Sondertermin hinzugefügt"));
              } catch (error: any) {
                toast.error(error.message || t("tasks:messages.saveError", "Fehler beim Speichern"));
              }
            }}
            className="gap-2"
          >
            <Star className="h-4 w-4" />
            {t("common:actions.add", "Hinzufügen")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog open={skippedDateWarnOpen} onOpenChange={(open) => { setSkippedDateWarnOpen(open); if (!open) { setPendingSaveData(null); setSkipSaveInfo(null); } }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <span className="text-orange-500">⚠️</span>
            Termin wird übersprungen
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>
              {skipSaveInfo ? (
                <>
                  <p className="mb-2">
                    Termin <strong>{skipSaveInfo.skippedDate}</strong> wird übersprungen.
                  </p>
                  {skipSaveInfo.nextDate && (
                    <p className="text-sm text-muted-foreground">
                      Nächster Termin: <strong>{skipSaveInfo.nextDate}</strong>
                    </p>
                  )}
                  <p className="mt-2 text-sm">
                    Möchtest du die Änderungen trotzdem speichern?
                  </p>
                </>
              ) : (
                <p>{t("tasks:dialog.saveChangesConfirm", "Möchtest du die Änderungen speichern?")}</p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => { setPendingSaveData(null); setSkipSaveInfo(null); }}>
            {t("common:actions.cancel", "Abbrechen")}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={async () => {
              setSkippedDateWarnOpen(false);
              if (pendingSaveData) {
                await pendingSaveData();
              }
              setPendingSaveData(null);
              setSkipSaveInfo(null);
            }}
          >
            {t("common:actions.save", "Speichern")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <Dialog open={showProjectVariablesDialog} onOpenChange={setShowProjectVariablesDialog}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("plankiste:project.enterVariables", "Variablen eingeben")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 max-h-[60vh] overflow-y-auto">
          {((taskProjectData?.planVariables ?? []) as any[])
            .filter((variable) => !new RegExp(`VAR${variable.name}\\s*=`).test(variable.description ?? ""))
            .map((variable) => (
              <div key={variable.name} className="rounded-md border border-border p-3">
                <Label className="text-sm">{variable.alias || variable.name}</Label>
                {variable.unit && <span className="ml-2 text-xs text-muted-foreground">{variable.unit}</span>}
                <Input
                  className="mt-1.5"
                  value={taskProjectVariableValues[variable.name] ?? ""}
                  disabled={variable.locked}
                  onChange={(event) => setTaskProjectVariableValues((values) => ({ ...values, [variable.name]: event.target.value }))}
                />
                {variable.locked && <p className="mt-1 text-xs text-muted-foreground">{t("plankiste:variables.locked", "Diese Variable ist gesperrt.")}</p>}
              </div>
            ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setShowProjectVariablesDialog(false)}>{t("common:actions.cancel", "Abbrechen")}</Button>
          <Button
            disabled={updateTaskProjectVariablesMutation.isPending || !taskProjectId}
            onClick={() => updateTaskProjectVariablesMutation.mutate({
              projectId: taskProjectId!,
              planVariables: ((taskProjectData?.planVariables ?? []) as any[]).map((variable) => (
                new RegExp(`VAR${variable.name}\\s*=`).test(variable.description ?? "") || variable.locked
                  ? variable
                  : { ...variable, value: taskProjectVariableValues[variable.name] ?? variable.value }
              )),
            })}
          >
            {t("common:actions.save", "Speichern")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <TaskVariableInputDialog
      open={showTaskVariableInputDialog}
      onOpenChange={setShowTaskVariableInputDialog}
      task={task}
      variables={projectVariables[taskProjectId ?? -1]}
    />
  </>
  );
}
