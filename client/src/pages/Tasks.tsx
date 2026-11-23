import type { TaskCompletionData } from "@/components/CompleteTaskDialog";
import type { BalanceEffortDraftInput } from "../../../shared/balanceEffortDrafts";
import { useState, useEffect, useCallback, useMemo } from "react";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "sonner";
import { ArrowLeft, Plus, Trash2, CheckCircle2, CheckSquare, Target, Bell, Calendar, AlertCircle, RefreshCw, User, ChevronDown, ChevronRight, Users, ClipboardPenLine, FolderKanban, Layers } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { CompleteTaskDialog } from "@/components/CompleteTaskDialog";
import { MilestoneDialog } from "@/components/MilestoneDialog";
import { ReminderDialog } from "@/components/ReminderDialog";
import { TaskDetailDialog } from "@/components/TaskDetailDialog";
import { canDirectlyManageTask } from "../../../shared/taskPermissions";
import { BottomNav } from "@/components/BottomNav";
import { useTranslation } from "react-i18next";
import { topoSortTasks } from "@/lib/varParser";
import { Alert, AlertDescription } from "@/components/ui/alert";
import TaskDependencies from "@/components/TaskDependencies";
import { DatePickerInput } from "@/components/DatePickerInput";
import { TaskCategorySelector } from "@/components/TaskCategorySelector";
import { PlanTaskBanner } from "@/components/PlanTaskBanner";
import { ProjectVarText } from "@/components/ProjectVarText";
import { TaskVariableInputDialog } from "@/components/TaskVariableInputDialog";
import { isProjectRuntimeInputVariable } from "../../../shared/projectVariableAvailability";

export default function Tasks() {
  const { t } = useTranslation(["tasks", "common", "balance"]);
  const [, setLocation] = useLocation();
  const { household, member, isAuthenticated } = useCompatAuth();
  
  // Get URL search params
  const urlParams = new URLSearchParams(window.location.search);
  const taskIdFromUrl = urlParams.get('taskId');
  
  // Form state
  const [newTaskName, setNewTaskName] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [durationTime, setDurationTime] = useState("00:00"); // HH:MM format
  const [durationDays, setDurationDays] = useState("");
  const [selectedAssignees, setSelectedAssignees] = useState<number[]>([]);
  
  // Repeat options
  const [enableRepeat, setEnableRepeat] = useState(false);
  const [repeatInterval, setRepeatInterval] = useState("1");
  const [repeatUnit, setRepeatUnit] = useState<"days" | "weeks" | "months">("weeks");
  
  // Rotation options
  const [enableRotation, setEnableRotation] = useState(false);
  const [requiredPersons, setRequiredPersons] = useState("1");
  const [excludedMembers, setExcludedMembers] = useState<number[]>([]);
  
  // Project options
  const [isProjectTask, setIsProjectTask] = useState(false);
  const [selectedProjectIds, setSelectedProjectIds] = useState<number[]>([]);
  const [newTaskPhaseId, setNewTaskPhaseId] = useState("unphased");
  const [newTaskVariableInputNames, setNewTaskVariableInputNames] = useState<string[]>([]);
  const [createNewProject, setCreateNewProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDescription, setNewProjectDescription] = useState("");
  const [prerequisites, setPrerequisites] = useState<number[]>([]);
  const [followups, setFollowups] = useState<number[]>([]);

  // Sharing with neighbors states
  const [shareWithNeighbors, setShareWithNeighbors] = useState(false);
  const [sharedHouseholdIds, setSharedHouseholdIds] = useState<number[]>([]);
  const [nonResponsiblePermission, setNonResponsiblePermission] = useState<"full" | "milestones_reminders" | "view_only">("full");

  // Dialog states
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [milestoneDialogOpen, setMilestoneDialogOpen] = useState(false);
  const [reminderDialogOpen, setReminderDialogOpen] = useState(false);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [variableInputDialogOpen, setVariableInputDialogOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<any>(null);
  
  // Batch selection states
  const [batchMode, setBatchMode] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
  const [showBatchAssignDialog, setShowBatchAssignDialog] = useState(false);
  const [showBatchDeleteDialog, setShowBatchDeleteDialog] = useState(false);
  const [batchAssignTo, setBatchAssignTo] = useState<number | null>(null); // Single member for batch assign
  
  // Kategorie-State für neues Formular
  const [newTaskCategoryIds, setNewTaskCategoryIds] = useState<number[]>([]);

  // Filter and sorting states
  const [filterExpanded, setFilterExpanded] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "completed">("all");
  const [assigneeFilter, setAssigneeFilter] = useState<number | "all">("all");
  const [dueDateFilter, setDueDateFilter] = useState<"all" | "overdue" | "today" | "week" | "month">("all");
  const [sortBy, setSortBy] = useState<"dueDate" | "name" | "createdAt" | "topological">("dueDate");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [categoryFilter, setCategoryFilter] = useState<number[]>([]); // Kategorie-Filter (Mehrfachauswahl)
  const [groupByProjectPhase, setGroupByProjectPhase] = useState(false);
  const [expandedProjectGroups, setExpandedProjectGroups] = useState<Record<string, boolean>>({});
  const [expandedPhaseGroups, setExpandedPhaseGroups] = useState<Record<string, boolean>>({});
  
  const toggleTaskSelection = (taskId: number) => {
    setSelectedTaskIds(prev => 
      prev.includes(taskId) 
        ? prev.filter(id => id !== taskId)
        : [...prev, taskId]
    );
  };
  
  const selectAllTasks = () => {
    const incompleteTasks = tasks.filter(t => !t.isCompleted);
    setSelectedTaskIds(incompleteTasks.map(t => t.id));
  };
  
  const deselectAllTasks = () => {
    setSelectedTaskIds([]);
  };
  
  const exitBatchMode = () => {
    setBatchMode(false);
    setSelectedTaskIds([]);
  };


  const utils = trpc.useUtils();
  const { data: tasks = [], isLoading } = trpc.tasks.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );
  const projectIdsWithTasks = useMemo(() => Array.from(new Set(tasks.flatMap((task: any) => task.projectIds ?? []))), [tasks]);
  const projectIdsWithVariables = useMemo(
    () => Array.from(new Set([...projectIdsWithTasks, ...selectedProjectIds])),
    [projectIdsWithTasks, selectedProjectIds],
  );
  const projectIdsForGrouping = useMemo(
    () => Array.from(new Set([...projectIdsWithTasks, ...selectedProjectIds])),
    [projectIdsWithTasks, selectedProjectIds],
  );
  const { data: projectVariables = {} } = trpc.planProjects.getVariablesForProjects.useQuery(
    { projectIds: projectIdsWithVariables },
    { enabled: projectIdsWithVariables.length > 0 }
  );
  const { data: projectGroupingData = {} } = trpc.planProjects.getTaskGroupingData.useQuery(
    { projectIds: projectIdsForGrouping },
    { enabled: projectIdsForGrouping.length > 0 }
  );
  const renderTaskProjectText = (task: any, text: string | null | undefined) => (
    <ProjectVarText text={text} variables={projectVariables[task.projectIds?.[0] ?? -1]} />
  );
  const selectedProjectVariables = useMemo(() => Array.from(new Map(
    selectedProjectIds.flatMap((projectId) => (projectVariables[projectId] ?? [])
      .filter((variable: any) => isProjectRuntimeInputVariable(variable))
      .map((variable: any) => [variable.name, variable])),
  ).values()), [projectVariables, selectedProjectIds]);
  const newTaskPrimaryProjectId = selectedProjectIds[0];
  const newTaskProjectPhases = useMemo(() => {
    const grouping = newTaskPrimaryProjectId ? (projectGroupingData as Record<number, any>)[newTaskPrimaryProjectId] : undefined;
    return Array.isArray(grouping?.phases) ? grouping.phases : [];
  }, [newTaskPrimaryProjectId, projectGroupingData]);
  
  // Open task detail dialog if taskId is in URL
  useEffect(() => {
    if (taskIdFromUrl && household && !isLoading) {
      const linkedTaskId = Number(taskIdFromUrl);
      const task = Number.isInteger(linkedTaskId) && linkedTaskId > 0 ? tasks.find(t => t.id === linkedTaskId) : undefined;
      if (task) {
        setSelectedTask(task);
        setDetailDialogOpen(true);
      } else toast.error(t("balance:taskUnavailable"));
      // Auch erledigte Aufgaben kommen aus der ungefilterten Aufgabenabfrage.
      window.history.replaceState({}, '', '/tasks');
    }
  }, [taskIdFromUrl, tasks, isLoading, household, t]);

  const { data: members = [] } = trpc.household.getHouseholdMembers.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const { data: projects = [] } = trpc.projects.list.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const { data: connectedHouseholds = [] } = trpc.neighborhood.getConnectedHouseholds.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const { data: connectedMembers = [] } = trpc.neighborhood.getConnectedMembers.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household && shareWithNeighbors && sharedHouseholdIds.length > 0 }
  );

  const { data: availableTasks = [] } = trpc.projects.getAvailableTasks.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  // Kategorie-Zuordnungen für alle Aufgaben laden
  const { data: taskCategoryAssignments = [] } = trpc.tasks.getTaskCategoryAssignments.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  // Alle Kategorien des Haushalts laden (für Filterleiste)
  const { data: taskCategories = [] } = trpc.tasks.listCategories.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  // Load all dependencies once for all tasks
  const { data: dependencies = [] } = trpc.projects.getAllDependencies.useQuery(
    { householdId: household?.householdId ?? 0 },
    { enabled: !!household }
  );

  const createProjectMutation = trpc.projects.create.useMutation();
  const addDependenciesMutation = trpc.projects.addDependencies.useMutation();
  const assignTaskPhaseMutation = trpc.planProjects.assignTaskPhase.useMutation();
  const updateBidirectionalDependenciesMutation = trpc.projects.updateBidirectionalDependencies.useMutation({
    onSuccess: () => {
      utils.tasks.list.invalidate();
      utils.projects.getAllDependencies.invalidate();
      toast.success(t("tasks:messages.bidirectionalLinks"));
    },
    onError: () => {
      toast.error(t("tasks:messages.linkError"));
    },
  });

  const addMutation = trpc.tasks.add.useMutation({
    onError: () => {
      toast.error(t("tasks:messages.createError"));
    },
  });

  const deleteMutation = trpc.tasks.delete.useMutation({
    onSuccess: () => {
      utils.tasks.list.invalidate();
      utils.shopping.list.invalidate();
      toast.success(t("tasks:messages.taskDeleted"));
    },
  });
  
  // Batch mutations
  const batchDeleteMutation = trpc.tasks.batchDelete.useMutation({
    onSuccess: (data) => {
      utils.tasks.list.invalidate();
      toast.success(t("tasks:messages.deletedCount", { count: data.deletedCount }));
      exitBatchMode();
    },
    onError: () => {
      toast.error(t("tasks:messages.batchDeleteError"));
    },
  });
  
  const batchAssignMutation = trpc.tasks.batchAssign.useMutation({
    onSuccess: (data) => {
      utils.tasks.list.invalidate();
      toast.success(t("tasks:messages.assignedCount", { count: data.updatedCount }));
      exitBatchMode();
    },
    onError: () => {
      toast.error(t("tasks:messages.batchAssignError"));
    },
  });
  
  const batchCompleteMutation = trpc.tasks.batchComplete.useMutation({
    onSuccess: (data) => {
      utils.tasks.list.invalidate();
      toast.success(t("tasks:messages.completedCount", { count: data.completedCount }));
      exitBatchMode();
    },
    onError: () => {
      toast.error(t("tasks:messages.batchCompleteError"));
    },
  });

  const completeTaskMutation = trpc.tasks.completeTask.useMutation({
    onSuccess: (result) => {
      utils.tasks.list.invalidate();
      if (result.isRecurring) {
        toast.success(t("tasks:messages.completedRecurring"));
      } else {
        toast.success(t("tasks:messages.taskCompleted"));
      }
    },
    onError: () => {
      toast.error(t("tasks:messages.completeError"));
    },
  });

  const milestoneMutation = trpc.tasks.addMilestone.useMutation({
    onSuccess: () => {
      toast.success(t("tasks:messages.milestoneAdded"));
    },
    onError: () => {
      toast.error(t("tasks:messages.milestoneError"));
    },
  });

  const reminderMutation = trpc.tasks.sendReminder.useMutation({
    onSuccess: () => {
      toast.success(t("tasks:messages.reminderSent"));
    },
    onError: () => {
      toast.error(t("tasks:messages.reminderError"));
    },
  });

  const setTaskCategoriesMutation = trpc.tasks.setTaskCategories.useMutation({
    onSuccess: () => {
      utils.tasks.getTaskCategoryAssignments.invalidate();
    },
  });

  // Calculate available members for rotation
  const availableMembers = members.filter(m => !excludedMembers.includes(m.id));
  const availableCount = availableMembers.length;
  const requiredCount = parseInt(requiredPersons) || 0;
  
  // Validation error
  const rotationError = enableRotation && enableRepeat && requiredCount > 0 && availableCount < requiredCount
    ? t("tasks:messages.notEnoughMembers", "Nicht genügend verfügbare Mitglieder! Benötigt: {{required}}, Verfügbar: {{available}}", { required: requiredCount, available: availableCount })
    : null;

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household || !member) {
      toast.error(t("tasks:messages.noHousehold"));
      return;
    }
    if (!newTaskName.trim()) {
      toast.error(t("tasks:messages.nameRequired"));
      return;
    }

    if (rotationError) {
      toast.error(rotationError);
      return;
    }

    if (selectedAssignees.length === 0) {
      toast.error(t("tasks:messages.selectAtLeastOneAssignee", "Bitte wählen Sie mindestens einen Verantwortlichen"));
      return;
    }

    // Determine frequency based on repeat settings
    let frequency: "once" | "daily" | "weekly" | "monthly" | "custom" = "once";
    if (enableRepeat) {
      const interval = parseInt(repeatInterval) || 1;
      if (repeatUnit === "days" && interval === 1) frequency = "daily";
      else if (repeatUnit === "weeks" && interval === 1) frequency = "weekly";
      else if (repeatUnit === "months" && interval === 1) frequency = "monthly";
      else frequency = "custom";
    }

    try {
      let finalProjectIds = [...selectedProjectIds];

      // Create new project if requested
      if (isProjectTask && createNewProject) {
        const projectName = newProjectName.trim() || newTaskName.trim();
        const projectResult = await createProjectMutation.mutateAsync({
          householdId: household.householdId,
          memberId: member.memberId,
          name: projectName,
          description: newProjectDescription.trim() || undefined,
          endDate: dueDate || undefined,
          isNeighborhoodProject: false,
        });
        finalProjectIds = [projectResult.projectId];
      }

      // Create task
      const taskResult = await addMutation.mutateAsync({
        householdId: household.householdId,
        memberId: member.memberId,
        name: newTaskName.trim(),
        description: newTaskDescription.trim() || undefined,
        frequency,
        repeatInterval: enableRepeat ? parseInt(repeatInterval) || undefined : undefined,
        repeatUnit: enableRepeat ? repeatUnit : undefined,
        enableRotation: enableRepeat && enableRotation,
        requiredPersons: enableRepeat && enableRotation ? parseInt(requiredPersons) || undefined : undefined,
        excludedMembers: enableRepeat && enableRotation ? excludedMembers : undefined,
        dueDate: dueDate || undefined,
        dueTime: dueTime || undefined,
        durationDays: parseInt(durationDays) || 0,
        durationMinutes: (() => {
          const [hours, minutes] = durationTime.split(':').map(Number);
          return (hours || 0) * 60 + (minutes || 0);
        })(),
        assignedTo: selectedAssignees.length > 0 ? selectedAssignees : undefined, // Array of assignees
        projectIds: isProjectTask && finalProjectIds.length > 0 ? finalProjectIds : undefined,
        variableInputNames: isProjectTask && finalProjectIds.length > 0 ? newTaskVariableInputNames : [],
        sharedHouseholdIds: shareWithNeighbors ? sharedHouseholdIds : [],
        nonResponsiblePermission: shareWithNeighbors && sharedHouseholdIds.length > 0 ? nonResponsiblePermission : "full",
      });

      if (isProjectTask && finalProjectIds[0]) {
        await assignTaskPhaseMutation.mutateAsync({
          householdId: household.householdId,
          projectId: finalProjectIds[0],
          taskId: taskResult.id,
          phaseId: newTaskPhaseId === "unphased" ? null : newTaskPhaseId,
        });
        utils.planProjects.getTaskGroupingData.invalidate({ projectIds: finalProjectIds });
        utils.planProjects.getWithPlanData.invalidate({ projectId: finalProjectIds[0] });
      }

      // Kategorien zuweisen
      if (newTaskCategoryIds.length > 0) {
        await setTaskCategoriesMutation.mutateAsync({
          taskId: taskResult.id,
          categoryIds: newTaskCategoryIds,
        });
      }

      // Add dependencies if this is a project task
      if (isProjectTask && (prerequisites.length > 0 || followups.length > 0)) {
        await addDependenciesMutation.mutateAsync({
          taskId: taskResult.id,
          householdId: household!.householdId,
          prerequisites: prerequisites.length > 0 ? prerequisites : undefined,
          followups: followups.length > 0 ? followups : undefined,
        });

        // Prepare dependency links for confirmation dialog
        const dependencyLinks = [
          ...prerequisites.map((taskId) => {
            const task = tasks.find((t) => t.id === taskId);
            return {
              taskId,
              taskName: task?.name || `Aufgabe ${taskId}`,
              type: "prerequisite" as const,
            };
          }),
          ...followups.map((taskId) => {
            const task = tasks.find((t) => t.id === taskId);
            return {
              taskId,
              taskName: task?.name || `Aufgabe ${taskId}`,
              type: "followup" as const,
            };
          }),
        ];

        // Dependencies are already created
      }
      
      // Now invalidate and refetch all queries
      await utils.tasks.list.invalidate();
      await utils.projects.list.invalidate();
      await utils.projects.getAvailableTasks.invalidate();
      await utils.projects.getTaskDependencies.invalidate();
      await utils.projects.getAllDependencies.invalidate();
      
      // Refetch to ensure UI updates immediately
      const refreshedTasks = await utils.tasks.list.fetch({ householdId: household!.householdId });
      await utils.projects.getAllDependencies.fetch({ householdId: household!.householdId });
      
      // Reset form
      setNewTaskName("");
      setNewTaskDescription("");
      setDueDate("");
      setDueTime("");
      setSelectedAssignees([]);
      setEnableRepeat(false);
      setRepeatInterval("1");
      setRepeatUnit("weeks");
      setEnableRotation(false);
      setRequiredPersons("1");
      setExcludedMembers([]);
      setIsProjectTask(false);
      setSelectedProjectIds([]);
      setNewTaskPhaseId("unphased");
      setNewTaskVariableInputNames([]);
      setCreateNewProject(false);
      setNewProjectName("");
      setNewProjectDescription("");
      setPrerequisites([]);
      setFollowups([]);
      setNewTaskCategoryIds([]);
      
      // Find and open detail dialog for new task
      const newTask = refreshedTasks.find(t => t.id === taskResult.id);
      if (newTask) {
        // Prefetch dependencies for the new task before opening dialog
        if (newTask.projectIds && newTask.projectIds.length > 0) {
          await utils.projects.getTaskDependencies.fetch({ taskId: newTask.id });
        }
        setSelectedTask(newTask);
        setDetailDialogOpen(true);
      } else {
        toast.success(t("tasks:messages.created", "Aufgabe hinzugefügt"));
      }
    } catch (error: any) {
      toast.error(error.message || t("tasks:messages.createError", "Fehler beim Erstellen der Aufgabe"));
    }
  };

  const handleDelete = (taskId: number) => {
    if (!household || !member) return;
    if (confirm(t("tasks:messages.deleteConfirm", "Möchten Sie diese Aufgabe wirklich löschen?"))) {
      deleteMutation.mutate({
        taskId,
        householdId: household.householdId,
        memberId: member.memberId,
      });
    }
  };

  const handleCompleteTask = async (data: TaskCompletionData) => {
    if (!selectedTask || !household || !member) return;
    await completeTaskMutation.mutateAsync({
      taskId: selectedTask.id,
      householdId: household.householdId,
      memberId: member.memberId,
      comment: data.comment,
      balanceEfforts: data.balanceEfforts,
      photoUrls: data.photoUrls,
      fileUrls: data.fileUrls,
      shoppingItemsToInventory: data.shoppingItemsToInventory,
    });
  };

  const handleAddMilestone = async (data: { balanceEfforts?: BalanceEffortDraftInput[]; comment?: string; photoUrls: {url: string, filename: string}[]; fileUrls?: {url: string, filename: string}[] }) => {
    if (!selectedTask || !household || !member) return;
    await milestoneMutation.mutateAsync({
      taskId: selectedTask.id,
      householdId: household.householdId,
      memberId: member.memberId,
      comment: data.comment,
      balanceEfforts: data.balanceEfforts,
      photoUrls: data.photoUrls,
      fileUrls: data.fileUrls,
    });
  };

  const handleSendReminder = async (data: { comment?: string }) => {
    if (!selectedTask || !household || !member) return;
    await reminderMutation.mutateAsync({
      taskId: selectedTask.id,
      householdId: household.householdId,
      memberId: member.memberId,
      comment: data.comment,
    });
  };

  const toggleAssignee = (memberId: number) => {
    setSelectedAssignees(prev =>
      prev.includes(memberId)
        ? prev.filter(id => id !== memberId)
        : [...prev, memberId]
    );
  };

  const toggleExcludedMember = (memberId: number) => {
    setExcludedMembers(prev =>
      prev.includes(memberId)
        ? prev.filter(id => id !== memberId)
        : [...prev, memberId]
    );
  };

  const getMemberName = (memberId: number | null) => {
    if (!memberId) return t("tasks:messages.unassigned", "Nicht zugewiesen");
    const memberData = members.find((m) => m.id === memberId);
    return memberData?.memberName || t("common:messages.unknown", "Unbekannt");
  };
  
  const getMemberNames = (memberIds: number[] | number | string | null | undefined) => {
    if (memberIds === null || memberIds === undefined) return t("tasks:messages.unassigned", "Nicht zugewiesen");
    let ids: number[] = [];
    if (Array.isArray(memberIds)) {
      ids = memberIds;
    } else if (typeof memberIds === 'number') {
      ids = [memberIds];
    } else if (typeof memberIds === 'string') {
      try {
        const parsed = JSON.parse(memberIds);
        ids = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        ids = [];
      }
    }
    if (ids.length === 0) return t("tasks:messages.unassigned", "Nicht zugewiesen");
    return ids.map(id => {
      const memberData = members.find((m) => m.id === id);
      return memberData?.memberName || t("common:messages.unknown", "Unbekannt");
    }).join(", ");
  };
  
  // Filter and sort tasks
  const filteredAndSortedTasks = useMemo(() => {
    if (!tasks || tasks.length === 0) return [];
    let filtered = [...tasks];

    // Aufgaben einer noch nicht gestarteten Projektphase bleiben bis zum Phasenstart unsichtbar.
    filtered = filtered.filter((task: any) => {
      const projectId = task.projectIds?.[0] as number | undefined;
      if (!projectId) return true;
      const projectData = (projectGroupingData as Record<number, any>)[projectId];
      const planTask = (projectData?.taskItems ?? []).find((item: any) => item.id === (task.planTaskItemId ?? task.id));
      const phase = planTask?.phaseId ? (projectData?.phases ?? []).find((item: any) => item.id === planTask.phaseId) : null;
      return !phase || phase.status === "active" || phase.status === "completed";
    });
    
    // Status filter
    if (statusFilter === "open") {
      filtered = filtered.filter(t => !t.isCompleted);
    } else if (statusFilter === "completed") {
      filtered = filtered.filter(t => t.isCompleted);
    }
    
    // Assignee filter
    if (assigneeFilter !== "all") {
      filtered = filtered.filter(t => {
        const ids = Array.isArray(t.assignedTo) ? t.assignedTo : (t.assignedTo ? [t.assignedTo] : []);
        return ids.includes(assigneeFilter);
      });
    }
    
    // Due date filter
    if (dueDateFilter !== "all") {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const weekFromNow = new Date(today);
      weekFromNow.setDate(weekFromNow.getDate() + 7);
      const monthFromNow = new Date(today);
      monthFromNow.setMonth(monthFromNow.getMonth() + 1);
      
      filtered = filtered.filter(t => {
        if (!t.dueDate) return false;
        const dueDate = new Date(t.dueDate);
        
        if (dueDateFilter === "overdue") {
          return dueDate < today && !t.isCompleted;
        } else if (dueDateFilter === "today") {
          return dueDate.toDateString() === today.toDateString();
        } else if (dueDateFilter === "week") {
          return dueDate >= today && dueDate <= weekFromNow;
        } else if (dueDateFilter === "month") {
          return dueDate >= today && dueDate <= monthFromNow;
        }
        return true;
      });
    }
    
    // Kategorie-Filter
    if (categoryFilter.length > 0) {
      const taskIdsWithCategory = new Set(
        taskCategoryAssignments
          .filter(a => categoryFilter.includes(a.categoryId))
          .map(a => a.taskId)
      );
      filtered = filtered.filter(t => taskIdsWithCategory.has(t.id));
    }

    // Topologische Sortierung
    if (sortBy === "topological") {
      const tasksWithDeps = filtered.map(t => ({
        ...t,
        prerequisiteItemIds: dependencies
          .filter(d => d.taskId === t.id && d.dependencyType === "prerequisite")
          .map(d => ({ id: d.dependsOnTaskId })),
      }));
      return topoSortTasks(tasksWithDeps);
    }

    // Sort
    filtered.sort((a, b) => {
      let comparison = 0;
      
      if (sortBy === "dueDate") {
        const aDate = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
        const bDate = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
        comparison = aDate - bDate;
      } else if (sortBy === "name") {
        comparison = a.name.localeCompare(b.name);
      } else if (sortBy === "createdAt") {
        const aDate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bDate = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        comparison = aDate - bDate;
      }
      
      return sortDirection === "asc" ? comparison : -comparison;
    });
    
    return filtered;
  }, [tasks, statusFilter, assigneeFilter, dueDateFilter, sortBy, sortDirection, categoryFilter, taskCategoryAssignments, dependencies, projectGroupingData]);

  const projectPhaseGroups = useMemo(() => {
    type TaskGroup = { id: string; name: string; color?: string; order: number; tasks: any[] };
    type ProjectGroup = { id: number; name: string; phases: TaskGroup[] };
    const projectMap = new Map<number, ProjectGroup>();
    const standaloneTasks: any[] = [];

    for (const task of filteredAndSortedTasks as any[]) {
      const projectId = task.projectIds?.[0] as number | undefined;
      if (!projectId) {
        standaloneTasks.push(task);
        continue;
      }
      const projectData = (projectGroupingData as Record<number, any>)[projectId];
      const projectName = projectData?.name ?? projects.find((project: any) => project.id === projectId)?.name ?? t("tasks:projectGroups.unknownProject", "Unbekanntes Projekt");
      const planTask = (projectData?.taskItems ?? []).find((item: any) => item.id === (task.planTaskItemId ?? task.id));
      const phaseId = planTask?.phaseId ?? "__without_phase__";
      const phase = (projectData?.phases ?? []).find((item: any) => item.id === phaseId);
      const phaseName = phase?.name ?? t("tasks:projectGroups.withoutPhase", "Ohne Phase");
      const phaseKey = `${projectId}:${phaseId}`;

      let projectGroup = projectMap.get(projectId);
      if (!projectGroup) {
        projectGroup = { id: projectId, name: projectName, phases: [] };
        projectMap.set(projectId, projectGroup);
      }
      let phaseGroup = projectGroup.phases.find((group) => group.id === phaseKey);
      if (!phaseGroup) {
        phaseGroup = { id: phaseKey, name: phaseName, color: phase?.color, order: phase?.order ?? Number.MAX_SAFE_INTEGER, tasks: [] };
        projectGroup.phases.push(phaseGroup);
      }
      phaseGroup.tasks.push(task);
    }

    return {
      projects: Array.from(projectMap.values())
        .map((project) => ({ ...project, phases: [...project.phases].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      standaloneTasks,
    };
  }, [filteredAndSortedTasks, projectGroupingData, projects, t]);

  const taskListEntries = useMemo(() => {
    type ListEntry =
      | { type: "task"; key: string; task: any }
      | { type: "project"; key: string; id: number; name: string; count: number }
      | { type: "phase"; key: string; id: string; name: string; color?: string; count: number }
      | { type: "standalone"; key: string; count: number };
    if (!groupByProjectPhase) {
      return filteredAndSortedTasks.map((task: any) => ({ type: "task", key: `task-${task.id}`, task }) as ListEntry);
    }
    const entries: ListEntry[] = [];
    for (const project of projectPhaseGroups.projects) {
      entries.push({ type: "project", key: `project-${project.id}`, id: project.id, name: project.name, count: project.phases.reduce((sum, phase) => sum + phase.tasks.length, 0) });
      if (expandedProjectGroups[String(project.id)] === false) continue;
      for (const phase of project.phases) {
        entries.push({ type: "phase", key: `phase-${phase.id}`, id: phase.id, name: phase.name, color: phase.color, count: phase.tasks.length });
        if (expandedPhaseGroups[phase.id] === false) continue;
        phase.tasks.forEach((task) => entries.push({ type: "task", key: `task-${task.id}`, task }));
      }
    }
    if (projectPhaseGroups.standaloneTasks.length > 0) {
      entries.push({ type: "standalone", key: "standalone", count: projectPhaseGroups.standaloneTasks.length });
      projectPhaseGroups.standaloneTasks.forEach((task) => entries.push({ type: "task", key: `task-${task.id}`, task }));
    }
    return entries;
  }, [filteredAndSortedTasks, groupByProjectPhase, projectPhaseGroups, expandedProjectGroups, expandedPhaseGroups]);
  
  const resetFilters = () => {
    setStatusFilter("all");
    setAssigneeFilter("all");
    setDueDateFilter("all");
    setSortBy("dueDate");
    setSortDirection("asc");
    setCategoryFilter([]);
  };

  // Loading state if household or member not available
  if (!household || !member) {
    return (
      <AppLayout>
        <div className="container py-6 max-w-4xl">
          <div className="text-center py-12">
            <p className="text-muted-foreground">{t("common:loading")}</p>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="container py-6 max-w-4xl pb-24">
        <PageHeader
          icon={CheckSquare}
          iconColor="text-secondary"
          iconBg="bg-secondary/10"
          title={t("tasks:title")}
        />

        <PlanTaskBanner householdId={household.householdId} memberId={member.memberId} />

        <Card className="mb-6 shadow-md">
          <CardHeader>
            <CardTitle className="text-lg">{t("tasks:newTask")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddTask} className="space-y-4">
              {/* Task name */}
              <div className="space-y-2">
                <Label htmlFor="taskName">{t("tasks:fields.name")} *</Label>
                <Input
                  id="taskName"
                  value={newTaskName}
                  onChange={(e) => setNewTaskName(e.target.value)}
                  placeholder={t("tasks:fields.namePlaceholder")}
                  required
                />
              </div>

              {/* Show remaining fields only after name is entered */}
              {newTaskName.trim() && (
                <>
              {/* Description */}
              <div className="space-y-2">
                <Label htmlFor="taskDescription">{t("tasks:fields.description")}</Label>
                <Textarea
                  id="taskDescription"
                  value={newTaskDescription}
                  onChange={(e) => setNewTaskDescription(e.target.value)}
                  placeholder={t("tasks:fields.descriptionPlaceholder")}
                  rows={2}
                />
              </div>

              {/* Kategorien */}
              {household && member && (
                <TaskCategorySelector
                  householdId={household.householdId}
                  memberId={member.memberId}
                  selectedCategoryIds={newTaskCategoryIds}
                  onChange={setNewTaskCategoryIds}
                />
              )}

              {/* Date and time picker */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="dueDate">{t("tasks:fields.dueDate")}</Label>
                  <DatePickerInput
                    id="dueDate"
                    value={dueDate}
                    onChange={(val) => setDueDate(val)}
                    />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="dueTime">{t("common:time.label")}</Label>
                  <Input
                    id="dueTime"
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                  />
                </div>
              </div>

              {/* Duration fields */}
              <div className="grid grid-cols-2 gap-3 items-end">
                <div className="flex flex-col">
                  <Label htmlFor="durationDays" className="flex items-end" style={{minHeight: '2.5rem'}}>{t("tasks:fields.durationDaysLabel", "Dauer (Tage)")}</Label>
                  <Input
                    id="durationDays"
                    type="number"
                    min="0"
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    placeholder="0"
                    className="mt-2"
                  />
                </div>
                <div className="flex flex-col">
                  <Label htmlFor="durationTime" className="flex items-end" style={{minHeight: '2.5rem'}}>{t("tasks:fields.durationTime", "Dauer (Stunden:Minuten)")}</Label>
                  <Input
                    id="durationTime"
                    type="time"
                    value={durationTime}
                    onChange={(e) => setDurationTime(e.target.value)}
                    placeholder="00:00"
                    className="mt-2"
                  />
                </div>
              </div>

              {/* End date/time display */}
              {(dueDate && (parseInt(durationDays) > 0 || durationTime !== "00:00")) && (
                <div className="p-3 rounded-lg bg-muted/50 border border-border">
                  <p className="text-sm text-muted-foreground">
                    <strong>{t("tasks:fields.endDate", "Terminende")}:</strong>{" "}
                    {(() => {
                      const start = new Date(dueDate + (dueTime ? `T${dueTime}` : 'T00:00'));
                      const end = new Date(start);
                      end.setDate(end.getDate() + (parseInt(durationDays) || 0));
                      const [hours, minutes] = durationTime.split(':').map(Number);
                      end.setMinutes(end.getMinutes() + (hours || 0) * 60 + (minutes || 0));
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

              {/* Multiple assignees */}
              <div className="space-y-2">
                <Label>{t("tasks:fields.assigneesFirstOccurrence", "Verantwortliche für ersten Termin")} *</Label>
                <div className="grid grid-cols-2 gap-2">
                  {members.map((m) => (
                    <div key={m.id} className="flex items-center space-x-2 p-2 rounded-lg border hover:bg-muted/50 transition-colors">
                      <Checkbox
                        id={`assignee-${m.id}`}
                        checked={selectedAssignees.includes(m.id)}
                        onCheckedChange={() => toggleAssignee(m.id)}
                      />
                      <Label htmlFor={`assignee-${m.id}`} className="cursor-pointer flex-1">
                        {m.memberName}
                      </Label>
                    </div>
                  ))}
                  
                  {/* Connected household members (only when sharing is enabled AND households selected) */}
                  {shareWithNeighbors && sharedHouseholdIds.length > 0 && connectedMembers
                    .filter((cm: any) => {
                      // Filter out duplicates: if member exists in own household (same userId), don't show from connected
                      return !members.some((m: any) => {
                        // If both have userId and they match, it's a duplicate
                        if (m.userId && cm.userId && m.userId === cm.userId) {
                          return true;
                        }
                        // If both have NULL userId, check name to avoid duplicates
                        if (!m.userId && !cm.userId && m.memberName === cm.memberName) {
                          return true;
                        }
                        return false;
                      });
                    })
                    .map((m: any) => (
                    <div key={`connected-${m.id}`} className="flex items-center space-x-2 p-2 rounded-lg border bg-blue-50 dark:bg-blue-950 hover:bg-blue-100 dark:hover:bg-blue-900 transition-colors">
                      <Checkbox
                        id={`task-assignee-connected-${m.id}`}
                        checked={selectedAssignees.includes(m.id)}
                        onCheckedChange={() => toggleAssignee(m.id)}
                      />
                      <Label htmlFor={`task-assignee-connected-${m.id}`} className="cursor-pointer flex-1">
                        {m.memberName} <span className="text-xs text-muted-foreground">({m.householdName})</span>
                      </Label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Share with neighbors */}
              <div className="space-y-3 p-3 rounded-lg bg-muted/30">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="shareWithNeighbors"
                    checked={shareWithNeighbors}
                    onCheckedChange={(checked) => {
                      setShareWithNeighbors(checked as boolean);
                      if (!checked) setSharedHouseholdIds([]);
                    }}
                  />
                  <Label htmlFor="shareWithNeighbors" className="cursor-pointer font-medium">
                    {t("tasks:sharing.shareWithOtherHouseholds", t("tasks:sharing.shareWithNeighbors", "Mit anderen Haushalten teilen"))}
                  </Label>
                </div>
                {shareWithNeighbors && (
                  <div className="pl-6 space-y-2">
                    <Label className="text-sm text-muted-foreground">{t("tasks:sharing.selectHouseholds", "Haushalte auswählen")}:</Label>
                    <div className="grid grid-cols-1 gap-2">
                      {connectedHouseholds.map((household: any) => (
                        <div key={household.id} className="flex items-center space-x-2 p-2 rounded border bg-background">
                          <Checkbox
                            id={`household-${household.id}`}
                            checked={sharedHouseholdIds.includes(household.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSharedHouseholdIds([...sharedHouseholdIds, household.id]);
                              } else {
                                setSharedHouseholdIds(sharedHouseholdIds.filter(id => id !== household.id));
                              }
                            }}
                          />
                          <Label htmlFor={`household-${household.id}`} className="cursor-pointer flex-1">
                            {household.name}
                          </Label>
                        </div>
                      ))}
                    </div>
                    
                    {/* Permission selector for shared tasks */}
                    {sharedHouseholdIds.length > 0 && (
                      <div className="mt-3">
                        <Label className="text-sm text-muted-foreground mb-2 block">{t("tasks:sharing.permissionsLabel", "Berechtigungen für nicht-verantwortliche Mitglieder")}:</Label>
                        <Select value={nonResponsiblePermission} onValueChange={(value: any) => setNonResponsiblePermission(value)}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="full">{t("tasks:permissions.full", "Vollzugriff (alles bearbeiten)")}</SelectItem>
                            <SelectItem value="milestones_reminders">{t("tasks:permissions.milestonesReminders", "Zwischenziele & Erinnerungen")}</SelectItem>
                            <SelectItem value="view_only">{t("tasks:permissions.viewOnly", "Nur ansehen")}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Repeat checkbox */}
              <div className="flex items-center space-x-2 p-3 rounded-lg bg-muted/50">
                <Checkbox
                  id="enableRepeat"
                  checked={enableRepeat}
                  onCheckedChange={(checked) => setEnableRepeat(checked as boolean)}
                />
                <Label htmlFor="enableRepeat" className="cursor-pointer flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  {t("tasks:repeat.enable")}
                </Label>
              </div>

              {/* Repeat options (collapsible) */}
              {enableRepeat && (
                <div className="space-y-4 pl-6 border-l-2 border-primary/20">
                  {/* Repeat interval */}
                  <div className="space-y-2">
                    <Label>{t("tasks:repeat.title")}</Label>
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
                          <SelectItem value="days">{t("tasks:repeat.days")}</SelectItem>
                          <SelectItem value="weeks">{t("tasks:repeat.weeks")}</SelectItem>
                          <SelectItem value="months">{t("tasks:repeat.months")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Rotation checkbox */}
                  <div className="flex items-center space-x-2 p-3 rounded-lg bg-muted/50">
                    <Checkbox
                      id="enableRotation"
                      checked={enableRotation}
                      onCheckedChange={(checked) => setEnableRotation(checked as boolean)}
                    />
                    <Label htmlFor="enableRotation" className="cursor-pointer">
                      {t("tasks:repeat.rotateResponsibility", "Verantwortung rotieren")}
                    </Label>
                  </div>

                  {/* Rotation options (collapsible) */}
                  {enableRotation && (
                    <div className="space-y-4 pl-6 border-l-2 border-primary/20">
                      {/* Required persons */}
                      <div className="space-y-2">
                        <Label htmlFor="requiredPersons">{t("tasks:fields.requiredPersons", "Regulär benötigte Personen")} *</Label>
                        <Input
                          id="requiredPersons"
                          type="number"
                          min="1"
                          value={requiredPersons}
                          onChange={(e) => setRequiredPersons(e.target.value)}
                          className="w-32"
                        />
                      </div>

                      {/* Excluded members */}
                      <div className="space-y-2">
                        <Label>{t("tasks:repeat.excludeFromRotation")}</Label>
                        <div className="grid grid-cols-2 gap-2">
                          {members.map((m) => (
                            <div key={m.id} className="flex items-center space-x-2 p-2 rounded-lg border hover:bg-muted/50 transition-colors">
                              <Checkbox
                                id={`exclude-${m.id}`}
                                checked={excludedMembers.includes(m.id)}
                                onCheckedChange={() => toggleExcludedMember(m.id)}
                              />
                              <Label htmlFor={`exclude-${m.id}`} className="cursor-pointer flex-1">
                                {m.memberName}
                              </Label>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Validation error */}
                      {rotationError && (
                        <Alert variant="destructive">
                          <AlertCircle className="h-4 w-4" />
                          <AlertDescription>{rotationError}</AlertDescription>
                        </Alert>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Project task checkbox */}
              <div className="flex items-center space-x-2 p-3 rounded-lg bg-muted/50">
                <Checkbox
                  id="isProjectTask"
                  checked={isProjectTask}
                  onCheckedChange={(checked) => setIsProjectTask(checked as boolean)}
                />
                <Label htmlFor="isProjectTask" className="cursor-pointer flex items-center gap-2">
                  <Target className="h-4 w-4" />
                  {t("tasks:linkTask", "Aufgabenverknüpfung")}
                </Label>
              </div>

              {/* Project options (collapsible) */}
              {isProjectTask && (
                <div className="space-y-4 pl-6 border-l-2 border-primary/20">
                  {/* Project assignment section */}
                  <div className="space-y-3">
                    <Label className="text-base font-semibold">{t("projects:assignment", "Projektzuordnung")}</Label>
                    
                    {/* Multi-select existing projects */}
                    <div className="space-y-2">
                      <Label className="text-sm">{t("projects:selectExisting", "Bestehende Projekte wählen")}</Label>
                      <div className="border rounded-md p-3 max-h-48 overflow-y-auto space-y-2">
                        {projects.length === 0 ? (
                          <p className="text-sm text-muted-foreground text-center py-4">
                            {t("projects:noProjects", "Keine Projekte verfügbar")}
                          </p>
                        ) : (
                          projects.map((project) => (
                            <div key={project.id} className="flex items-center space-x-2">
                              <Checkbox
                                id={`project-${project.id}`}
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
                                htmlFor={`project-${project.id}`}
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
                        <Select value={newTaskPhaseId} onValueChange={setNewTaskPhaseId}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unphased">{t("projects:phases.unphased", "Ohne Phase – sofort sichtbar")}</SelectItem>
                            {newTaskProjectPhases.map((phase: any) => <SelectItem key={phase.id} value={phase.id}>{phase.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        {newTaskProjectPhases.length === 0 && <p className="text-xs text-muted-foreground">{t("tasks:projectPhase.noPhases", "Für dieses Projekt wurden noch keine Phasen angelegt.")}</p>}
                      </div>
                    )}

                    {selectedProjectIds.length > 0 && (
                      <div className="space-y-2">
                        <Label className="text-sm">{t("tasks:variableInput.assignmentTitle", "Für diese Aufgabe zu dokumentierende Variablen")}</Label>
                        <p className="text-xs text-muted-foreground">
                          {t("tasks:variableInput.assignmentHint", "Diese Werte können auf der Aufgabenkarte oder beim Abschluss mit Notiz, Foto und PDF festgehalten werden.")}
                        </p>
                        <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border p-2">
                          {selectedProjectVariables.length === 0 ? (
                            <p className="p-2 text-xs text-muted-foreground">{t("tasks:variableInput.noProjectVariables", "Für das ausgewählte Projekt sind keine Variablen vorhanden.")}</p>
                          ) : selectedProjectVariables.map((variable: any) => (
                            <div key={variable.name} className="flex items-center gap-2 rounded p-1.5 hover:bg-muted/50">
                              <Checkbox
                                id={`new-task-variable-input-${variable.name}`}
                                checked={newTaskVariableInputNames.includes(variable.name)}
                                onCheckedChange={(checked) => setNewTaskVariableInputNames((current) => checked
                                  ? Array.from(new Set([...current, variable.name]))
                                  : current.filter((name) => name !== variable.name),
                                )}
                              />
                              <Label htmlFor={`new-task-variable-input-${variable.name}`} className="flex-1 cursor-pointer text-sm">
                                {variable.name}{variable.unit ? ` (${variable.unit})` : ""}
                              </Label>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Create new project inline */}
                    <div className="space-y-2 pt-2 border-t">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="createNewProject"
                          checked={createNewProject}
                          onCheckedChange={(checked) => setCreateNewProject(checked as boolean)}
                        />
                        <Label htmlFor="createNewProject" className="cursor-pointer text-sm font-medium">
                          {t("projects:createNew", "Neues Projekt erstellen")}
                        </Label>
                      </div>
                      {createNewProject && (
                        <div className="space-y-3 pl-6">
                          <div className="space-y-2">
                            <Label htmlFor="newProjectName" className="text-sm">{t("projects:fields.name", "Projektname")} *</Label>
                            <Input
                              id="newProjectName"
                              value={newProjectName}
                              onChange={(e) => setNewProjectName(e.target.value)}
                              placeholder={t("projects:fields.namePlaceholder")}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="newProjectDescription" className="text-sm">{t("projects:fields.description", "Projektbeschreibung")}</Label>
                            <Textarea
                              id="newProjectDescription"
                              value={newProjectDescription}
                              onChange={(e) => setNewProjectDescription(e.target.value)}
                              placeholder={t("projects:fields.descriptionPlaceholder")}
                              rows={2}
                            />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {t("projects:autoSelectHint", "Das neue Projekt wird automatisch ausgewählt. Zieltermin und Verantwortliche werden von der Aufgabe übernommen.")}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Task dependencies section */}
                  <div className="space-y-3">
                    <Label className="text-base font-semibold">{t("tasks:dependencies.title")}</Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Prerequisites */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">{t("tasks:dependencies.prerequisites")}</Label>
                        <p className="text-xs text-muted-foreground mb-2">
                          {t("tasks:dependencies.prerequisitesHint", "Aufgaben, die vorher erledigt sein müssen")}
                        </p>
                        <div className="space-y-1 max-h-48 overflow-y-auto border rounded-lg p-2">
                          {availableTasks.length === 0 ? (
                            <p className="text-xs text-muted-foreground p-2">{t("tasks:dependencies.noTasksAvailable", "Keine Aufgaben verfügbar")}</p>
                          ) : (
                            availableTasks.map((task) => (
                              <div key={`prereq-${task.id}`} className="flex items-center space-x-2 p-1.5 rounded hover:bg-muted/50">
                                <Checkbox
                                  id={`prereq-${task.id}`}
                                  checked={prerequisites.includes(task.id)}
                                  onCheckedChange={(checked) => {
                                    setPrerequisites(prev =>
                                      checked
                                        ? [...prev, task.id]
                                        : prev.filter(id => id !== task.id)
                                    );
                                  }}
                                />
                                <Label htmlFor={`prereq-${task.id}`} className="cursor-pointer text-sm flex-1">
                                  {task.name}
                                </Label>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Follow-ups */}
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">{t("tasks:dependencies.followups")}</Label>
                        <p className="text-xs text-muted-foreground mb-2">
                          {t("tasks:dependencies.followupsHint", "Aufgaben, die danach folgen sollen")}
                        </p>
                        <div className="space-y-1 max-h-48 overflow-y-auto border rounded-lg p-2">
                          {availableTasks.length === 0 ? (
                            <p className="text-xs text-muted-foreground p-2">{t("tasks:dependencies.noTasksAvailable", "Keine Aufgaben verfügbar")}</p>
                          ) : (
                            availableTasks.map((task) => (
                              <div key={`followup-${task.id}`} className="flex items-center space-x-2 p-1.5 rounded hover:bg-muted/50">
                                <Checkbox
                                  id={`followup-${task.id}`}
                                  checked={followups.includes(task.id)}
                                  onCheckedChange={(checked) => {
                                    setFollowups(prev =>
                                      checked
                                        ? [...prev, task.id]
                                        : prev.filter(id => id !== task.id)
                                    );
                                  }}
                                />
                                <Label htmlFor={`followup-${task.id}`} className="cursor-pointer text-sm flex-1">
                                  {task.name}
                                </Label>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {newTaskName.trim() && (
                <Button type="submit" className="w-full" disabled={addMutation.isPending || !!rotationError}>
                  <Plus className="mr-2 h-4 w-4" />
                  {addMutation.isPending ? t("common:actions.loading", "Wird geladen...") : t("tasks:actions.create", "Aufgabe erstellen")}
                </Button>
              )}
              </>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Filter and Sort Controls */}
        {!isLoading && tasks.length > 0 && (
          <Card className="shadow-sm mb-3">
            <Collapsible open={filterExpanded} onOpenChange={setFilterExpanded}>
              <CardContent className="p-4">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" size="sm" className="flex items-center gap-2 p-0 h-auto hover:bg-transparent">
                        <h3 className="text-sm font-medium">{t("tasks:filterSort.title")}</h3>
                        <ChevronDown className={`h-4 w-4 transition-transform ${filterExpanded ? 'rotate-180' : ''}`} />
                      </Button>
                    </CollapsibleTrigger>
                    {filterExpanded && (
                      <Button variant="ghost" size="sm" onClick={resetFilters}>
                        <RefreshCw className="h-4 w-4 mr-1" />
                        {t("tasks:filterSort.reset")}
                      </Button>
                    )}
                  </div>
                  
                  <CollapsibleContent>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mt-2">
                  {/* Status Filter */}
                  <div>
                    <Label className="text-xs">{t("common:labels.status")}</Label>
                    <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("common:all")}</SelectItem>
                        <SelectItem value="open">{t("common:open")}</SelectItem>
                        <SelectItem value="completed">{t("common:done")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  {/* Assignee Filter */}
                  <div>
                    <Label className="text-xs">{t("common:assignedTo")}</Label>
                    <Select value={assigneeFilter.toString()} onValueChange={(v) => setAssigneeFilter(v === "all" ? "all" : Number(v))}>
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("common:all")}</SelectItem>
                        {members.map((m) => (
                          <SelectItem key={m.id} value={m.id.toString()}>
                            {m.memberName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  {/* Due Date Filter */}
                  <div>
                    <Label className="text-xs">{t("common:dueDate")}</Label>
                    <Select value={dueDateFilter} onValueChange={(v: any) => setDueDateFilter(v)}>
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("common:all")}</SelectItem>
                        <SelectItem value="overdue">{t("common:overdue")}</SelectItem>
                        <SelectItem value="today">{t("common:today")}</SelectItem>
                        <SelectItem value="week">{t("common:time.thisWeek")}</SelectItem>
                        <SelectItem value="month">{t("common:time.thisMonth")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  {/* Kategorie-Filter */}
                  {taskCategories.length > 0 && (
                    <div className="md:col-span-4">
                      <Label className="text-xs">{t("tasks:categories.filterLabel", "Kategorien")}</Label>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {taskCategories.map((cat) => {
                          const isActive = categoryFilter.includes(cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() =>
                                setCategoryFilter(prev =>
                                  prev.includes(cat.id)
                                    ? prev.filter(id => id !== cat.id)
                                    : [...prev, cat.id]
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border transition-all ${
                                isActive ? "ring-2 ring-offset-1 opacity-100" : "opacity-60 hover:opacity-90"
                              }`}
                              style={{
                                borderColor: cat.color,
                                color: isActive ? "#fff" : cat.color,
                                backgroundColor: isActive ? cat.color : "transparent",
                              }}
                            >
                              {cat.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Sort By */}
                  <div>
                    <Label className="text-xs">{t("common:sortBy")}</Label>
                    <div className="flex gap-1">
                      <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
                        <SelectTrigger className="h-9 flex-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="dueDate">{t("common:dueDate")}</SelectItem>
                         <SelectItem value="name">{t("common:labels.name")}</SelectItem>
                         <SelectItem value="createdAt">{t("common:creationDate")}</SelectItem>
                          <SelectItem value="topological">{t("common:sort.topological", "Abhängigkeiten")}</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9"
                        onClick={() => setSortDirection(prev => prev === "asc" ? "desc" : "asc")}
                        title={sortDirection === "asc" ? t("common:sort.ascending") : t("common:sort.descending")}
                      >
                        {sortDirection === "asc" ? "↑" : "↓"}
                      </Button>
                    </div>
                  </div>
                    </div>
                    

                  </CollapsibleContent>
                </div>
              </CardContent>
            </Collapsible>
          </Card>
        )}
        
        {/* Task list */}
        {!isLoading && tasks.length > 0 && (
          <div className="flex flex-col gap-3 mb-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {batchMode ? (
                  <>
                    <Button variant="outline" size="sm" onClick={exitBatchMode}>
                      {t("tasks:batch.cancel")}
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      {t(selectedTaskIds.length === 1 ? "tasks:batch.selected_one" : "tasks:batch.selected_other", { count: selectedTaskIds.length })}
                    </span>
                    {selectedTaskIds.length > 0 && (
                      <Button variant="ghost" size="sm" onClick={deselectAllTasks}>
                        {t("tasks:batch.deselectAll")}
                      </Button>
                    )}
                    {selectedTaskIds.length < tasks.filter(t => !t.isCompleted).length && (
                      <Button variant="ghost" size="sm" onClick={selectAllTasks}>
                        {t("tasks:batch.selectAll")}
                      </Button>
                    )}
                  </>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => setBatchMode(true)}>
                    {t("tasks:batch.select")}
                  </Button>
                )}
              </div>
              <Button
                type="button"
                variant={groupByProjectPhase ? "default" : "outline"}
                size="sm"
                className={`self-start sm:self-auto ${groupByProjectPhase ? "bg-violet-600 hover:bg-violet-700 text-white" : ""}`}
                onClick={() => setGroupByProjectPhase((current) => !current)}
              >
                <FolderKanban className="mr-1.5 h-4 w-4" />
                {groupByProjectPhase
                  ? t("tasks:projectGroups.grouped", "Nach Projekten")
                  : t("tasks:projectGroups.groupBy", "Projekte & Phasen")}
              </Button>
            </div>
            
            {/* Batch Action Toolbar */}
            {batchMode && selectedTaskIds.length > 0 && (
              <Card className="bg-muted/50 border-primary/20">
                <CardContent className="p-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => {
                        if (!household || !member) return;
                        batchCompleteMutation.mutate({
                          taskIds: selectedTaskIds,
                          householdId: household.householdId,
                          memberId: member.memberId,
                        });
                      }}
                      disabled={batchCompleteMutation.isPending}
                    >
                      <CheckCircle2 className="h-4 w-4 mr-1" />
                      {t("tasks:batch.complete")}
                    </Button>
                    
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowBatchAssignDialog(true)}
                    >
                      <User className="h-4 w-4 mr-1" />
                      {t("tasks:batch.assign")}
                    </Button>
                    
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setShowBatchDeleteDialog(true)}
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      {t("tasks:batch.delete")}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
        
        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">
            {t("tasks:loading")}
          </div>
        ) : tasks.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="py-12 text-center text-muted-foreground">
              {t("tasks:noTasksCreate")}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {taskListEntries.map((entry) => {
              if (entry.type === "project") {
                const isOpen = expandedProjectGroups[String(entry.id)] !== false;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    className="flex w-full items-center justify-between rounded-lg border border-violet-200 bg-violet-50 px-3 py-2.5 text-left text-violet-950 transition-colors hover:bg-violet-100 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-100 dark:hover:bg-violet-950/50"
                    onClick={() => setExpandedProjectGroups((current) => ({ ...current, [String(entry.id)]: !isOpen }))}
                  >
                    <span className="flex min-w-0 items-center gap-2 font-semibold"><FolderKanban className="h-4 w-4 shrink-0" /> <span className="truncate">{entry.name}</span></span>
                    <span className="flex shrink-0 items-center gap-2 text-xs font-medium"><span>{entry.count}</span>{isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</span>
                  </button>
                );
              }
              if (entry.type === "phase") {
                const isOpen = expandedPhaseGroups[entry.id] !== false;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    className="ml-3 flex w-[calc(100%-0.75rem)] items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                    onClick={() => setExpandedPhaseGroups((current) => ({ ...current, [entry.id]: !isOpen }))}
                  >
                    <span className="flex min-w-0 items-center gap-2 font-medium"><Layers className="h-3.5 w-3.5 shrink-0" style={{ color: entry.color }} /> <span className="truncate">{entry.name}</span></span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground"><span>{entry.count}</span>{isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</span>
                  </button>
                );
              }
              if (entry.type === "standalone") {
                return <div key={entry.key} className="flex items-center gap-2 pt-2 text-sm font-semibold text-muted-foreground"><CheckSquare className="h-4 w-4" />{t("tasks:projectGroups.standalone", "Weitere Haushaltsaufgaben")} <span className="text-xs font-normal">({entry.count})</span></div>;
              }
              const task = entry.task;
              return (
              <Card
                key={task.id}
                className={`shadow-sm transition-all duration-200 ${
                  batchMode ? "" : "cursor-pointer"
                } ${
                  task.isCompleted ? "opacity-60" : batchMode ? "" : "hover:shadow-md"
                } ${
                  selectedTaskIds.includes(task.id) ? "ring-2 ring-primary" : ""
                }`}
                onClick={(e) => {
                  if (batchMode) {
                    e.stopPropagation();
                    if (!task.isCompleted) {
                      toggleTaskSelection(task.id);
                    }
                  } else {
                    setSelectedTask(task);
                    setDetailDialogOpen(true);
                  }
                }}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    {batchMode && (
                      <Checkbox
                        checked={selectedTaskIds.includes(task.id)}
                        disabled={task.isCompleted}
                        onCheckedChange={() => {
                          if (!task.isCompleted) {
                            toggleTaskSelection(task.id);
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className={`font-medium ${task.isCompleted ? "line-through" : ""}`}>
                        {renderTaskProjectText(task, task.name)}
                      </div>
                      {task.description && (
                        <p className="text-sm text-muted-foreground mt-1">
                          {renderTaskProjectText(task, task.description)}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 mt-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-secondary/10 text-secondary border border-secondary/20">
                          {getMemberNames(task.assignedTo)}
                        </span>
                        <TaskDependencies
                          taskId={task.id}
                          dependencies={dependencies}
                          allTasks={tasks}
                          compact
                        />
                        {task.dueDate && (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                            new Date(task.dueDate) < new Date() && !task.isCompleted
                              ? "bg-destructive/10 text-destructive border border-destructive/20"
                              : "bg-muted text-muted-foreground border border-border"
                          }`}>
                            <Calendar className="h-3 w-3" />
                            {(task.repeatUnit || (task.frequency && task.frequency !== "once")) ? t("tasks:nextDue") : t("tasks:due")}{" "}
                            {new Date(task.dueDate).toLocaleDateString("de-DE", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        )}
                        {(task.frequency && task.frequency !== "once") || task.repeatUnit ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
                            <RefreshCw className="h-3 w-3" />
                            {task.repeatUnit === "irregular"
                              ? t("tasks:repeat.irregular", "Unregelmäßig")
                              : task.repeatInterval && task.repeatUnit
                                ? task.repeatInterval === 1
                                  ? task.repeatUnit === "days"
                                    ? t("tasks:repeat.daily", "Täglich")
                                    : task.repeatUnit === "weeks"
                                      ? t("tasks:repeat.weekly", "Wöchentlich")
                                      : (() => {
                                          const base = t("tasks:repeat.monthly", "Monatlich");
                                          if ((task as any).monthlyRecurrenceMode === "same_weekday") {
                                            const occurrenceLabels: Record<number, string> = {
                                              1: t("tasks:repeat.first", "1."),
                                              2: t("tasks:repeat.second", "2."),
                                              3: t("tasks:repeat.third", "3."),
                                              4: t("tasks:repeat.fourth", "4."),
                                              5: t("tasks:weekdays.last", "Letzter"),
                                            };
                                            const weekdayLabels: Record<number, string> = {
                                              0: t("tasks:weekdays.sunday", "Sonntag"),
                                              1: t("tasks:weekdays.monday", "Montag"),
                                              2: t("tasks:weekdays.tuesday", "Dienstag"),
                                              3: t("tasks:weekdays.wednesday", "Mittwoch"),
                                              4: t("tasks:weekdays.thursday", "Donnerstag"),
                                              5: t("tasks:weekdays.friday", "Freitag"),
                                              6: t("tasks:weekdays.saturday", "Samstag"),
                                            };
                                            const occLabel = occurrenceLabels[(task as any).monthlyOccurrence ?? 1] ?? "";
                                            const dayLabel = weekdayLabels[(task as any).monthlyWeekday ?? 1] ?? "";
                                            return `${base} (${occLabel} ${dayLabel})`;
                                          }
                                          return base;
                                        })()
                                  : t("tasks:frequency.every", "Alle {{interval}} {{unit}}", { interval: task.repeatInterval, unit: task.repeatUnit === "days" ? t("tasks:frequency.days", "Tage") : task.repeatUnit === "weeks" ? t("tasks:frequency.weeks", "Wochen") : t("tasks:frequency.months", "Monate") })
                                : task.frequency === "daily"
                                  ? t("tasks:repeat.daily", "Täglich")
                                  : task.frequency === "weekly"
                                    ? t("tasks:repeat.weekly", "Wöchentlich")
                                    : task.frequency === "monthly"
                                      ? t("tasks:repeat.monthly", "Monatlich")
                                      : null}
                          </span>
                        ) : null}
                        {task.enableRotation && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-accent/10 text-accent border border-accent/20">
                            <RefreshCw className="h-3 w-3" />
                            {t("tasks:frequency.rotation", "Rotation")} {task.requiredPersons ? `(${task.requiredPersons} ${t("tasks:frequency.persons", "Pers.")})` : ""}
                          </span>
                        )}
                        {(task as any).isSharedWithUs && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                            <Users className="h-3 w-3" />
                            {t("tasks:messages.linkedWith", "Verknüpft mit")} {(task as any).householdName || t("tasks:messages.otherHousehold", "anderem Haushalt")}
                          </span>
                        )}
                        {!(task as any).isSharedWithUs && (task as any).sharedHouseholdCount > 0 && (task as any).sharedHouseholdNames && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-500/10 text-green-600 dark:text-green-400 border border-green-500/20">
                            <Users className="h-3 w-3" />
                            {t("tasks:messages.sharedWith", "Geteilt mit")} {(task as any).sharedHouseholdNames}
                          </span>
                        )}
                        {/* Kategorie-Badges */}
                        {taskCategoryAssignments
                          .filter(a => a.taskId === task.id)
                          .map(a => (
                            <span
                              key={a.categoryId}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
                              style={{ backgroundColor: a.categoryColor + "22", color: a.categoryColor, border: `1px solid ${a.categoryColor}44` }}
                            >
                              {a.categoryName}
                            </span>
                          ))
                        }
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1 shrink-0">
                      {canDirectlyManageTask(task.assignedTo, member?.memberId ?? 0) && !task.isCompleted && (
                        <>
                          {Array.isArray((task as any).variableInputNames) && (task as any).variableInputNames.length > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="col-span-2 justify-start text-blue-700 hover:bg-blue-50 hover:text-blue-700"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTask(task);
                                setVariableInputDialogOpen(true);
                              }}
                            >
                              <ClipboardPenLine className="mr-1.5 h-4 w-4" />
                              {t("tasks:variableInput.open", "Variablen eingeben")}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTask(task);
                              setCompleteDialogOpen(true);
                            }}
                            className="touch-target text-green-600 hover:text-green-600 hover:bg-green-50"
                            title={t("tasks:actions.complete", "Aufgabe abschließen")}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTask(task);
                              setReminderDialogOpen(true);
                            }}
                            className="touch-target text-yellow-600 hover:text-yellow-600 hover:bg-yellow-50"
                            title={t("tasks:actions.sendReminder", "Erinnerung senden")}
                          >
                            <Bell className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTask(task);
                              setMilestoneDialogOpen(true);
                            }}
                            className="touch-target text-blue-600 hover:text-blue-600 hover:bg-blue-50"
                            title={t("tasks:actions.milestone", "Zwischensieg dokumentieren")}
                          >
                            <Target className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                      {canDirectlyManageTask(task.assignedTo, member?.memberId ?? 0) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(task.id);
                          }}
                          className="touch-target text-destructive hover:text-destructive hover:bg-destructive/10"
                          title={t("tasks:actions.delete", "Aufgabe löschen")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
              );
            })}
          </div>
        )}
      </div>

      {completeDialogOpen && selectedTask && (
        <CompleteTaskDialog
          open={completeDialogOpen}
          onOpenChange={setCompleteDialogOpen}
          task={(() => {
            // Determine the chronologically earliest non-skipped occurrence as the current one
            const occNotes: any[] = (selectedTask as any).occurrenceNotes || [];
            const nonSkipped = occNotes.filter((n: any) => !n.isSkipped);
            const taskDueDate = selectedTask.dueDate ? new Date(selectedTask.dueDate) : new Date();
            const getEffDate = (occ: any) => {
              if (occ.isSpecial && occ.specialDate) return new Date(occ.specialDate);
              const steps = occ.occurrenceNumber - 1;
              const d = new Date(taskDueDate);
              const interval = selectedTask.repeatInterval || 1;
              const unit = selectedTask.repeatUnit;
              if (unit === 'days') d.setDate(d.getDate() + interval * steps);
              else if (unit === 'weeks') d.setDate(d.getDate() + interval * 7 * steps);
              else if (unit === 'months') d.setMonth(d.getMonth() + interval * steps);
              return d;
            };
            const sorted = [...nonSkipped].sort((a, b) => getEffDate(a).getTime() - getEffDate(b).getTime());
            const currentOcc = sorted[0] || occNotes[0];
            const isSpecial = currentOcc?.isSpecial === true && currentOcc?.specialDate != null;
            return {
              ...selectedTask,
              isRecurring: Boolean(selectedTask.enableRepeat || selectedTask.repeatUnit || selectedTask.repeatInterval),
              dueDate: isSpecial ? new Date(currentOcc.specialDate) : (selectedTask.dueDate ? new Date(selectedTask.dueDate) : undefined),
              isSpecialOccurrence: isSpecial,
              specialName: isSpecial ? currentOcc.specialName : undefined,
            };
          })()}
          onComplete={handleCompleteTask}
        />
      )}

      {milestoneDialogOpen && selectedTask && (
        <MilestoneDialog
          open={milestoneDialogOpen}
          onOpenChange={setMilestoneDialogOpen}
          task={selectedTask}
          onAddMilestone={handleAddMilestone}
        />
      )}

      <ReminderDialog
        open={reminderDialogOpen}
        onOpenChange={setReminderDialogOpen}
        task={selectedTask ? {
          ...selectedTask,
          assignedTo: selectedTask.assignedTo && selectedTask.assignedTo.length > 0
            ? selectedTask.assignedTo.map((id: number) => members.find(m => m.id === id)?.memberName).filter(Boolean).join(", ")
            : undefined,
        } : null}
        onSendReminder={handleSendReminder}
      />

      <TaskVariableInputDialog
        open={variableInputDialogOpen}
        onOpenChange={setVariableInputDialogOpen}
        task={selectedTask}
        variables={projectVariables[selectedTask?.projectIds?.[0] ?? -1]}
      />

      <TaskDetailDialog
        open={detailDialogOpen}
        onOpenChange={setDetailDialogOpen}
        task={selectedTask}
        members={members.map(m => ({ memberId: m.id, memberName: m.memberName }))}
        taskList={filteredAndSortedTasks}
        currentTaskIndex={selectedTask ? filteredAndSortedTasks.findIndex(t => t.id === selectedTask.id) : -1}
        onNavigatePrevious={() => {
          const currentIndex = selectedTask ? filteredAndSortedTasks.findIndex(t => t.id === selectedTask.id) : -1;
          if (currentIndex > 0) {
            setSelectedTask(filteredAndSortedTasks[currentIndex - 1]);
          }
        }}
        onNavigateNext={() => {
          const currentIndex = selectedTask ? filteredAndSortedTasks.findIndex(t => t.id === selectedTask.id) : -1;
          if (currentIndex >= 0 && currentIndex < filteredAndSortedTasks.length - 1) {
            setSelectedTask(filteredAndSortedTasks[currentIndex + 1]);
          }
        }}
        onTaskUpdated={(updatedTask) => {
          // Receive updated task directly from dialog
          setSelectedTask(updatedTask);
        }}
        onNavigateToTask={(taskId) => {
          const targetTask = tasks.find(t => t.id === taskId);
          if (targetTask) {
            setSelectedTask(targetTask);
          }
        }}
      />
      
      {/* Batch Assign Dialog */}
      <Dialog open={showBatchAssignDialog} onOpenChange={setShowBatchAssignDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tasks:batch.assignTitle", "Aufgaben zuweisen")}</DialogTitle>
            <DialogDescription>
              {t("tasks:batch.assignDesc", { count: selectedTaskIds.length, defaultValue: `${selectedTaskIds.length} Aufgabe(n) einem Mitglied zuweisen` })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Label>{t("members:selectMember", "Mitglied auswählen")}</Label>
            <Select value={batchAssignTo?.toString() || ""} onValueChange={(value) => setBatchAssignTo(Number(value))}>
              <SelectTrigger>
                <SelectValue placeholder={t("members:selectMember", "Mitglied auswählen")} />
              </SelectTrigger>
              <SelectContent>
                {members.map((m) => (
                  <SelectItem key={m.id} value={m.id.toString()}>
                    {m.memberName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBatchAssignDialog(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              onClick={() => {
                if (!household || !member || !batchAssignTo) return;
                batchAssignMutation.mutate({
                  taskIds: selectedTaskIds,
                  householdId: household.householdId,
                  memberId: member.memberId,
                  assignedTo: batchAssignTo ? [batchAssignTo] : [], // Wrap in array
                });
                setShowBatchAssignDialog(false);
              }}
              disabled={!batchAssignTo || batchAssignMutation.isPending}
            >
              {t("tasks:batch.assign", "Zuweisen")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Batch Delete Dialog */}
      <Dialog open={showBatchDeleteDialog} onOpenChange={setShowBatchDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tasks:batch.deleteTitle", "Aufgaben löschen")}</DialogTitle>
            <DialogDescription>
              {t("tasks:batch.deleteDesc", { count: selectedTaskIds.length, defaultValue: `Möchten Sie wirklich ${selectedTaskIds.length} Aufgabe(n) löschen?` })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBatchDeleteDialog(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!household || !member) return;
                batchDeleteMutation.mutate({
                  taskIds: selectedTaskIds,
                  householdId: household.householdId,
                  memberId: member.memberId,
                });
                setShowBatchDeleteDialog(false);
              }}
              disabled={batchDeleteMutation.isPending}
            >
              {t("common:actions.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <BottomNav />
    </AppLayout>
  );
}
