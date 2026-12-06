import { describe, expect, it } from "vitest";
import { summarizeMemberStatistics } from "./db";

describe("Mitgliederstatistik", () => {
  it("ordnet erledigte Aufgaben und Aktivitäten dem richtigen Mitglied zu", () => {
    const result = summarizeMemberStatistics(
      [{ id: 1, memberName: "Alex", photoUrl: null }, { id: 2, memberName: "Sam", photoUrl: "/manus-storage/sam.jpg" }],
      [{ completedBy: 1 }, { completedBy: 1 }, { completedBy: 2 }],
      [{ memberId: 2, createdAt: new Date("2026-08-25T12:00:00Z") }, { memberId: 1, createdAt: new Date("2026-08-24T12:00:00Z") }],
    );
    expect(result).toEqual([
      expect.objectContaining({ memberId: 1, completedTaskCount: 2, activityCount: 1 }),
      expect.objectContaining({ memberId: 2, completedTaskCount: 1, activityCount: 1, photoUrl: "/manus-storage/sam.jpg" }),
    ]);
  });
  it("ermittelt das tatsächliche Maximum auch bei unsortierten Aktivitäten", () => {
    const latest = new Date("2026-12-05T12:00:00Z");
    const [result] = summarizeMemberStatistics([{ id: 1, memberName: "Alex", photoUrl: null }], [], [
      { memberId: 1, createdAt: new Date("2026-01-01T12:00:00Z") },
      { memberId: 1, createdAt: latest },
      { memberId: 1, createdAt: new Date("2026-08-01T12:00:00Z") },
    ]);
    expect(result.activityCount).toBe(3);
    expect(result.lastActivityAt).toBe(latest);
  });
  it("ignoriert unbekannte/null Akteure und behält Mitglieder ohne Aktivität", () => {
    expect(summarizeMemberStatistics([{ id: 1, memberName: "Alex", photoUrl: null }], [{ completedBy: null }, { completedBy: 9 }], [{ memberId: null, createdAt: new Date() }, { memberId: 9, createdAt: new Date() }])).toEqual([
      { memberId: 1, memberName: "Alex", photoUrl: null, completedTaskCount: 0, activityCount: 0, lastActivityAt: null },
    ]);
  });
  it("verändert Eingaben nicht und liefert bei leerer Mitgliederliste nichts", () => {
    const members = [{ id: 1, memberName: "Alex", photoUrl: null }];
    const tasks = [{ completedBy: 1 }];
    const activities = [{ memberId: 1, createdAt: new Date() }];
    summarizeMemberStatistics(members, tasks, activities);
    expect(members).toHaveLength(1);
    expect(tasks).toEqual([{ completedBy: 1 }]);
    expect(activities).toHaveLength(1);
    expect(summarizeMemberStatistics([], tasks, activities)).toEqual([]);
  });
});
