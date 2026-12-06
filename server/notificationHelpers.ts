import { getDb } from "./db";
import { notificationPreferences, notifications } from "../drizzle/schema";
import { and, eq } from "drizzle-orm";

/**
 * Notification Helper Functions
 * Used to create notifications for various events
 */

export type NotificationType =
  | "task_assigned"
  | "task_due"
  | "task_completed"
  | "comment_added"
  | "reminder"
  | "general";

export type NotifLang = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";

interface CreateNotificationParams {
  householdId: number;
  memberId: number;
  type: NotificationType;
  title: string;
  message: string;
  relatedTaskId?: number;
  relatedProjectId?: number;
  /** Verhindert doppelte automatische Erinnerungen für denselben Termin. */
  dedupeKey?: string;
}

export function shouldCreateNotification(type: NotificationType, preferences?: Partial<Pick<typeof notificationPreferences.$inferSelect, "enableTaskAssigned" | "enableTaskDue" | "enableTaskCompleted" | "enableComments">>): boolean {
  const key = type === "task_assigned" ? "enableTaskAssigned" : type === "task_due" ? "enableTaskDue" : type === "task_completed" ? "enableTaskCompleted" : type === "comment_added" ? "enableComments" : null;
  return !key || preferences?.[key] !== false;
}

/** Simple multilingual helper */
function nt(lang: NotifLang, de: string, en: string, es: string, fr: string, zh: string, tr: string, ar: string): string {
  if (lang === "en") return en;
  if (lang === "es") return es;
  if (lang === "fr") return fr;
  if (lang === "zh") return zh;
  if (lang === "tr") return tr;
  if (lang === "ar") return ar;
  return de;
}

/**
 * Create a notification for a specific member
 */
export async function createNotification(params: CreateNotificationParams) {
  const {
    householdId,
    memberId,
    type,
    title,
    message,
    relatedTaskId,
    relatedProjectId,
    dedupeKey,
  } = params;

  const db = await getDb();
  if (!db) {
    console.warn("[Notifications] Cannot create notification: database not available");
    return;
  }

  const preferenceColumn = type === "task_assigned"
    ? notificationPreferences.enableTaskAssigned
    : type === "task_due"
      ? notificationPreferences.enableTaskDue
      : type === "task_completed"
        ? notificationPreferences.enableTaskCompleted
        : type === "comment_added"
          ? notificationPreferences.enableComments
          : null;

  if (preferenceColumn) {
    const [preferences] = await db.select({ enabled: preferenceColumn })
      .from(notificationPreferences)
      .where(and(
        eq(notificationPreferences.householdId, householdId),
        eq(notificationPreferences.memberId, memberId),
      ))
      .limit(1);
    const key = type === "task_assigned" ? "enableTaskAssigned" : type === "task_due" ? "enableTaskDue" : type === "task_completed" ? "enableTaskCompleted" : "enableComments";
    if (!shouldCreateNotification(type, preferences ? { [key]: preferences.enabled } : undefined)) return;
  }

  if (dedupeKey) {
    const [existing] = await db.select({ id: notifications.id })
      .from(notifications)
      .where(and(
        eq(notifications.householdId, householdId),
        eq(notifications.memberId, memberId),
        eq(notifications.dedupeKey, dedupeKey),
      ))
      .limit(1);
    if (existing) return;
  }

  await db.insert(notifications).values({
    householdId,
    memberId,
    type,
    title,
    message,
    relatedTaskId: relatedTaskId || null,
    relatedProjectId: relatedProjectId || null,
    dedupeKey: dedupeKey || null,
    isRead: false,
    createdAt: new Date(),
  });
}

/**
 * Create task assignment notification
 */
export async function notifyTaskAssigned(
  householdId: number,
  memberId: number,
  taskId: number,
  taskTitle: string,
  lang: NotifLang = "de"
) {
  await createNotification({
    householdId,
    memberId,
    type: "task_assigned",
    title: nt(lang,
      "Neue Aufgabe zugewiesen",
      "New task assigned",
      "Nueva tarea asignada",
      "Nouvelle tâche assignée",
      "已分配新任务",
      "Yeni görev atandı",
      "تم تعيين مهمة جديدة"
    ),
    message: nt(lang,
      `Ihnen wurde die Aufgabe "${taskTitle}" zugewiesen`,
      `You have been assigned the task "${taskTitle}"`,
      `Se le ha asignado la tarea "${taskTitle}"`,
      `La tâche « ${taskTitle} » vous a été assignée`,
      `任务"${taskTitle}"已分配给您`,
      `"${taskTitle}" görevi size atandı`,
      `تم تعيين مهمة "${taskTitle}" إليك`
    ),
    relatedTaskId: taskId,
  });
}

/**
 * Create task due notification
 */
export async function notifyTaskDue(
  householdId: number,
  memberId: number,
  taskId: number,
  taskTitle: string,
  daysUntilDue: number,
  isRecurring?: boolean,
  lang: NotifLang = "de",
  dedupeKey?: string,
) {
  const title = isRecurring
    ? nt(lang, "Termin anstehend", "Upcoming occurrence", "Cita próxima", "Rendez-vous à venir", "即将到来的计划", "Yaklaşan tekrar", "موعد قادم")
    : nt(lang, "Aufgabe fällig", "Task due", "Tarea pendiente", "Tâche à rendre", "任务即将到期", "Görev vadesi yaklaşıyor", "موعد المهمة");

  let message: string;
  if (daysUntilDue === 0) {
    message = isRecurring
      ? nt(lang,
          `Der nächste Termin für "${taskTitle}" ist heute!`,
          `The next occurrence of "${taskTitle}" is today!`,
          `¡La próxima cita para "${taskTitle}" es hoy!`,
          `Le prochain rendez-vous pour « ${taskTitle} » est aujourd'hui !`,
          `任务"${taskTitle}"的下一次计划就是今天！`,
          `"${taskTitle}" görevinin bir sonraki tekrarı bugün!`,
          `الموعد القادم لـ "${taskTitle}" هو اليوم!`
        )
      : nt(lang,
          `Die Aufgabe "${taskTitle}" ist heute fällig!`,
          `The task "${taskTitle}" is due today!`,
          `¡La tarea "${taskTitle}" vence hoy!`,
          `La tâche « ${taskTitle} » est à rendre aujourd'hui !`,
          `任务"${taskTitle}"今天到期！`,
          `"${taskTitle}" görevi bugün son tarihi!`,
          `مهمة "${taskTitle}" مستحقة اليوم!`
        );
  } else {
    message = isRecurring
      ? nt(lang,
          `Der nächste Termin für "${taskTitle}" ist in ${daysUntilDue} Tag(en)`,
          `The next occurrence of "${taskTitle}" is in ${daysUntilDue} day(s)`,
          `La próxima cita para "${taskTitle}" es en ${daysUntilDue} día(s)`,
          `Le prochain rendez-vous pour « ${taskTitle} » est dans ${daysUntilDue} jour(s)`,
          `任务"${taskTitle}"的下一次计划在 ${daysUntilDue} 天后`,
          `"${taskTitle}" görevinin bir sonraki tekrarı ${daysUntilDue} gün sonra`,
          `الموعد القادم لـ "${taskTitle}" بعد ${daysUntilDue} يوم(أيام)`
        )
      : nt(lang,
          `Die Aufgabe "${taskTitle}" ist in ${daysUntilDue} Tag(en) fällig`,
          `The task "${taskTitle}" is due in ${daysUntilDue} day(s)`,
          `La tarea "${taskTitle}" vence en ${daysUntilDue} día(s)`,
          `La tâche « ${taskTitle} » est à rendre dans ${daysUntilDue} jour(s)`,
          `任务"${taskTitle}"将在 ${daysUntilDue} 天后到期`,
          `"${taskTitle}" görevi ${daysUntilDue} gün içinde son tarihi`,
          `مهمة "${taskTitle}" مستحقة خلال ${daysUntilDue} يوم(أيام)`
        );
  }

  await createNotification({
    householdId,
    memberId,
    type: "task_due",
    title,
    message,
    relatedTaskId: taskId,
    dedupeKey,
  });
}

/**
 * Create task completion notification
 */
export async function notifyTaskCompleted(
  householdId: number,
  memberId: number,
  taskId: number,
  taskTitle: string,
  completedByName: string,
  lang: NotifLang = "de"
) {
  await createNotification({
    householdId,
    memberId,
    type: "task_completed",
    title: nt(lang,
      "Aufgabe erledigt",
      "Task completed",
      "Tarea completada",
      "Tâche terminée",
      "任务已完成",
      "Görev tamamlandı",
      "تم إنجاز المهمة"
    ),
    message: nt(lang,
      `${completedByName} hat die Aufgabe "${taskTitle}" erledigt`,
      `${completedByName} completed the task "${taskTitle}"`,
      `${completedByName} completó la tarea "${taskTitle}"`,
      `${completedByName} a terminé la tâche « ${taskTitle} »`,
      `${completedByName}已完成任务"${taskTitle}"`,
      `${completedByName} "${taskTitle}" görevini tamamladı`,
      `أتم ${completedByName} مهمة "${taskTitle}"`
    ),
    relatedTaskId: taskId,
  });
}

/**
 * Create comment notification
 */
export async function notifyCommentAdded(
  householdId: number,
  memberId: number,
  taskId: number,
  taskTitle: string,
  commenterName: string,
  lang: NotifLang = "de"
) {
  await createNotification({
    householdId,
    memberId,
    type: "comment_added",
    title: nt(lang,
      "Neuer Kommentar",
      "New comment",
      "Nuevo comentario",
      "Nouveau commentaire",
      "新评论",
      "Yeni yorum",
      "تعليق جديد"
    ),
    message: nt(lang,
      `${commenterName} hat einen Kommentar zu "${taskTitle}" hinzugefügt`,
      `${commenterName} added a comment to "${taskTitle}"`,
      `${commenterName} añadió un comentario a "${taskTitle}"`,
      `${commenterName} a ajouté un commentaire à « ${taskTitle} »`,
      `${commenterName}在"${taskTitle}"中添加了评论`,
      `${commenterName} "${taskTitle}" görevine yorum ekledi`,
      `أضاف ${commenterName} تعليقاً على "${taskTitle}"`
    ),
    relatedTaskId: taskId,
  });
}

/**
 * Create general reminder notification
 */
export async function notifyReminder(
  householdId: number,
  memberId: number,
  title: string,
  message: string,
  relatedTaskId?: number
) {
  await createNotification({
    householdId,
    memberId,
    type: "reminder",
    title,
    message,
    relatedTaskId,
  });
}
