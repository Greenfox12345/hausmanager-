import { describe, expect, it } from "vitest";
import {
  householdCreated,
  householdConnectionChanged,
  householdOpened,
  gardenActivity,
  warehouseActivity,
  warehouseAdvancedActivity,
  planTemplateImported,
  planTemplateActivity,
  projectPlanActivity,
  planInstanceActivity,
  memberAdded,
  memberJoined,
  notificationCreated,
  rotationOccurrenceChanged,
  shoppingItemCompletionChanged,
} from "./activityTexts";

describe("Verlaufstext zur Haushaltsöffnung", () => {
  it("nennt Mitglied und Haushalt in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;

    for (const language of languages) {
      const message = householdOpened(language, "Gartenhaus", "Alex");
      expect(message).toContain("Alex");
      expect(message).toContain("Gartenhaus");
    }
  });
});

describe("Verlaufstext für Einkaufsstatus", () => {
  it("beschreibt Abhaken und Wiederöffnen mit dem betroffenen Artikel", () => {
    expect(shoppingItemCompletionChanged("de", "Hafermilch", true)).toContain("Hafermilch");
    expect(shoppingItemCompletionChanged("de", "Hafermilch", false)).toContain("Hafermilch");
    expect(shoppingItemCompletionChanged("en", "Oat milk", true)).toContain("purchased");
    expect(shoppingItemCompletionChanged("en", "Oat milk", false)).toContain("returned");
  });
});

describe("Verlaufstext für Benachrichtigungen", () => {
  it("nennt den Titel der erzeugten Benachrichtigung", () => {
    expect(notificationCreated("de", "Aufgabe fällig")).toContain("Aufgabe fällig");
    expect(notificationCreated("en", "Task due")).toContain("Task due");
  });
});

describe("Verlaufstexte für Haushaltsmitgliedschaft", () => {
  it("nennt Haushalt und Mitglied bei Erstellung, Beitritt und Platzhaltermitglied", () => {
    expect(householdCreated("de", "Gartenhaus")).toContain("Gartenhaus");
    expect(memberJoined("en", "Alex")).toContain("Alex");
    expect(memberAdded("fr", "Sam")).toContain("Sam");
  });
});

describe("Verlaufstext für Gartenänderungen", () => {
  it("nennt Objekt und Änderungsart in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;
    for (const language of languages) {
      const message = gardenActivity(language, "bed", "Sonnenbeet", "updated");
      expect(message).toContain("Sonnenbeet");
    }
  });
});

describe("Verlaufstext für Haushaltsverbindungen", () => {
  it("nennt beide Haushalte in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;
    for (const language of languages) {
      const message = householdConnectionChanged(language, "Gartenhaus", "Stadthaus", "accepted");
      expect(message).toContain("Gartenhaus");
      expect(message).toContain("Stadthaus");
    }
  });
});

describe("Verlaufstext für Lageränderungen", () => {
  it("nennt Objekt und Änderungsart in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;
    for (const language of languages) {
      const message = warehouseActivity(language, "barcode", "INV-42", "created");
      expect(message).toContain("INV-42");
    }
  });
});

describe("Verlaufstext für erweiterte Lageraktionen", () => {
  it("nennt Charge, Inventur und Lieferant in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;
    for (const language of languages) {
      expect(warehouseAdvancedActivity(language, "stock_lot", "Charge A-17", "created")).toContain("Charge A-17");
      expect(warehouseAdvancedActivity(language, "inventory_session", "Sommerinventur", "completed")).toContain("Sommerinventur");
      expect(warehouseAdvancedActivity(language, "supplier", "Gartenhandel", "created")).toContain("Gartenhandel");
    }
  });
});

describe("Verlaufstext für Planvorlagen-Importe", () => {
  it("nennt Vorlage und Importweg in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;
    for (const language of languages) {
      expect(planTemplateImported(language, "Frühjahrsputz", "bag")).toContain("Frühjahrsputz");
      expect(planTemplateImported(language, "Frühjahrsputz", "share")).toContain("Frühjahrsputz");
    }
  });
});

describe("Verlaufstext für Plankistenvorlagen", () => {
  it("nennt Vorlage und Änderungsart in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;
    for (const language of languages) {
      expect(planTemplateActivity(language, "Wocheneinkauf", "updated")).toContain("Wocheneinkauf");
      expect(planTemplateActivity(language, "Wocheneinkauf", "archived")).toContain("Wocheneinkauf");
    }
  });
});

describe("Verlaufstext für Projektplan-Aktionen", () => {
  it("nennt Projekt und Phase in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;
    for (const language of languages) {
      expect(projectPlanActivity(language, "Dachgarten", "started")).toContain("Dachgarten");
      const phaseMessage = projectPlanActivity(language, "Dachgarten", "phase_started", "Fundament");
      expect(phaseMessage).toContain("Dachgarten");
      expect(phaseMessage).toContain("Fundament");
    }
  });
});

describe("Verlaufstext für Plankisten-Aktionen", () => {
  it("nennt Instanz, Aktion und Anzahl in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;
    for (const language of languages) {
      const message = planInstanceActivity(language, "Umzug", "shopping_transferred", 3);
      expect(message).toContain("Umzug");
      expect(message).toContain("3");
    }
  });
});

describe("Verlaufstexte für einzelne Rotations-Termine", () => {
  it("nennt Aufgabe, Termin und Änderungsart in allen Oberflächensprachen", () => {
    const languages = ["de", "en", "es", "fr", "zh", "tr", "ar"] as const;

    for (const language of languages) {
      const message = rotationOccurrenceChanged(
        language,
        "Bad putzen",
        3,
        "2026-08-23",
        "skipped",
      );
      expect(message).toContain("Bad putzen");
      expect(message).toContain("2026-08-23");
      expect(message).toContain("3");
    }
  });

  it("unterscheidet Verschieben und Notizänderungen", () => {
    expect(rotationOccurrenceChanged("de", "Müll", 2, "2026-09-01", "moved_up")).toContain("nach vorne");
    expect(rotationOccurrenceChanged("de", "Müll", 2, "2026-09-01", "note_updated")).toContain("Notiz");
  });
});
