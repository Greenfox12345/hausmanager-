ALTER TABLE `inventory_items` MODIFY COLUMN `details` mediumtext;--> statement-breakpoint
ALTER TABLE `plan_instance_shopping_items` MODIFY COLUMN `notes` mediumtext;--> statement-breakpoint
ALTER TABLE `plan_template_shopping_items` MODIFY COLUMN `notes` mediumtext;--> statement-breakpoint
ALTER TABLE `shopping_items` MODIFY COLUMN `details` mediumtext;--> statement-breakpoint
-- Einkaufsnotizen werden atomar in das kanonische Feld übernommen. Keine Spalte
-- wird gelöscht; erst die vollständige Zusammenführung macht die Altspalte leer.
-- BINARY verhindert, dass unterschiedliche Groß-/Kleinschreibung verloren geht.
-- Der Zeitpunkt bleibt gleich, da dies keine manuelle Artikelbearbeitung ist.
UPDATE `shopping_items`
SET `details` = CASE
  WHEN TRIM(`notes`) = '' THEN COALESCE(`details`, '')
  WHEN `details` IS NULL OR TRIM(`details`) = '' THEN `notes`
  WHEN BINARY TRIM(`details`) = BINARY TRIM(`notes`) THEN `details`
  WHEN BINARY RIGHT(`details`, CHAR_LENGTH(`notes`) + 2) = BINARY CONCAT(CHAR(10), CHAR(10), `notes`) THEN `details`
  ELSE CONCAT(`details`, CHAR(10), CHAR(10), `notes`)
END, `notes` = NULL, `updatedAt` = `updatedAt`
WHERE `notes` IS NOT NULL;
