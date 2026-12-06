import { describe, expect, it } from "vitest";
import { shouldCreateNotification } from "./notificationHelpers";

describe("Benachrichtigungspräferenzen", () => {
  const disabledTaskPreferences = {
    enableTaskAssigned: false,
    enableTaskDue: false,
    enableTaskCompleted: false,
    enableComments: false,
  };

  it("unterdrückt nur die deaktivierten fachlichen Hinweisarten", () => {
    expect(shouldCreateNotification("task_assigned", disabledTaskPreferences)).toBe(false);
    expect(shouldCreateNotification("task_due", disabledTaskPreferences)).toBe(false);
    expect(shouldCreateNotification("task_completed", disabledTaskPreferences)).toBe(false);
    expect(shouldCreateNotification("comment_added", disabledTaskPreferences)).toBe(false);
    expect(shouldCreateNotification("reminder", disabledTaskPreferences)).toBe(true);
    expect(shouldCreateNotification("general", disabledTaskPreferences)).toBe(true);
  });

  it("behält die bisherigen Standardhinweise ohne gespeicherte Präferenzen bei", () => {
    expect(shouldCreateNotification("task_due")).toBe(true);
    expect(shouldCreateNotification("comment_added")).toBe(true);
  });

  it("unterdrückt bei unvollständigen Präferenzen nur die ausdrücklich deaktivierte Hinweisart", () => {
    const partialPreferences = {
      enableTaskAssigned: true,
      enableTaskDue: false,
      enableTaskCompleted: true,
      enableComments: true,
    };

    expect(shouldCreateNotification("task_assigned", partialPreferences)).toBe(true);
    expect(shouldCreateNotification("task_due", partialPreferences)).toBe(false);
    expect(shouldCreateNotification("task_completed", partialPreferences)).toBe(true);
    expect(shouldCreateNotification("comment_added", partialPreferences)).toBe(true);
    expect(shouldCreateNotification("reminder", partialPreferences)).toBe(true);
  });
});
