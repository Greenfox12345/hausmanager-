import { int, bigint, mysqlEnum, mysqlTable, text, mediumtext, timestamp, varchar, boolean, datetime, json, decimal, index, uniqueIndex, foreignKey } from "drizzle-orm/mysql-core";
import { relations, sql } from "drizzle-orm";

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).unique(),
  name: text("name").notNull(),
  email: varchar("email", { length: 320 }).unique(),
  passwordHash: text("passwordHash"),
  profileImageUrl: text("profileImageUrl"),
  loginMethod: varchar("loginMethod", { length: 64 }).default("email").notNull(),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  /** Persönliche Zusatzfunktionen: ausschließlich explizites serverseitiges Opt-in. */
  betaEnabled: boolean("betaEnabled").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

// Normale Authprojektionen laden das neue Feld absichtlich nicht (unapplied Schema).
export type User = Omit<typeof users.$inferSelect, "betaEnabled"> & { betaEnabled?: boolean };
export type InsertUser = typeof users.$inferInsert;

/**
 * Households table - represents a family or group managing together
 */
export const households = mysqlTable("households", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  passwordHash: text("passwordHash"),
  inviteCode: varchar("inviteCode", { length: 20 }).unique(),
  // Language used for household-wide texts (history entries, notifications)
  // Individual UI language is stored in localStorage per user
  language: varchar("language", { length: 10 }).default("de").notNull(),
  createdBy: int("createdBy").references(() => users.id),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Household = typeof households.$inferSelect;
export type InsertHousehold = typeof households.$inferInsert;

/**
 * Household members - users belonging to households with specific roles
 */
export const householdMembers = mysqlTable("household_members", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  userId: int("userId").references(() => users.id, { onDelete: "cascade" }),
  memberName: varchar("memberName", { length: 255 }).notNull(),
  passwordHash: text("passwordHash"), // Nullable for new user-based auth system
  photoUrl: text("photoUrl"),
  isActive: boolean("isActive").default(true).notNull(),
  lastActivityViewedAt: timestamp("lastActivityViewedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type HouseholdMember = typeof householdMembers.$inferSelect;
export type InsertHouseholdMember = typeof householdMembers.$inferInsert;

/** Steuerung für die Bilanz eines Haushalts. */
export const householdBalanceSettings = mysqlTable("household_balance_settings", {
  householdId: int("householdId").primaryKey().references(() => households.id, { onDelete: "cascade" }),
  /** Erlaubt beim Erfassen, ein anderes Mitglied als zahlende bzw. arbeitende Person auszuwählen. */
  allowOtherMemberSelection: boolean("allowOtherMemberSelection").default(false).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type HouseholdBalanceSettings = typeof householdBalanceSettings.$inferSelect;

/**
 * Einzelner Aufwand für die Haushaltsbilanz. Geld und Arbeitszeit bleiben
 * absichtlich getrennt, damit keine stillschweigende Stundenlohn-Annahme entsteht.
 */
export const balanceEntries = mysqlTable("balance_entries", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  /** Mitglied, das bezahlt oder gearbeitet hat; der Name bleibt als Momentaufnahme erhalten. */
  memberId: int("memberId").notNull(),
  memberName: varchar("memberName", { length: 255 }).notNull(),
  recordedByMemberId: int("recordedByMemberId").notNull(),
  entryType: mysqlEnum("entryType", ["payment", "work"]).notNull(),
  /** Eurobetrag nur für Zahlungen. */
  amount: decimal("amount", { precision: 12, scale: 2 }),
  /** Minuten nur für Arbeitsaufwände. */
  minutes: int("minutes"),
  description: text("description").notNull(),
  sourceType: mysqlEnum("sourceType", ["manual", "task", "milestone", "shopping"]).default("manual").notNull(),
  /** Nur Speicherreferenzen für Belegfotos; keine Bilddaten in der Datenbank. */
  photoUrls: json("photoUrls").$type<{ url: string; filename: string }[]>(),
  sourceId: int("sourceId"),
  /** Momentaufnahme der Aufgabe; bleibt auch nach Umbenennen oder Löschen erhalten. */
  sourceLabel: varchar("sourceLabel", { length: 1000 }),
  /** Kommentar des zugehörigen Abschlusses bzw. Zwischenziels. */
  completionComment: text("completionComment"),
  sourceActivityId: int("sourceActivityId"),
  occurredAt: datetime("occurredAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type BalanceEntry = typeof balanceEntries.$inferSelect;
export type InsertBalanceEntry = typeof balanceEntries.$inferInsert;

/** Bereits erfolgte Zahlungen zwischen Mitgliedern, niemals Ausgaben oder Arbeitszeit. */
export const balanceSettlements = mysqlTable("balance_settlements", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  // Keine Mitglieds-FKs: Momentaufnahmen bleiben auch nach dem Entfernen einer Person erhalten.
  payerMemberId: int("payerMemberId").notNull(),
  payerMemberName: varchar("payerMemberName", { length: 255 }).notNull(),
  recipientMemberId: int("recipientMemberId").notNull(),
  recipientMemberName: varchar("recipientMemberName", { length: 255 }).notNull(),
  recordedByMemberId: int("recordedByMemberId").notNull(),
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  description: text("description").notNull(),
  // Millisekunden erhalten, damit ein Wiederholungsrequest denselben Zeitpunkt vergleicht.
  occurredAt: datetime("occurredAt", { fsp: 3 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  requestId: varchar("requestId", { length: 36 }).notNull().unique(),
  deletedAt: timestamp("deletedAt"),
}, table => [index("balance_settlements_household_idx").on(table.householdId)]);

export type BalanceSettlement = typeof balanceSettlements.$inferSelect;
export type InsertBalanceSettlement = typeof balanceSettlements.$inferInsert;

/**
 * Notifications table - stores in-app and push notifications for household members
 */
export const notificationPreferences = mysqlTable("notification_preferences", {
  id: int("id").primaryKey().autoincrement(),
  householdId: int("householdId").notNull(),
  memberId: int("memberId").notNull(),
  enableTaskAssigned: boolean("enableTaskAssigned").default(true),
  enableTaskDue: boolean("enableTaskDue").default(true),
  enableTaskCompleted: boolean("enableTaskCompleted").default(true),
  enableComments: boolean("enableComments").default(true),
  enableBrowserPush: boolean("enableBrowserPush").default(false),
  taskDueReminderDays: int("taskDueReminderDays").default(1).notNull(),
  dndStartTime: varchar("dndStartTime", { length: 5 }),
  dndEndTime: varchar("dndEndTime", { length: 5 }),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow(),
});

export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  memberId: int("memberId").notNull().references(() => householdMembers.id, { onDelete: "cascade" }),
  type: mysqlEnum("type", ["task_assigned", "task_due", "task_completed", "comment_added", "reminder", "general"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  relatedTaskId: int("relatedTaskId"),
  relatedProjectId: int("relatedProjectId"),
  /** Verhindert doppelte automatische Erinnerungen für denselben Termin. */
  dedupeKey: varchar("dedupeKey", { length: 191 }),
  isRead: boolean("isRead").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;

/** Kommentare zu einer Aufgabe; sichtbar für Mitglieder des jeweiligen Haushalts. */
export const taskComments = mysqlTable("task_comments", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  memberId: int("memberId").notNull().references(() => householdMembers.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TaskComment = typeof taskComments.$inferSelect;
export type InsertTaskComment = typeof taskComments.$inferInsert;

/**
 * Änderungsvorschläge von Mitgliedern ohne direkte Bearbeitungsberechtigung.
 * Die Nutzlast enthält nur die beabsichtigten Änderungen und wird erst nach
 * Annahme durch ein verantwortliches Mitglied auf die Aufgabe übertragen.
 */
export const taskChangeProposals = mysqlTable("task_change_proposals", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  proposedByMemberId: int("proposedByMemberId").notNull().references(() => householdMembers.id, { onDelete: "cascade" }),
  proposalType: mysqlEnum("proposalType", ["update", "complete", "delete"]).notNull(),
  payload: json("payload").$type<Record<string, unknown>>().notNull(),
  note: text("note"),
  status: mysqlEnum("status", ["pending", "approved", "rejected", "withdrawn"]).default("pending").notNull(),
  reviewedByMemberId: int("reviewedByMemberId").references(() => householdMembers.id, { onDelete: "set null" }),
  reviewNote: text("reviewNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  reviewedAt: timestamp("reviewedAt"),
});

export type TaskChangeProposal = typeof taskChangeProposals.$inferSelect;
export type InsertTaskChangeProposal = typeof taskChangeProposals.$inferInsert;

/**
 * Item units - household-wide units for quantity tracking (e.g. Stück, Kilo, Gramm)
 */
export const itemUnits = mysqlTable("item_units", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 50 }).notNull(),   // e.g. "Kilogramm"
  symbol: varchar("symbol", { length: 10 }),          // e.g. "kg" (optional short form)
  sortOrder: int("sortOrder").default(0).notNull(),
  isDefault: boolean("isDefault").default(false).notNull(), // pre-seeded defaults
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ItemUnit = typeof itemUnits.$inferSelect;
export type InsertItemUnit = typeof itemUnits.$inferInsert;

/**
 * Shopping categories - customizable categories for shopping items
 */
export const shoppingCategories = mysqlTable("shopping_categories", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 100 }).notNull(),
  color: varchar("color", { length: 7 }).default("#6B7280").notNull(), // Hex color code
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ShoppingCategory = typeof shoppingCategories.$inferSelect;
export type InsertShoppingCategory = typeof shoppingCategories.$inferInsert;

/**
 * Shopping items - household shopping list with categories
 */
export const shoppingItems = mysqlTable("shopping_items", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  categoryId: int("categoryId").references(() => shoppingCategories.id, { onDelete: "set null" }),
  details: mediumtext("details"),
  photoUrls: json("photoUrls").$type<string[] | {url: string, filename: string}[]>().$defaultFn(() => []),
  notes: text("notes"), // Nur für alte Clients; neue Schreibpfade führen den Text in details zusammen.
  isCompleted: boolean("isCompleted").default(false).notNull(),
  neededBy: bigint("neededBy", { mode: "number" }), // Optional: Unix-Timestamp (ms) – "Gebraucht bis"-Datum
  quantity: decimal("quantity", { precision: 10, scale: 3 }), // Optional quantity (e.g. 2.5)
  unitId: int("unitId").references(() => itemUnits.id, { onDelete: "set null" }), // Optional unit
  taskId: int("taskId").references(() => tasks.id, { onDelete: "set null" }),
  projectId: int("projectId").references(() => projects.id, { onDelete: "set null" }),
  addedBy: int("addedBy").references(() => householdMembers.id, { onDelete: "set null" }),
  completedBy: int("completedBy").references(() => householdMembers.id),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ShoppingItem = typeof shoppingItems.$inferSelect;
export type InsertShoppingItem = typeof shoppingItems.$inferInsert;

/**
 * Tasks - household tasks with rotation and recurring schedules
 * Tasks can be linked to multiple projects via projectIds JSON array
 */
export const tasks = mysqlTable("tasks", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  assignedTo: json("assignedTo").$type<number[]>(), // Array of household member IDs
  frequency: mysqlEnum("frequency", ["once", "daily", "weekly", "monthly", "custom"]).default("once").notNull(),
  customFrequencyDays: int("customFrequencyDays"),
  repeatInterval: int("repeatInterval"),
  repeatUnit: mysqlEnum("repeatUnit", ["days", "weeks", "months", "irregular"]),
  irregularRecurrence: boolean("irregularRecurrence").default(false), // If true, rotation shows "Termin 1", "Termin 2" instead of dates
  monthlyRecurrenceMode: mysqlEnum("monthlyRecurrenceMode", ["same_date", "same_weekday"]).default("same_date"), // For monthly tasks: repeat on same date (15th) or same weekday (3rd Thursday)
  monthlyWeekday: int("monthlyWeekday"), // 0-6 (Sunday-Saturday) for same_weekday mode
  monthlyOccurrence: int("monthlyOccurrence"), // 1-5 (1st, 2nd, 3rd, 4th, 5th/last) for same_weekday mode
  enableRotation: boolean("enableRotation").default(false).notNull(),
  requiredPersons: int("requiredPersons"),
  dueDate: datetime("dueDate"),
  durationDays: int("durationDays").default(0), // Duration in days
  durationMinutes: int("durationMinutes").default(0), // Duration in minutes (0-1439, max 23:59)
  projectIds: json("projectIds").$type<number[]>(),
  planTaskItemId: int("planTaskItemId"), // Originale Planaufgabe für phasenübergreifende Abhängigkeiten
  variableInputNames: json("variableInputNames").$type<string[]>(), // Projektvariablen, die für diese Aufgabe als Eingabe dokumentiert werden
  isCompleted: boolean("isCompleted").default(false).notNull(),
  completedBy: int("completedBy").references(() => householdMembers.id),
  completedAt: timestamp("completedAt"),
  completionPhotoUrls: json("completionPhotoUrls").$type<{url: string, filename: string}[]>(),
  completionFileUrls: json("completionFileUrls").$type<{url: string, filename: string}[]>(),
  sharedHouseholdIds: json("sharedHouseholdIds").$type<number[]>(), // IDs of households this task is shared with
  nonResponsiblePermission: mysqlEnum("nonResponsiblePermission", ["full", "milestones_reminders", "view_only"]).default("full").notNull(), // Permission level for non-responsible members
  createdBy: int("createdBy").references(() => householdMembers.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Task = typeof tasks.$inferSelect; // Includes monthlyRecurrenceMode field
export type InsertTask = typeof tasks.$inferInsert;

/** Dokumentierte Eingabe einer einer Aufgabe zugeordneten Projektvariable. */
export const taskVariableInputs = mysqlTable("task_variable_inputs", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  projectId: int("projectId").references(() => projects.id, { onDelete: "set null" }),
  variableName: varchar("variableName", { length: 191 }).notNull(),
  value: varchar("value", { length: 255 }).notNull(),
  unit: varchar("unit", { length: 64 }),
  definition: text("definition"),
  note: text("note"),
  photoUrls: json("photoUrls").$type<{ url: string; filename: string }[]>(),
  fileUrls: json("fileUrls").$type<{ url: string; filename: string }[]>(),
  recordedByMemberId: int("recordedByMemberId").notNull().references(() => householdMembers.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TaskVariableInput = typeof taskVariableInputs.$inferSelect;

/**
 * Task rotation exclusions - members excluded from specific task rotations
 */
export const taskRotationExclusions = mysqlTable("task_rotation_exclusions", {
  id: int("id").autoincrement().primaryKey(),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  memberId: int("memberId").notNull().references(() => householdMembers.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TaskRotationExclusion = typeof taskRotationExclusions.$inferSelect;
export type InsertTaskRotationExclusion = typeof taskRotationExclusions.$inferInsert;

/**
 * Task rotation schedule - pre-planned assignments for recurring tasks with rotation
 * Stores which members are assigned to which future occurrence of a rotating task
 */
export const taskRotationSchedule = mysqlTable("task_rotation_schedule", {
  id: int("id").autoincrement().primaryKey(),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  occurrenceNumber: int("occurrenceNumber").notNull(), // 1 = next occurrence, 2 = second occurrence, etc.
  position: int("position").notNull(), // 1 = first person, 2 = second person (for requiredPersons > 1)
  memberId: int("memberId").notNull().references(() => householdMembers.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TaskRotationSchedule = typeof taskRotationSchedule.$inferSelect;
export type InsertTaskRotationSchedule = typeof taskRotationSchedule.$inferInsert;

/**
 * Task rotation occurrence notes - notes for specific occurrences of rotating tasks
 * One note per occurrence, shared across all positions/members
 */
export const taskRotationOccurrenceNotes = mysqlTable("task_rotation_occurrence_notes", {
  id: int("id").autoincrement().primaryKey(),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  occurrenceNumber: int("occurrenceNumber").notNull(), // 1 = next occurrence, 2 = second occurrence, etc. (negative for special occurrences)
  occurrenceDate: datetime("occurrenceDate"), // Datumstabiler Schlüssel für Terminnotizen und Überspringen
  notes: text("notes"),
  isSkipped: boolean("isSkipped").default(false).notNull(), // Toggle for skipped status
  isSpecial: boolean("isSpecial").default(false).notNull(), // True for special occurrences (not counted in rotation)
  specialName: varchar("specialName", { length: 255 }), // Custom name for special occurrences
  specialDate: timestamp("specialDate"), // Custom date for special occurrences
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type TaskRotationOccurrenceNote = typeof taskRotationOccurrenceNotes.$inferSelect & { isSkipped: boolean };
export type InsertTaskRotationOccurrenceNote = typeof taskRotationOccurrenceNotes.$inferInsert & { isSkipped?: boolean };

/**
 * Task dependencies - relationships between household tasks
 * Used for both regular tasks and project-linked tasks
 */
export const taskDependencies = mysqlTable("task_dependencies", {
  id: int("id").autoincrement().primaryKey(),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  dependsOnTaskId: int("dependsOnTaskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  dependencyType: mysqlEnum("dependencyType", ["prerequisite", "followup"]).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TaskDependency = typeof taskDependencies.$inferSelect;
export type InsertTaskDependency = typeof taskDependencies.$inferInsert;

/**
 * Projects - multi-household collaborative projects
 * Tasks are linked to projects via tasks.projectIds JSON array
 */
export const projects = mysqlTable("projects", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  startDate: datetime("startDate"),
  endDate: datetime("endDate"),
  status: mysqlEnum("status", ["planning", "active", "completed", "cancelled"]).default("planning").notNull(),
  isNeighborhoodProject: boolean("isNeighborhoodProject").default(false).notNull(),
  isArchived: boolean("isArchived").default(false).notNull(),
  createdBy: int("createdBy").references(() => householdMembers.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  enableVariables: boolean("enableVariables").default(false).notNull(),
});
export const projectsExtended = mysqlTable("projects", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  startDate: datetime("startDate"),
  endDate: datetime("endDate"),
  status: mysqlEnum("status", ["planning", "active", "completed", "cancelled"]).default("planning").notNull(),
  isNeighborhoodProject: boolean("isNeighborhoodProject").default(false).notNull(),
  isArchived: boolean("isArchived").default(false).notNull(),
  createdBy: int("createdBy").references(() => householdMembers.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  planTemplateId: int("planTemplateId"),
  planPhases: json("planPhases").$type<PlanPhase[]>(),
  planVariables: json("planVariables").$type<PlanVariable[]>(),
  planShoppingItems: json("planShoppingItems").$type<ProjectPlanShoppingItem[]>(),
  planTaskItems: json("planTaskItems").$type<ProjectPlanTaskItem[]>(),
  enableVariables: boolean("enableVariables").default(false).notNull(),
});
/** Plan-Einkaufsartikel in einem Projekt (vor dem Start) */
export type ProjectPlanShoppingItem = {
  id?: number;
  name: string;
  quantity?: string;
  unitId?: number | null;
  categoryId?: number | null;
  details?: string | null;
  /** Nur beim Einlesen früherer Projekt-Snapshots; beim Schreiben nach details überführen. */
  notes?: string | null;
  phaseId?: string | null;
  sortOrder?: number;
};
/** Plan-Aufgabe in einem Projekt (vor dem Start) */
export type ProjectPlanTaskItem = {
  id?: number;
  name: string;
  description?: string | null;
  /** Durchlaufbezogene Variablen, die in dieser Aufgabe erfasst und bestätigt werden. */
  variableInputNames?: string[];
  phaseId?: string | null;
  sortOrder?: number;
  repeatType?: string | null;
  repeatInterval?: number | null;
  repeatUnit?: string | null;
  daysOffset?: number | null;
  prerequisites?: number[];
  followups?: number[];
};

export type Project = typeof projects.$inferSelect;
export type InsertProject = typeof projects.$inferInsert;

/**
 * Project households - households participating in a project
 */
export const projectHouseholds = mysqlTable("project_households", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull().references(() => projects.id, { onDelete: "cascade" }),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  joinedAt: timestamp("joinedAt").defaultNow().notNull(),
});

export type ProjectHousehold = typeof projectHouseholds.$inferSelect;
export type InsertProjectHousehold = typeof projectHouseholds.$inferInsert;

/**
 * Inventory items - household inventory management
 */
export const inventoryItems = mysqlTable("inventory_items", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  details: mediumtext("details"),
  categoryId: int("categoryId").references(() => shoppingCategories.id, { onDelete: "set null" }),
  photoUrls: json("photoUrls").$type<string[] | {url: string, filename: string}[]>().$defaultFn(() => []),
  ownershipType: mysqlEnum("ownershipType", ["personal", "household"]).default("household").notNull(),
  /**
   * Visibility controls who can see and borrow this item:
   * - private: only within own household (default)
   * - connected: all connected/linked households
   * - selected: only specific households listed in inventory_item_allowed_households
   */
  visibility: mysqlEnum("visibility", ["private", "connected", "selected"]).default("private").notNull(),
  quantity: decimal("quantity", { precision: 10, scale: 3 }), // Optional quantity
  unitId: int("unitId").references(() => itemUnits.id, { onDelete: "set null" }), // Optional unit
  createdBy: int("createdBy").references(() => householdMembers.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type InventoryItem = typeof inventoryItems.$inferSelect;
export type InsertInventoryItem = typeof inventoryItems.$inferInsert;

/**
 * Garden beds – a household can plan conventional beds, raised beds, hugelkultur
 * beds and permaculture areas with their individual dimensions and microclimate.
 */
export const gardenBeds = mysqlTable("garden_beds", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  bedType: mysqlEnum("bedType", ["ground", "raised", "hugelkultur", "permaculture"]).notNull(),
  lengthCm: int("lengthCm"),
  widthCm: int("widthCm"),
  heightCm: int("heightCm"),
  sunExposure: mysqlEnum("sunExposure", ["full_sun", "partial_sun", "shade"]).default("partial_sun").notNull(),
  soilDescription: text("soilDescription"),
  locationDescription: varchar("locationDescription", { length: 255 }),
  permacultureNotes: text("permacultureNotes"),
  isArchived: boolean("isArchived").default(false).notNull(),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("garden_beds_household_name_unique").on(table.householdId, table.name),
  foreignKey({ name: "gardenBeds_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenBeds_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export type GardenBed = typeof gardenBeds.$inferSelect;
export type InsertGardenBed = typeof gardenBeds.$inferInsert;

/** Plant profiles are deliberately household-owned, so gardeners can model varieties and local notes. */
export const gardenPlants = mysqlTable("garden_plants", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  parentPlantId: int("parentPlantId"),
  name: varchar("name", { length: 160 }).notNull(),
  botanicalFamily: varchar("botanicalFamily", { length: 120 }),
  plantType: mysqlEnum("plantType", ["vegetable", "herb", "flower", "fruit", "green_manure", "other"]).default("vegetable").notNull(),
  description: text("description"),
  photoUrl: text("photoUrl"),
  preferredSun: mysqlEnum("preferredSun", ["full_sun", "partial_sun", "shade", "flexible"]),
  soilRequirements: text("soilRequirements"),
  waterNeeds: mysqlEnum("waterNeeds", ["low", "medium", "high"]),
  minimumAreaCm2: int("minimumAreaCm2"),
  minimumWidthCm: int("minimumWidthCm"),
  minimumLengthCm: int("minimumLengthCm"),
  maturityStartDays: int("maturityStartDays"),
  maturityEndDays: int("maturityEndDays"),
  sowingMonths: json("sowingMonths").$type<number[]>().$defaultFn(() => []),
  plantingMonths: json("plantingMonths").$type<number[]>().$defaultFn(() => []),
  harvestMonths: json("harvestMonths").$type<number[]>().$defaultFn(() => []),
  careNotes: text("careNotes"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("garden_plants_household_name_unique").on(table.householdId, table.name),
  foreignKey({ name: "gardenPlants_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenPlants_parentPlantId_fk", columns: [table.parentPlantId], foreignColumns: [table.id] }).onDelete("set null"),
  foreignKey({ name: "gardenPlants_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export type GardenPlant = typeof gardenPlants.$inferSelect;

export const gardenPlantings = mysqlTable("garden_plantings", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  gardenBedId: int("gardenBedId").notNull(),
  gardenPlantId: int("gardenPlantId").notNull(),
  displayName: varchar("displayName", { length: 255 }),
  quantity: int("quantity").default(1).notNull(),
  positionX: int("positionX"),
  positionY: int("positionY"),
  footprintKind: mysqlEnum("footprintKind", ["plant", "area", "field"]).default("plant").notNull(),
  footprintWidthCm: int("footprintWidthCm"),
  footprintHeightCm: int("footprintHeightCm"),
  footprintAreaCm2: int("footprintAreaCm2"),
  rowSpacingCm: int("rowSpacingCm"),
  lengthSpacingCm: int("lengthSpacingCm"),
  rotationDegrees: int("rotationDegrees").default(0).notNull(),
  plantedAt: timestamp("plantedAt"),
  plannedFor: timestamp("plannedFor"),
  harvestStartDays: int("harvestStartDays"),
  harvestEndDays: int("harvestEndDays"),
  firstHarvestAt: timestamp("firstHarvestAt"),
  expectedHarvestAt: timestamp("expectedHarvestAt"),
  status: mysqlEnum("status", ["planned", "sown", "planted", "harvested", "removed"]).default("planned").notNull(),
  notes: text("notes"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  foreignKey({ name: "gardenPlantings_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenPlantings_gardenBedId_fk", columns: [table.gardenBedId], foreignColumns: [gardenBeds.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenPlantings_gardenPlantId_fk", columns: [table.gardenPlantId], foreignColumns: [gardenPlants.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenPlantings_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export type GardenPlanting = typeof gardenPlantings.$inferSelect;

/** Compatibility rules may be adapted per household without forcing universal gardening claims. */
export const gardenCompanionRules = mysqlTable("garden_companion_rules", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  sourcePlantId: int("sourcePlantId").notNull(),
  targetPlantId: int("targetPlantId").notNull(),
  relation: mysqlEnum("relation", ["beneficial", "avoid", "neutral"]).notNull(),
  note: text("note"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("garden_companion_rule_unique").on(table.householdId, table.sourcePlantId, table.targetPlantId),
  foreignKey({ name: "gardenCompanionRules_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenCompanionRules_sourcePlantId_fk", columns: [table.sourcePlantId], foreignColumns: [gardenPlants.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenCompanionRules_targetPlantId_fk", columns: [table.targetPlantId], foreignColumns: [gardenPlants.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenCompanionRules_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export const gardenCareTasks = mysqlTable("garden_care_tasks", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  gardenBedId: int("gardenBedId"),
  gardenPlantingId: int("gardenPlantingId"),
  taskType: mysqlEnum("taskType", ["sow", "plant", "water", "mulch", "fertilize", "weed", "harvest", "observe"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  dueDate: timestamp("dueDate"),
  isCompleted: boolean("isCompleted").default(false).notNull(),
  notes: text("notes"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  foreignKey({ name: "gardenCareTasks_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenCareTasks_gardenBedId_fk", columns: [table.gardenBedId], foreignColumns: [gardenBeds.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenCareTasks_gardenPlantingId_fk", columns: [table.gardenPlantingId], foreignColumns: [gardenPlantings.id] }).onDelete("cascade"),
  foreignKey({ name: "gardenCareTasks_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

/** Month-based care recommendations complement manual care tasks and seasonal sowing plans. */
export const gardenSeasonalCareRules = mysqlTable("garden_seasonal_care_rules", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  gardenPlantId: int("gardenPlantId"),
  taskType: mysqlEnum("taskType", ["water", "mulch", "fertilize", "weed", "observe"]).notNull(),
  months: json("months").$type<number[]>().$defaultFn(() => []),
  title: varchar("title", { length: 255 }).notNull(),
  notes: text("notes"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  foreignKey({ name: "garden_season_rule_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "garden_season_rule_gardenPlantId_fk", columns: [table.gardenPlantId], foreignColumns: [gardenPlants.id] }).onDelete("cascade"),
  foreignKey({ name: "garden_season_rule_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

/**
 * Warehouse locations - physical or logical storage places within a household.
 * Examples: pantry, cellar shelf, garage cabinet, or medication drawer.
 */
export const warehouseLocations = mysqlTable("warehouse_locations", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  parentLocationId: int("parentLocationId"),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description"),
  sortOrder: int("sortOrder").default(0).notNull(),
  isArchived: boolean("isArchived").default(false).notNull(),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("warehouse_locations_household_name_unique").on(table.householdId, table.name),
  foreignKey({ name: "wh_location_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_location_parentLocationId_fk", columns: [table.parentLocationId], foreignColumns: [table.id] }).onDelete("set null"),
  foreignKey({ name: "wh_location_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export type WarehouseLocation = typeof warehouseLocations.$inferSelect;
export type InsertWarehouseLocation = typeof warehouseLocations.$inferInsert;

/**
 * Inventory item barcodes - accepts both product codes and internally generated labels.
 * Codes are unique per household so a scan always resolves to exactly one inventory item.
 */
export const inventoryItemBarcodes = mysqlTable("inventory_item_barcodes", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  inventoryItemId: int("inventoryItemId").notNull(),
  code: varchar("code", { length: 128 }).notNull(),
  codeType: mysqlEnum("codeType", ["internal", "ean13", "ean8", "upca", "upce", "gtin", "other"]).default("other").notNull(),
  isPrimary: boolean("isPrimary").default(false).notNull(),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("inventory_item_barcodes_household_code_unique").on(table.householdId, table.code),
  foreignKey({ name: "item_barcode_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "item_barcode_inventoryItemId_fk", columns: [table.inventoryItemId], foreignColumns: [inventoryItems.id] }).onDelete("cascade"),
  foreignKey({ name: "item_barcode_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export type InventoryItemBarcode = typeof inventoryItemBarcodes.$inferSelect;
export type InsertInventoryItemBarcode = typeof inventoryItemBarcodes.$inferInsert;

/**
 * Inventory warehouse stock - the current stock and optional reorder threshold for one item at one location.
 * The total item quantity remains a denormalized aggregate for legacy inventory and borrowing views.
 */
export const inventoryWarehouseStock = mysqlTable("inventory_warehouse_stock", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  inventoryItemId: int("inventoryItemId").notNull(),
  warehouseLocationId: int("warehouseLocationId").notNull(),
  quantity: decimal("quantity", { precision: 10, scale: 3 }).default("0").notNull(),
  minimumStock: decimal("minimumStock", { precision: 10, scale: 3 }),
  updatedBy: int("updatedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("inventory_warehouse_stock_item_location_unique").on(table.inventoryItemId, table.warehouseLocationId),
  foreignKey({ name: "wh_stock_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_stock_inventoryItemId_fk", columns: [table.inventoryItemId], foreignColumns: [inventoryItems.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_stock_warehouseLocationId_fk", columns: [table.warehouseLocationId], foreignColumns: [warehouseLocations.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_stock_updatedBy_fk", columns: [table.updatedBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export type InventoryWarehouseStock = typeof inventoryWarehouseStock.$inferSelect;
export type InsertInventoryWarehouseStock = typeof inventoryWarehouseStock.$inferInsert;

/**
 * Inventory stock movements - immutable audit log for incoming, outgoing, corrective and transfer bookings.
 */
export const inventoryStockMovements = mysqlTable("inventory_stock_movements", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  inventoryItemId: int("inventoryItemId").notNull(),
  movementType: mysqlEnum("movementType", ["initial", "inbound", "outbound", "transfer", "correction"]).notNull(),
  quantity: decimal("quantity", { precision: 10, scale: 3 }).notNull(),
  sourceLocationId: int("sourceLocationId"),
  targetLocationId: int("targetLocationId"),
  barcodeValue: varchar("barcodeValue", { length: 128 }),
  note: text("note"),
  reversalOfMovementId: int("reversalOfMovementId"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("stock_movement_reversal_of_unique").on(table.reversalOfMovementId),
  foreignKey({ name: "stock_move_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "stock_move_inventoryItemId_fk", columns: [table.inventoryItemId], foreignColumns: [inventoryItems.id] }).onDelete("cascade"),
  foreignKey({ name: "stock_move_sourceLocationId_fk", columns: [table.sourceLocationId], foreignColumns: [warehouseLocations.id] }).onDelete("set null"),
  foreignKey({ name: "stock_move_targetLocationId_fk", columns: [table.targetLocationId], foreignColumns: [warehouseLocations.id] }).onDelete("set null"),
  foreignKey({ name: "stock_move_reversalOfMovementId_fk", columns: [table.reversalOfMovementId], foreignColumns: [table.id] }).onDelete("set null"),
  foreignKey({ name: "stock_move_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export type InventoryStockMovement = typeof inventoryStockMovements.$inferSelect;
export type InsertInventoryStockMovement = typeof inventoryStockMovements.$inferInsert;

/**
 * Suppliers and their article-specific conditions. Prices are kept separately in
 * warehouse_supplier_prices so historic purchasing conditions remain auditable.
 */
export const warehouseSuppliers = mysqlTable("warehouse_suppliers", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  contactName: varchar("contactName", { length: 160 }),
  email: varchar("email", { length: 320 }),
  phone: varchar("phone", { length: 60 }),
  website: varchar("website", { length: 500 }),
  notes: text("notes"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("warehouse_suppliers_household_name_unique").on(table.householdId, table.name),
  foreignKey({ name: "warehouseSuppliers_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "warehouseSuppliers_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export const warehouseSupplierItems = mysqlTable("warehouse_supplier_items", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  supplierId: int("supplierId").notNull(),
  inventoryItemId: int("inventoryItemId").notNull(),
  supplierSku: varchar("supplierSku", { length: 128 }),
  productUrl: varchar("productUrl", { length: 500 }),
  isPreferred: boolean("isPreferred").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("warehouse_supplier_item_unique").on(table.supplierId, table.inventoryItemId),
  foreignKey({ name: "wh_supplier_item_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_supplier_item_supplierId_fk", columns: [table.supplierId], foreignColumns: [warehouseSuppliers.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_supplier_item_inventoryItemId_fk", columns: [table.inventoryItemId], foreignColumns: [inventoryItems.id] }).onDelete("cascade"),
]);

export const warehouseSupplierPrices = mysqlTable("warehouse_supplier_prices", {
  id: int("id").autoincrement().primaryKey(),
  supplierItemId: int("supplierItemId").notNull(),
  price: decimal("price", { precision: 12, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).default("EUR").notNull(),
  purchasedAt: datetime("purchasedAt").default(sql`CURRENT_TIMESTAMP`).notNull(),
  note: text("note"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  foreignKey({ name: "wh_price_supplierItemId_fk", columns: [table.supplierItemId], foreignColumns: [warehouseSupplierItems.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_price_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

/**
 * Lots track the remaining quantity of a dated batch at one storage location.
 * Lot movements attach the immutable inventory history to the physical batch.
 */
export const warehouseLots = mysqlTable("warehouse_lots", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  inventoryItemId: int("inventoryItemId").notNull(),
  warehouseLocationId: int("warehouseLocationId").notNull(),
  supplierItemId: int("supplierItemId"),
  batchNumber: varchar("batchNumber", { length: 128 }),
  quantity: decimal("quantity", { precision: 10, scale: 3 }).default("0").notNull(),
  receivedAt: datetime("receivedAt").default(sql`CURRENT_TIMESTAMP`).notNull(),
  expiresAt: datetime("expiresAt"),
  status: mysqlEnum("status", ["active", "depleted", "expired", "archived"]).default("active").notNull(),
  note: text("note"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  foreignKey({ name: "warehouseLots_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "warehouseLots_inventoryItemId_fk", columns: [table.inventoryItemId], foreignColumns: [inventoryItems.id] }).onDelete("cascade"),
  foreignKey({ name: "warehouseLots_warehouseLocationId_fk", columns: [table.warehouseLocationId], foreignColumns: [warehouseLocations.id] }).onDelete("cascade"),
  foreignKey({ name: "warehouseLots_supplierItemId_fk", columns: [table.supplierItemId], foreignColumns: [warehouseSupplierItems.id] }).onDelete("set null"),
  foreignKey({ name: "warehouseLots_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export const warehouseLotMovements = mysqlTable("warehouse_lot_movements", {
  id: int("id").autoincrement().primaryKey(),
  warehouseLotId: int("warehouseLotId").notNull(),
  stockMovementId: int("stockMovementId"),
  quantityDelta: decimal("quantityDelta", { precision: 10, scale: 3 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => [
  foreignKey({ name: "wh_lot_move_warehouseLotId_fk", columns: [table.warehouseLotId], foreignColumns: [warehouseLots.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_lot_move_stockMovementId_fk", columns: [table.stockMovementId], foreignColumns: [inventoryStockMovements.id] }).onDelete("set null"),
]);

/** Guided stocktakes preserve the expected snapshot alongside a member's counted amount. */
export const warehouseInventorySessions = mysqlTable("warehouse_inventory_sessions", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  status: mysqlEnum("status", ["planned", "active", "completed", "archived"]).default("planned").notNull(),
  startedAt: datetime("startedAt"),
  completedAt: datetime("completedAt"),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  foreignKey({ name: "wh_inv_session_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_inv_session_createdBy_fk", columns: [table.createdBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

export const warehouseInventoryEntries = mysqlTable("warehouse_inventory_entries", {
  id: int("id").autoincrement().primaryKey(),
  sessionId: int("sessionId").notNull(),
  inventoryItemId: int("inventoryItemId").notNull(),
  warehouseLocationId: int("warehouseLocationId").notNull(),
  expectedQuantity: decimal("expectedQuantity", { precision: 10, scale: 3 }).notNull(),
  countedQuantity: decimal("countedQuantity", { precision: 10, scale: 3 }),
  countedBy: int("countedBy"),
  countedAt: datetime("countedAt"),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("warehouse_inventory_entry_unique").on(table.sessionId, table.inventoryItemId, table.warehouseLocationId),
  foreignKey({ name: "wh_inv_entry_sessionId_fk", columns: [table.sessionId], foreignColumns: [warehouseInventorySessions.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_inv_entry_inventoryItemId_fk", columns: [table.inventoryItemId], foreignColumns: [inventoryItems.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_inv_entry_warehouseLocationId_fk", columns: [table.warehouseLocationId], foreignColumns: [warehouseLocations.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_inv_entry_countedBy_fk", columns: [table.countedBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

/** Per-member warehouse permissions; missing entries never grant management rights. */
export const warehouseMemberPermissions = mysqlTable("warehouse_member_permissions", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull(),
  memberId: int("memberId").notNull(),
  role: mysqlEnum("role", ["viewer", "operator", "manager"]).default("viewer").notNull(),
  updatedBy: int("updatedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [
  uniqueIndex("warehouse_member_permission_unique").on(table.householdId, table.memberId),
  foreignKey({ name: "wh_member_perm_householdId_fk", columns: [table.householdId], foreignColumns: [households.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_member_perm_memberId_fk", columns: [table.memberId], foreignColumns: [householdMembers.id] }).onDelete("cascade"),
  foreignKey({ name: "wh_member_perm_updatedBy_fk", columns: [table.updatedBy], foreignColumns: [householdMembers.id] }).onDelete("set null"),
]);

/**
 * Allowed households for inventory items with 'selected' visibility
 * Lists which specific households are allowed to see and borrow an item
 */
export const inventoryItemAllowedHouseholds = mysqlTable("inventory_item_allowed_households", {
  id: int("id").autoincrement().primaryKey(),
  inventoryItemId: int("inventoryItemId").notNull().references(() => inventoryItems.id, { onDelete: "cascade" }),
  allowedHouseholdId: int("allowedHouseholdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type InventoryItemAllowedHousehold = typeof inventoryItemAllowedHouseholds.$inferSelect;
export type InsertInventoryItemAllowedHousehold = typeof inventoryItemAllowedHouseholds.$inferInsert;

/**
 * Inventory ownership - tracks personal ownership of inventory items
 */
export const inventoryOwnership = mysqlTable("inventory_ownership", {
  id: int("id").autoincrement().primaryKey(),
  inventoryItemId: int("inventoryItemId").notNull().references(() => inventoryItems.id, { onDelete: "cascade" }),
  memberId: int("memberId").notNull().references(() => householdMembers.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type InventoryOwnership = typeof inventoryOwnership.$inferSelect;
export type InsertInventoryOwnership = typeof inventoryOwnership.$inferInsert;

/**
 * Activity history for tracking actions across the household
 */
export const activityHistory = mysqlTable("activity_history", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  memberId: int("memberId").references(() => householdMembers.id, { onDelete: "set null" }),
  activityType: mysqlEnum("activityType", ["shopping", "task", "project", "member", "inventory", "calendar", "borrow", "other"]).notNull(),
  action: varchar("action", { length: 100 }).notNull(),
  description: text("description").notNull(),
  relatedItemId: int("relatedItemId"),
  comment: text("comment"),
  photoUrl: text("photoUrl"),
  photoUrls: json("photoUrls").$type<string[] | {url: string, filename: string}[]>(),
  fileUrls: json("fileUrls").$type<string[] | {url: string, filename: string}[]>(),
  metadata: json("metadata").$type<Record<string, any>>(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ActivityHistory = typeof activityHistory.$inferSelect;
export type InsertActivityHistory = typeof activityHistory.$inferInsert;

/**
 * Borrow requests for inventory items
 * Supports both household-internal and future cross-household borrowing
 */
export const borrowRequests = mysqlTable("borrow_requests", {
  id: int("id").autoincrement().primaryKey(),
  inventoryItemId: int("inventoryItemId").notNull().references(() => inventoryItems.id, { onDelete: "cascade" }),
  borrowerHouseholdId: int("borrowerHouseholdId").notNull().references(() => households.id),
  borrowerMemberId: int("borrowerMemberId").references(() => householdMembers.id, { onDelete: "set null" }),
  ownerHouseholdId: int("ownerHouseholdId").notNull().references(() => households.id),
  status: mysqlEnum("status", ["pending", "approved", "active", "completed", "rejected", "cancelled"]).default("pending").notNull(),
  startDate: timestamp("startDate").notNull(),
  endDate: timestamp("endDate").notNull(),
  requestMessage: text("requestMessage"),
  responseMessage: text("responseMessage"),
  approvedBy: int("approvedBy").references(() => householdMembers.id),
  approvedAt: timestamp("approvedAt"),
  borrowedAt: timestamp("borrowedAt"), // When item was actually picked up
  pickupComment: text("pickupComment"), // Comment at pickup
  pickupPhotoUrl: text("pickupPhotoUrl"), // Photo taken at pickup
  returnedAt: timestamp("returnedAt"), // When item was actually returned
  returnComment: text("returnComment"), // Comment at return
  returnPhotoUrl: text("returnPhotoUrl"), // Photo taken at return
  calendarEventId: int("calendarEventId"), // Link to calendar event (future)
  loanQuantity: int("loanQuantity").default(1).notNull(), // Number of units borrowed
  returnedQuantity: int("returnedQuantity").default(0).notNull(), // Number of units already returned
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type BorrowRequest = typeof borrowRequests.$inferSelect;
export type InsertBorrowRequest = typeof borrowRequests.$inferInsert;

/**
 * Partial return events for borrow requests with quantity tracking
 * Each row represents one partial (or full) return action
 */
export const borrowQuantityReturns = mysqlTable("borrow_quantity_returns", {
  id: int("id").autoincrement().primaryKey(),
  borrowRequestId: int("borrowRequestId").notNull().references(() => borrowRequests.id, { onDelete: "cascade" }),
  returnedQty: int("returnedQty").notNull(), // How many units were returned in this action
  returnedByMemberId: int("returnedByMemberId").references(() => householdMembers.id, { onDelete: "set null" }),
  note: text("note"),
  returnedAt: timestamp("returnedAt").defaultNow().notNull(),
});

export type BorrowQuantityReturn = typeof borrowQuantityReturns.$inferSelect;
export type InsertBorrowQuantityReturn = typeof borrowQuantityReturns.$inferInsert;

/**
 * Calendar events - for tasks, borrows, and other scheduled activities
 */
export const calendarEvents = mysqlTable("calendar_events", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  startDate: timestamp("startDate").notNull(),
  endDate: timestamp("endDate"),
  eventType: mysqlEnum("eventType", ["task", "borrow_start", "borrow_return", "reminder", "other"]).default("other").notNull(),
  icon: varchar("icon", { length: 10 }), // Emoji icon for visual distinction
  relatedTaskId: int("relatedTaskId").references(() => tasks.id, { onDelete: "cascade" }),
  relatedBorrowId: int("relatedBorrowId").references(() => borrowRequests.id, { onDelete: "cascade" }),
  isCompleted: boolean("isCompleted").default(false).notNull(),
  completedAt: timestamp("completedAt"),
  createdBy: int("createdBy").references(() => householdMembers.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type CalendarEvent = typeof calendarEvents.$inferSelect;
export type InsertCalendarEvent = typeof calendarEvents.$inferInsert;

/**
 * Borrow guidelines for inventory items
 * Defines rules, checklists, and photo requirements for borrowing
 */
export const borrowGuidelines = mysqlTable("borrow_guidelines", {
  id: int("id").autoincrement().primaryKey(),
  inventoryItemId: int("inventoryItemId").notNull().references(() => inventoryItems.id, { onDelete: "cascade" }),
  instructionsText: text("instructionsText"), // Free-text instructions (e.g., "Vollgetankt zurückgeben")
  checklistItems: json("checklistItems").$type<Array<{id: string, label: string, required: boolean}>>(), // Checklist items as JSON
  photoRequirements: json("photoRequirements").$type<Array<{id: string, label: string, examplePhotoUrl?: string, required: boolean}>>(), // Photo requirements with optional example
  createdBy: int("createdBy").notNull().references(() => householdMembers.id),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type BorrowGuideline = typeof borrowGuidelines.$inferSelect;
export type InsertBorrowGuideline = typeof borrowGuidelines.$inferInsert;

/**
 * Photos taken during borrow return process
 * Links to borrow request and guideline photo requirement
 */
export const borrowReturnPhotos = mysqlTable("borrow_return_photos", {
  id: int("id").autoincrement().primaryKey(),
  borrowRequestId: int("borrowRequestId").notNull().references(() => borrowRequests.id, { onDelete: "cascade" }),
  photoRequirementId: varchar("photoRequirementId", { length: 255 }), // ID from borrowGuidelines.photoRequirements
  photoUrl: text("photoUrl").notNull(),
  filename: varchar("filename", { length: 255 }),
  uploadedBy: int("uploadedBy").notNull().references(() => householdMembers.id),
  uploadedAt: timestamp("uploadedAt").defaultNow().notNull(),
});

export type BorrowReturnPhoto = typeof borrowReturnPhotos.$inferSelect;
export type InsertBorrowReturnPhoto = typeof borrowReturnPhotos.$inferInsert;

/**
 * Relations for better query experience
 */
export const householdsRelations = relations(households, ({ many, one }) => ({
  members: many(householdMembers),
  shoppingItems: many(shoppingItems),
  tasks: many(tasks),
  projectHouseholds: many(projectHouseholds),
  activityHistory: many(activityHistory),
  creator: one(users, {
    fields: [households.createdBy],
    references: [users.id],
  }),
}));

export const householdMembersRelations = relations(householdMembers, ({ one, many }) => ({
  household: one(households, {
    fields: [householdMembers.householdId],
    references: [households.id],
  }),
  user: one(users, {
    fields: [householdMembers.userId],
    references: [users.id],
  }),
  shoppingItemsAdded: many(shoppingItems, { relationName: "addedBy" }),
  shoppingItemsCompleted: many(shoppingItems, { relationName: "completedBy" }),
  tasksAssigned: many(tasks, { relationName: "assignedTo" }),
  tasksCompleted: many(tasks, { relationName: "completedBy" }),
  tasksCreated: many(tasks, { relationName: "createdBy" }),
  projectsCreated: many(projects),
  activityHistory: many(activityHistory),
  taskRotationExclusions: many(taskRotationExclusions),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  creator: one(householdMembers, {
    fields: [projects.createdBy],
    references: [householdMembers.id],
  }),
  projectHouseholds: many(projectHouseholds),
}));


/**
 * Household connections - represents relationships between households (neighborhood network)
 * Status: pending (invitation sent), accepted (connected), rejected
 */
export const householdConnections = mysqlTable("household_connections", {
  id: int("id").autoincrement().primaryKey(),
  requestingHouseholdId: int("requestingHouseholdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  targetHouseholdId: int("targetHouseholdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  status: mysqlEnum("status", ["pending", "accepted", "rejected"]).default("pending").notNull(),
  requestedBy: int("requestedBy").references(() => householdMembers.id, { onDelete: "set null" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type HouseholdConnection = typeof householdConnections.$inferSelect;
export type InsertHouseholdConnection = typeof householdConnections.$inferInsert;

/**
 * Shared tasks - links tasks to multiple households for cross-household collaboration
 */
export const sharedTasks = mysqlTable("shared_tasks", {
  id: int("id").autoincrement().primaryKey(),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type SharedTask = typeof sharedTasks.$inferSelect;
export type InsertSharedTask = typeof sharedTasks.$inferInsert;

/**
 * Task occurrence items - links inventory items to specific task occurrences
 * Enables tracking which items are needed for each occurrence of a rotating/recurring task
 */
export const taskOccurrenceItems = mysqlTable("task_occurrence_items", {
  id: int("id").autoincrement().primaryKey(),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  occurrenceNumber: int("occurrenceNumber").notNull(), // Which occurrence this item is for (1, 2, 3...)
  inventoryItemId: int("inventoryItemId").notNull().references(() => inventoryItems.id, { onDelete: "cascade" }),
  borrowStartDate: datetime("borrowStartDate"), // When the item should be borrowed
  borrowEndDate: datetime("borrowEndDate"), // When the item should be returned
  borrowStatus: mysqlEnum("borrowStatus", ["pending", "borrowed", "returned", "overdue"]).default("pending").notNull(),
  borrowRequestId: int("borrowRequestId").references(() => borrowRequests.id), // Link to actual borrow request if created
  notes: text("notes"), // Special instructions for this item usage
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type TaskOccurrenceItem = typeof taskOccurrenceItems.$inferSelect;
export type InsertTaskOccurrenceItem = typeof taskOccurrenceItems.$inferInsert;

/**
 * Relations for household connections
 */
export const householdConnectionsRelations = relations(householdConnections, ({ one }) => ({
  requestingHousehold: one(households, {
    fields: [householdConnections.requestingHouseholdId],
    references: [households.id],
    relationName: "requestingHousehold",
  }),
  targetHousehold: one(households, {
    fields: [householdConnections.targetHouseholdId],
    references: [households.id],
    relationName: "targetHousehold",
  }),
  requester: one(householdMembers, {
    fields: [householdConnections.requestedBy],
    references: [householdMembers.id],
  }),
}));

/**
 * Relations for shared tasks
 */
export const sharedTasksRelations = relations(sharedTasks, ({ one }) => ({
  task: one(tasks, {
    fields: [sharedTasks.taskId],
    references: [tasks.id],
  }),
  household: one(households, {
    fields: [sharedTasks.householdId],
    references: [households.id],
  }),
}));

/**
 * Household dissolve votes - tracks which members have voted to dissolve the household
 * Dissolution requires a majority vote (> 50% of active members)
 */
export const householdDissolveVotes = mysqlTable("household_dissolve_votes", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  memberId: int("memberId").notNull().references(() => householdMembers.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type HouseholdDissolveVote = typeof householdDissolveVotes.$inferSelect;
export type InsertHouseholdDissolveVote = typeof householdDissolveVotes.$inferInsert;

/**
 * Demo sessions - temporary sessions for unauthenticated users trying the app
 * Each session gets its own isolated household with seed data.
 * Sessions expire after 24 hours and are cleaned up by a cron job.
 * When a user registers, they can claim the demo household (claimDemoSession).
 */
export const demoSessions = mysqlTable("demo_sessions", {
  id: int("id").autoincrement().primaryKey(),
  token: varchar("token", { length: 128 }).notNull().unique(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  memberId: int("memberId").notNull().references(() => householdMembers.id, { onDelete: "cascade" }),
  claimedByUserId: int("claimedByUserId").references(() => users.id, { onDelete: "set null" }),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type DemoSession = typeof demoSessions.$inferSelect;
export type InsertDemoSession = typeof demoSessions.$inferInsert;

/**
 * Task category assignments - Zuordnung von haushaltweiten Kategorien (shopping_categories) zu Aufgaben (n:m)
 */
export const taskCategoryAssignments = mysqlTable("task_category_assignments", {
  id: int("id").autoincrement().primaryKey(),
  taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  categoryId: int("categoryId").notNull().references(() => shoppingCategories.id, { onDelete: "cascade" }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TaskCategoryAssignment = typeof taskCategoryAssignments.$inferSelect;
export type InsertTaskCategoryAssignment = typeof taskCategoryAssignments.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// PLANKISTE – Vorlagen für wiederkehrende Einkäufe, Aufgaben und Projekte
// ─────────────────────────────────────────────────────────────────────────────

/**
 * planTemplates – eine Vorlage (z.B. „Wocheneinkauf", „Grillabend")
 * Typ: "shopping" | "tasks" | "project" | "mixed"
 * Wird haushaltsweit gespeichert; createdByMemberId für spätere Mitglieder-Kartei.
 */
export const planTemplates = mysqlTable("plan_templates", {
  id: int("id").autoincrement().primaryKey(),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  createdByMemberId: int("createdByMemberId").references(() => householdMembers.id, { onDelete: "set null" }),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  type: mysqlEnum("type", ["shopping", "tasks", "project", "mixed"]).default("shopping").notNull(),
  tags: json("tags").$type<string[]>().$defaultFn(() => []),
  usageCount: int("usageCount").default(0).notNull(),
  lastUsedAt: datetime("lastUsedAt"),
  isArchived: boolean("isArchived").default(false).notNull(),
  // Variablen-System: Schalter und Variablen-Liste
  enableVariables: boolean("enableVariables").default(false).notNull(),
  variables: json("variables").$type<PlanVariable[]>(),
  // Phasen-System: Liste der Phasen (max. 12)
  phases: json("phases").$type<PlanPhase[]>(),
  createdAt: datetime("createdAt").$defaultFn(() => new Date()).notNull(),
  updatedAt: datetime("updatedAt").$defaultFn(() => new Date()).notNull(),
});
/** Eine Variable in einer Plan-Vorlage */
export type PlanVariable = {
  name: string;         // z.B. "HochbeetLänge"
  color: string;        // Hex-Farbe, z.B. "#3b82f6"
  value?: string;       // Direktwert oder Formel, z.B. "120" oder "VARHöhe * 2"
  unit?: string;        // Einheit, z.B. "cm", "Stück"
  description?: string; // Freitext-Beschreibung
};
/** Erweiterter PlanVariable-Typ mit allen Feldern (inkl. Schieberegler-Grenzen) */
export type PlanVariableFull = PlanVariable & {
  alias?: string;       // Alias-Name, z.B. "Länge"
  min?: number;         // Untere Grenze für Schieberegler
  max?: number;         // Obere Grenze für Schieberegler
  locked?: boolean;     // Eingabe gesperrt
};
/** Eine Phase in einer Plan-Vorlage (max. 12) */
export type PlanPhase = {
  id: string;     // z.B. "ph_1"
  name: string;   // z.B. "Vorbereitung"
  color: string;  // Hex-Farbe, z.B. "#3b82f6"
  order: number;  // Reihenfolge (0-basiert)
  status?: "pending" | "active" | "completed"; // Nur in Projekten verwendet
};
export type PlanTemplate = typeof planTemplates.$inferSelect;
export type InsertPlanTemplate = typeof planTemplates.$inferInsert;

/**
 * planTemplateShoppingItems – Einkaufsartikel innerhalb einer Vorlage
 * Spiegelt die Felder von shoppingItems wider (ohne haushaltId, isCompleted, etc.)
 */
export const planTemplateShoppingItems = mysqlTable("plan_template_shopping_items", {
  id: int("id").autoincrement().primaryKey(),
  templateId: int("templateId").notNull().references(() => planTemplates.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  categoryId: int("categoryId").references(() => shoppingCategories.id, { onDelete: "set null" }),
  quantity: varchar("quantity", { length: 255 }),
  unitId: int("unitId").references(() => itemUnits.id, { onDelete: "set null" }),
  details: mediumtext("notes"), // Bestehende Spalte weiterverwenden: kein Umkopieren oder Löschen nötig.
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: datetime("createdAt").$defaultFn(() => new Date()).notNull(),
});
export type PlanTemplateShoppingItem = typeof planTemplateShoppingItems.$inferSelect;
export type InsertPlanTemplateShoppingItem = typeof planTemplateShoppingItems.$inferInsert;

/**
 * planTemplateInstances – jede gestartete Instanz einer Vorlage
 * Verknüpft eine Vorlage mit der resultierenden Einkaufsliste (shoppingItems-Gruppe)
 * oder zukünftig mit Aufgaben/Projekten.
 */
export const planTemplateInstances = mysqlTable("plan_template_instances", {
  id: int("id").autoincrement().primaryKey(),
  templateId: int("templateId").notNull().references(() => planTemplates.id, { onDelete: "cascade" }),
  householdId: int("householdId").notNull().references(() => households.id, { onDelete: "cascade" }),
  startedByMemberId: int("startedByMemberId").references(() => householdMembers.id, { onDelete: "set null" }),
  label: varchar("label", { length: 255 }),
  status: mysqlEnum("status", ["active", "completed", "cancelled"]).default("active").notNull(),
  startedAt: datetime("startedAt").$defaultFn(() => new Date()).notNull(),
  completedAt: datetime("completedAt"),
});
export type PlanTemplateInstance = typeof planTemplateInstances.$inferSelect;
export type InsertPlanTemplateInstance = typeof planTemplateInstances.$inferInsert;

/**
 * planInstanceShoppingItems – die konkreten Einkaufsartikel einer gestarteten Instanz
 * Kopie der Vorlagenartikel zum Zeitpunkt des Starts (entkoppelt von Vorlagenänderungen).
 * Verknüpft mit shoppingItemId sobald der Artikel in die Einkaufsliste übertragen wurde.
 */
export const planInstanceShoppingItems = mysqlTable("plan_instance_shopping_items", {
  id: int("id").autoincrement().primaryKey(),
  instanceId: int("instanceId").notNull().references(() => planTemplateInstances.id, { onDelete: "cascade" }),
  templateItemId: int("templateItemId").references(() => planTemplateShoppingItems.id, { onDelete: "set null" }),
  name: varchar("name", { length: 255 }).notNull(),
  categoryId: int("categoryId").references(() => shoppingCategories.id, { onDelete: "set null" }),
  quantity: varchar("quantity", { length: 255 }),
  unitId: int("unitId").references(() => itemUnits.id, { onDelete: "set null" }),
  details: mediumtext("notes"), // Fachlich Details; die physische Altspalte bleibt verlustfrei bestehen.
  sortOrder: int("sortOrder").default(0).notNull(),
  isTransferred: boolean("isTransferred").default(false).notNull(), // Wurde in Einkaufsliste übertragen?
  shoppingItemId: int("shoppingItemId").references(() => shoppingItems.id, { onDelete: "set null" }), // Verknüpfter Einkaufslisteneintrag
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type PlanInstanceShoppingItem = typeof planInstanceShoppingItems.$inferSelect;
export type InsertPlanInstanceShoppingItem = typeof planInstanceShoppingItems.$inferInsert;

/**
 * planTemplateTaskItems – Aufgaben innerhalb einer Vorlage
 * Spiegelt die wichtigsten Felder von tasks wider (ohne haushaltId, isCompleted etc.)
 */
export const planTemplateTaskItems = mysqlTable("plan_template_task_items", {
  id: int("id").autoincrement().primaryKey(),
  templateId: int("templateId").notNull().references(() => planTemplates.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  // Zuweisung: Array von householdMember-IDs (wird beim Transfer aufgelöst)
  assignedToMemberIds: json("assignedToMemberIds").$type<number[]>(),
  // Fälligkeit relativ zum Start (in Tagen, null = kein Fälligkeitsdatum)
  dueDaysFromStart: int("dueDaysFromStart"),
  // Häufigkeit
  frequency: mysqlEnum("frequency", ["once", "daily", "weekly", "monthly", "custom"]).default("once").notNull(),
  customFrequencyDays: int("customFrequencyDays"),
  repeatInterval: int("repeatInterval"),
  repeatUnit: mysqlEnum("repeatUnit", ["days", "weeks", "months", "irregular"]),
  // Dauer
  durationDays: int("durationDays").default(0),
  durationMinutes: int("durationMinutes").default(0),
  // Rotation
  enableRotation: boolean("enableRotation").default(false).notNull(),
  requiredPersons: int("requiredPersons"),
  // Vor-/Folgeaufgaben mit optionalem Zwischenabstand in Tagen
  // Format: [{id: number, gapDays?: number}]
  prerequisiteItemIds: json("prerequisiteItemIds").$type<{id: number; gapDays?: number}[]>(),
  followupItemIds: json("followupItemIds").$type<{id: number; gapDays?: number}[]>(),
  /** Durchlaufbezogene Variablen, die diese Planaufgabe als Eingabeaufgabe dokumentiert. */
  variableInputNames: json("variableInputNames").$type<string[]>(),
  sortOrder: int("sortOrder").default(0).notNull(),
  phaseId: varchar("phaseId", { length: 64 }),
  createdAt: datetime("createdAt").$defaultFn(() => new Date()).notNull(),
});
export type PlanTaskDependency = { id: number; gapDays?: number };
export type PlanTemplateTaskItem = typeof planTemplateTaskItems.$inferSelect;
export type InsertPlanTemplateTaskItem = typeof planTemplateTaskItems.$inferInsert;

/**
 * planInstanceTaskItems – die konkreten Aufgaben einer gestarteten Instanz
 * Kopie der Vorlagen-Aufgaben zum Zeitpunkt des Starts.
 * Verknüpft mit taskId sobald die Aufgabe auf der Aufgaben-Seite angelegt wurde.
 */
export const planInstanceTaskItems = mysqlTable("plan_instance_task_items", {
  id: int("id").autoincrement().primaryKey(),
  instanceId: int("instanceId").notNull().references(() => planTemplateInstances.id, { onDelete: "cascade" }),
  templateItemId: int("templateItemId").references(() => planTemplateTaskItems.id, { onDelete: "set null" }),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  assignedToMemberIds: json("assignedToMemberIds").$type<number[]>(),
  dueDaysFromStart: int("dueDaysFromStart"),
  frequency: mysqlEnum("frequency", ["once", "daily", "weekly", "monthly", "custom"]).default("once").notNull(),
  customFrequencyDays: int("customFrequencyDays"),
  repeatInterval: int("repeatInterval"),
  repeatUnit: mysqlEnum("repeatUnit", ["days", "weeks", "months", "irregular"]),
  durationDays: int("durationDays").default(0),
  durationMinutes: int("durationMinutes").default(0),
  enableRotation: boolean("enableRotation").default(false).notNull(),
  requiredPersons: int("requiredPersons"),
  // Vor-/Folgeaufgaben mit optionalem Zwischenabstand in Tagen
  prerequisiteItemIds: json("prerequisiteItemIds").$type<{id: number; gapDays?: number}[]>(),
  followupItemIds: json("followupItemIds").$type<{id: number; gapDays?: number}[]>(),
  sortOrder: int("sortOrder").default(0).notNull(),
  isTransferred: boolean("isTransferred").default(false).notNull(),
  taskId: int("taskId").references(() => tasks.id, { onDelete: "set null" }),
  createdAt: datetime("createdAt").$defaultFn(() => new Date()).notNull(),
});
export type PlanInstanceTaskItem = typeof planInstanceTaskItems.$inferSelect;
export type InsertPlanInstanceTaskItem = typeof planInstanceTaskItems.$inferInsert;

// ─── Plansack ────────────────────────────────────────────────────────────────

/**
 * Snapshot-Typ für eine Vorlage im Plansack.
 * Enthält alle Daten außer haushaltsspezifischen IDs (assignedToMemberId etc.)
 */
export interface PlanBagSnapshot {
  name: string;
  description?: string | null;
  type: "shopping" | "tasks" | "mixed";
  phases?: Array<{ id: string; name: string; color: string; order: number }>;
  variables?: Array<{
    name: string; color: string; value?: string; unit?: string;
    alias?: string; min?: string; max?: string; locked?: boolean;
  }>;
  enableVariables?: boolean;
  shoppingItems?: Array<{
    name: string; quantity?: string | null; unitSymbol?: string | null;
    unitName?: string | null; details?: string | null; categoryName?: string | null;
    /** Kompatibilität mit zuvor gespeicherten und geteilten Plansäcken. */
    notes?: string | null;
    categoryColor?: string | null; phaseId?: string | null; sortOrder?: number;
  }>;
  taskItems?: Array<{
    name: string; description?: string | null; dueDaysFromStart?: number | null;
    frequency?: string; customFrequencyDays?: number | null; repeatInterval?: number | null;
    repeatUnit?: string | null; durationDays?: number; durationMinutes?: number;
    enableRotation?: boolean; requiredPersons?: number | null;
    prerequisiteNames?: string[]; followupNames?: string[];
    gapDaysMap?: Record<string, number>; phaseId?: string | null; sortOrder?: number;
  }>;
  originalTemplateId?: number;
  originalHouseholdId?: number;
  snapshotAt: string; // ISO timestamp
}

/**
 * plan_bag_items – Nutzer-eigene Sammlung von Vorlagen-Snapshots.
 * Gehört zum Nutzer (userId), nicht zum Haushalt.
 */
export const planBagItems = mysqlTable("plan_bag_items", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  snapshot: json("snapshot").$type<PlanBagSnapshot>().notNull(),
  createdAt: datetime("createdAt").$defaultFn(() => new Date()).notNull(),
  updatedAt: datetime("updatedAt").$defaultFn(() => new Date()).notNull(),
});
export type PlanBagItem = typeof planBagItems.$inferSelect;

/**
 * plan_bag_shares – Share-Links für Plansack-Einträge.
 * Ein Share-Token erlaubt anderen Nutzern den Import.
 */
export const planBagShares = mysqlTable("plan_bag_shares", {
  id: int("id").autoincrement().primaryKey(),
  bagItemId: int("bagItemId").notNull().references(() => planBagItems.id, { onDelete: "cascade" }),
  token: varchar("token", { length: 64 }).notNull().unique(),
  createdAt: datetime("createdAt").$defaultFn(() => new Date()).notNull(),
  expiresAt: datetime("expiresAt"),
});
export type PlanBagShare = typeof planBagShares.$inferSelect;
