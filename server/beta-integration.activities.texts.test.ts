import { describe, expect, it } from "vitest";
import { gardenActivity, warehouseActivity, warehouseAdvancedActivity, rotationScheduleUpdated, rotationOccurrenceChanged, occurrenceItemsRemoved, occurrenceItemBorrowUpdated, memberRenamed, memberInviteGenerated, memberRemoved, notificationPreferenceDetails, notificationPreferencesUpdated, householdConnectionChanged, planInstanceActivity } from "./activityTexts";
const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;
describe("Seven distinct additive household languages", () => {
  it("new helpers render distinct branches with actual arguments, not English/German fallback", () => {
    const helpers = [
      (l: typeof languages[number]) => rotationScheduleUpdated(l, "Mock", 5),
      (l: typeof languages[number]) => occurrenceItemsRemoved(l, 5, "Mock"),
      (l: typeof languages[number]) => occurrenceItemBorrowUpdated(l, "Item", "Mock"),
      (l: typeof languages[number]) => memberRenamed(l, "Old", "New"),
      (l: typeof languages[number]) => memberInviteGenerated(l, "Mock"),
      (l: typeof languages[number]) => memberRemoved(l, "Mock"),
      (l: typeof languages[number]) => warehouseActivity(l, "barcode", "Mock", "created"),
      (l: typeof languages[number]) => warehouseAdvancedActivity(l, "inventory_session", "Mock", "completed"),
      (l: typeof languages[number]) => gardenActivity(l, "bed", "Mock", "updated"),
    ];
    for (const helper of helpers) {
      const outputs = languages.map(helper);
      expect(new Set(outputs).size).toBe(7);
      for (const output of outputs) { expect(output).not.toContain("undefined"); expect(output).not.toContain("تم تم"); }
    }
  });
  it("localizes preference field labels, booleans, nulls and newer reminderDays", () => {
    for (const language of languages) {
      const details = notificationPreferenceDetails(language, { enableTaskDue: false, enableBrowserPush: true, taskDueReminderDays: 5, dndStartTime: null, unknownField: "must not leak" });
      expect(details).toHaveLength(4); expect(details.join(" ")).toContain("5");
      expect(details.join(" ")).not.toContain("unknownField");
      expect(details.join(" ")).not.toContain("enableTaskDue");
      expect(notificationPreferencesUpdated(language, details)).not.toContain("undefined");
      if (language !== "de") expect(details.join(" ")).not.toContain("Fällige Aufgaben");
    }
    expect(notificationPreferenceDetails("ar", { enableComments: false }).join()).toContain("التعليقات");
    expect(notificationPreferenceDetails("tr", { enableComments: false }).join()).toContain("Yorumlar");
  });
  it("each change variant remains distinguishable in each language", () => {
    for (const language of languages) {
      const changes = ["added", "removed", "skipped", "restored", "moved_up", "moved_down", "note_updated"] as const;
      expect(new Set(changes.map(change => rotationOccurrenceChanged(language, "Mock", 3, "2029-01-02", change))).size).toBe(changes.length);
      expect(householdConnectionChanged(language, "A", "B", "accepted")).not.toBe(householdConnectionChanged(language, "A", "B", "rejected"));
      expect(planInstanceActivity(language, "Mock", "completed")).not.toBe(planInstanceActivity(language, "Mock", "cancelled"));
    }
  });
});
