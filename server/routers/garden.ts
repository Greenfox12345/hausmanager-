import { and, asc, desc, eq, inArray, isNull, isNotNull, or, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { z } from "zod";
import {
  gardenBeds,
  gardenCareTasks,
  gardenCompanionRules,
  gardenPlantings,
  gardenPlants,
  gardenSeasonalCareRules,
  householdMembers,
} from "../../drizzle/schema";
import { createActivityLog, getDb, getHouseholdById } from "../db";
import { protectedProcedure, router } from "../_core/trpc";
import { TRPCError } from "@trpc/server";
import { gardenActivity, type GardenActivityAction, type GardenActivityEntity } from "../activityTexts";
import { calculateHarvestWindow } from "../lib/gardenHarvest";
import { gardenEncyclopediaProfiles } from "../lib/gardenEncyclopediaProfiles";
import { gardenCompanionReferences } from "../lib/gardenCompanionReference";
import { storagePut } from "../storage";
import { requireBetaMember } from "../betaAccess";
import { runWithTransactionConnection, type DatabaseConnection } from "../dbTransactionContext";
import { plantingUpdateValues, photoBuffer } from "../lib/beta-integration.garden.consistency";
import { standardText, standardDescription, preserveStandardDescription, displayStandardPlant, canonicalStandardName, userDescription } from "../lib/beta-integration.garden.standards";
import { households } from "../../drizzle/schema";

const bedTypeSchema = z.enum(["ground", "raised", "hugelkultur", "permaculture"]);
const exposureSchema = z.enum(["full_sun", "partial_sun", "shade"]);
const plantTypeSchema = z.enum(["vegetable", "herb", "flower", "fruit", "green_manure", "other"]);
const plantingStatusSchema = z.enum(["planned", "sown", "planted", "harvested", "removed"]);
const careTypeSchema = z.enum(["sow", "plant", "water", "mulch", "fertilize", "weed", "harvest", "observe"]);
const relationSchema = z.enum(["beneficial", "avoid", "neutral"]);
const plantPhotoMimeSchema = z.enum(["image/jpeg", "image/png", "image/webp"]);
const carePlantings = alias(gardenPlantings, "garden_care_plantings");
const carePlants = alias(gardenPlants, "garden_care_plants");
const companionTargetPlants = alias(gardenPlants, "garden_companion_target_plants");

const householdInput = z.object({ householdId: z.number().int().positive(), memberId: z.number().int().positive() });

async function requireBed(db: any, householdId: number, bedId: number) {
  const [bed] = await db.select().from(gardenBeds).where(and(eq(gardenBeds.id, bedId), eq(gardenBeds.householdId, householdId))).limit(1);
  if (!bed) throw new TRPCError({ code: "NOT_FOUND", message: "Beet wurde nicht gefunden." });
  return bed;
}

async function requirePlant(db: any, householdId: number, plantId: number) {
  const [plant] = await db.select().from(gardenPlants).where(and(eq(gardenPlants.id, plantId), eq(gardenPlants.householdId, householdId))).limit(1);
  if (!plant) throw new TRPCError({ code: "NOT_FOUND", message: "Pflanze wurde nicht gefunden." });
  return plant;
}

type GardenLang = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";

async function getGardenLang(householdId: number): Promise<GardenLang> {
  const language = (await getHouseholdById(householdId))?.language ?? "de";
  return (language === "en" || language === "es" || language === "fr" || language === "zh" || language === "tr" || language === "ar")
    ? language
    : "de";
}

async function logGardenActivity(params: {
  householdId: number;
  memberId: number;
  entity: GardenActivityEntity;
  action: GardenActivityAction;
  objectName: string;
  relatedItemId?: number;
  metadata?: Record<string, unknown>;
}) {
  const language = await getGardenLang(params.householdId);
  await createActivityLog({
    householdId: params.householdId,
    memberId: params.memberId,
    activityType: "other",
    action: `garden_${params.entity}_${params.action}`,
    description: gardenActivity(language, params.entity, params.objectName, params.action),
    relatedItemId: params.relatedItemId,
    metadata: { betaIntegration: { version: 1, feature: "garden" }, gardenEntity: params.entity, gardenAction: params.action, ...params.metadata },
  });
}

const starterPlants = [
  { name: "Tomate", family: "Nachtschattengewächse", type: "vegetable" as const, spacing: 55, planting: [5, 6], harvest: [7, 8, 9, 10] },
  { name: "Basilikum", family: "Lippenblütler", type: "herb" as const, spacing: 25, planting: [5, 6, 7], harvest: [6, 7, 8, 9] },
  { name: "Möhre", family: "Doldenblütler", type: "vegetable" as const, spacing: 5, sowing: [3, 4, 5, 6], harvest: [6, 7, 8, 9, 10] },
  { name: "Zwiebel", family: "Amaryllisgewächse", type: "vegetable" as const, spacing: 10, planting: [3, 4], harvest: [7, 8, 9] },
  { name: "Buschbohne", family: "Hülsenfrüchtler", type: "vegetable" as const, spacing: 12, sowing: [5, 6, 7], harvest: [7, 8, 9] },
  { name: "Erbse", family: "Hülsenfrüchtler", type: "vegetable" as const, spacing: 8, sowing: [3, 4, 5], harvest: [6, 7, 8] },
  { name: "Salat", family: "Korbblütler", type: "vegetable" as const, spacing: 25, planting: [3, 4, 5, 6, 7, 8], harvest: [5, 6, 7, 8, 9, 10] },
  { name: "Tagetes", family: "Korbblütler", type: "flower" as const, spacing: 25, planting: [5, 6], harvest: [6, 7, 8, 9, 10] },
];

const starterRelations = [
  ["Tomate", "Basilikum", "beneficial", "Kräuter können die Vielfalt im Beet erhöhen; Beobachtung am Standort bleibt wichtig."],
  ["Möhre", "Zwiebel", "beneficial", "Klassische Mischkultur-Kombination; ausreichender Abstand und Wasserbedarf beachten."],
  ["Buschbohne", "Erbse", "avoid", "Beide gehören zu den Hülsenfrüchtlern; für eine abwechslungsreiche Fruchtfolge besser getrennt planen."],
  ["Tomate", "Tagetes", "neutral", "Als Blühpflanze unterstützt Tagetes die Strukturvielfalt; Wirkung im eigenen Beet beobachten."],
] as const;

const starterCareRules = [
  { plantName: "Tomate", taskType: "water" as const, months: [5, 6, 7, 8, 9], title: "Tomaten gleichmäßig gießen", notes: "Bei Hitze morgens bodennah gießen und Blätter möglichst trocken halten." },
  { plantName: "Tomate", taskType: "fertilize" as const, months: [6, 7, 8], title: "Tomaten nachdüngen", notes: "Bedarf am Wuchs und an der Bodenversorgung ausrichten." },
  { plantName: "Möhre", taskType: "weed" as const, months: [4, 5, 6, 7], title: "Möhren vorsichtig jäten", notes: "Junge Pflanzen nicht beschädigen und Boden locker halten." },
  { plantName: "Salat", taskType: "water" as const, months: [4, 5, 6, 7, 8], title: "Salat bedarfsgerecht gießen", notes: "Gleichmäßige Bodenfeuchte unterstützt zarte Blätter." },
  { plantName: "Buschbohne", taskType: "mulch" as const, months: [6, 7, 8], title: "Bohnenbeet mulchen", notes: "Organisches Material schützt die Bodenfeuchte und fördert Bodenleben." },
] as const;

async function syncReferenceCompanionRules(db: any, householdId: number, memberId: number) {
  const language = await getGardenLang(householdId);
  const plants = await db.select({ id: gardenPlants.id, name: gardenPlants.name, description: gardenPlants.description }).from(gardenPlants).where(eq(gardenPlants.householdId, householdId)).orderBy(asc(gardenPlants.id));
  const ids = new Map<string, number>();
  for (const plant of plants as Array<{ id: number; name: string; description?: string | null }>) ids.set(canonicalStandardName(plant), plant.id);
  let created = 0;
  for (const rule of gardenCompanionReferences) {
    const sourcePlantId = ids.get(rule.sourceName);
    const targetPlantId = ids.get(rule.targetName);
    if (!sourcePlantId || !targetPlantId) continue;
    const [existingRule] = await db.select({ id: gardenCompanionRules.id }).from(gardenCompanionRules).where(and(eq(gardenCompanionRules.householdId, householdId), eq(gardenCompanionRules.sourcePlantId, sourcePlantId), eq(gardenCompanionRules.targetPlantId, targetPlantId))).limit(1);
    if (existingRule) continue;
    await db.insert(gardenCompanionRules).values({ householdId, sourcePlantId, targetPlantId, relation: rule.relation, note: standardText(rule.note, language), createdBy: memberId });
    created += 1;
  }
  return created;
}

const gardenProcedure = protectedProcedure.input(householdInput).use(async ({ ctx, input, next, type }) => {
  const member = await requireBetaMember(ctx, input);
  if (type !== "mutation") return next({ ctx: { ...ctx, gardenMember: member } });
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  // All Garden writes share this transaction, including audit helpers through getDb().
  const result = await db.transaction(async tx => runWithTransactionConnection(tx as unknown as DatabaseConnection, async () => {
    const currentMember = await requireBetaMember(ctx, input, { forUpdate: true });
    // Serialize seed/hierarchy and directed-rule writes across household members.
    await tx.select({ id: households.id }).from(households).where(eq(households.id, input.householdId)).limit(1).for("update");
    const result = await next({ ctx: { ...ctx, gardenMember: currentMember } });
    // tRPC middleware returns errors as values; explicitly throw to rollback.
    if (!result.ok) throw result.error;
    return result;
  }, []));
  return result;
});

export const gardenRouter = router({
  overview: gardenProcedure.input(householdInput.extend({ includeArchived: z.boolean().optional() })).query(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const bedRows = await db
      .select({ id: gardenBeds.id, householdId: gardenBeds.householdId, name: gardenBeds.name, bedType: gardenBeds.bedType, lengthCm: gardenBeds.lengthCm, widthCm: gardenBeds.widthCm, heightCm: gardenBeds.heightCm, sunExposure: gardenBeds.sunExposure, locationDescription: gardenBeds.locationDescription, soilDescription: gardenBeds.soilDescription, permacultureNotes: gardenBeds.permacultureNotes, isArchived: gardenBeds.isArchived })
      .from(gardenBeds)
      .where(and(eq(gardenBeds.householdId, input.householdId), ...(input.includeArchived ? [] : [eq(gardenBeds.isArchived, false)])))
      .orderBy(asc(gardenBeds.name));
    const counts = await db
      .select({ bedId: gardenPlantings.gardenBedId, count: sql<number>`count(*)` })
      .from(gardenPlantings)
      .where(and(eq(gardenPlantings.householdId, input.householdId), inArray(gardenPlantings.status, ["planned", "sown", "planted"])))
      .groupBy(gardenPlantings.gardenBedId);
    const countByBedId = new Map(counts.map((entry) => [entry.bedId, Number(entry.count)]));
    const beds = bedRows.map((bed) => ({ ...bed, plantingCount: countByBedId.get(bed.id) ?? 0 }));
    const due = await db
      .select({ id: gardenCareTasks.id, gardenBedId: gardenCareTasks.gardenBedId, gardenPlantingId: gardenCareTasks.gardenPlantingId, taskType: gardenCareTasks.taskType, title: gardenCareTasks.title, dueDate: gardenCareTasks.dueDate, isCompleted: gardenCareTasks.isCompleted, notes: gardenCareTasks.notes, bedName: gardenBeds.name })
      .from(gardenCareTasks)
      .leftJoin(gardenBeds, and(eq(gardenCareTasks.gardenBedId, gardenBeds.id), eq(gardenBeds.householdId, input.householdId)))
      .leftJoin(carePlantings, and(eq(gardenCareTasks.gardenPlantingId, carePlantings.id), eq(carePlantings.householdId, input.householdId)))
      .leftJoin(carePlants, and(eq(carePlantings.gardenPlantId, carePlants.id), eq(carePlants.householdId, input.householdId)))
      .where(and(eq(gardenCareTasks.householdId, input.householdId), eq(gardenCareTasks.isCompleted, false),
        or(isNull(gardenCareTasks.gardenBedId), isNotNull(gardenBeds.id)),
        or(isNull(gardenCareTasks.gardenPlantingId), and(isNotNull(carePlantings.id), isNotNull(carePlants.id), or(isNull(gardenCareTasks.gardenBedId), eq(carePlantings.gardenBedId, gardenCareTasks.gardenBedId)))), lte(gardenCareTasks.dueDate, new Date(Date.now() + 14 * 86400000))))
      .orderBy(asc(gardenCareTasks.dueDate));
    return { beds, careTasks: due };
  }),

  listBeds: gardenProcedure.input(householdInput.extend({ includeArchived: z.boolean().optional() })).query(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    return db.select().from(gardenBeds).where(and(eq(gardenBeds.householdId, input.householdId), ...(input.includeArchived ? [] : [eq(gardenBeds.isArchived, false)]))).orderBy(asc(gardenBeds.name));
  }),

  createBed: gardenProcedure.input(householdInput.extend({ name: z.string().trim().min(1).max(160), bedType: bedTypeSchema, lengthCm: z.number().int().positive().max(5000).optional(), widthCm: z.number().int().positive().max(5000).optional(), heightCm: z.number().int().positive().max(300).optional(), sunExposure: exposureSchema.default("partial_sun"), soilDescription: z.string().trim().max(2000).optional(), locationDescription: z.string().trim().max(255).optional(), permacultureNotes: z.string().trim().max(2000).optional() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const [result] = await db.insert(gardenBeds).values({ ...input, soilDescription: input.soilDescription || null, locationDescription: input.locationDescription || null, permacultureNotes: input.permacultureNotes || null, createdBy: ctx.gardenMember.id });
    const id = Number(result.insertId);
    await logGardenActivity({
      householdId: input.householdId,
      memberId: ctx.gardenMember.id,
      entity: "bed",
      action: "created",
      objectName: input.name,
      relatedItemId: id,
      metadata: { bedId: id, bedType: input.bedType, dimensionsCm: { length: input.lengthCm ?? null, width: input.widthCm ?? null, height: input.heightCm ?? null } },
    });
    return { id };
  }),

  updateBed: gardenProcedure.input(householdInput.extend({ bedId: z.number().int().positive(), name: z.string().trim().min(1).max(160).optional(), bedType: bedTypeSchema.optional(), lengthCm: z.number().int().positive().max(5000).nullable().optional(), widthCm: z.number().int().positive().max(5000).nullable().optional(), heightCm: z.number().int().positive().max(300).nullable().optional(), sunExposure: exposureSchema.optional(), soilDescription: z.string().trim().max(2000).nullable().optional(), locationDescription: z.string().trim().max(255).nullable().optional(), permacultureNotes: z.string().trim().max(2000).nullable().optional(), isArchived: z.boolean().optional() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const bed = await requireBed(db, input.householdId, input.bedId);
    const { householdId: _householdId, memberId: _memberId, bedId, ...values } = input;
    await db.update(gardenBeds).set(values).where(and(eq(gardenBeds.id, bedId), eq(gardenBeds.householdId, input.householdId)));
    await logGardenActivity({
      householdId: input.householdId,
      memberId: ctx.gardenMember.id,
      entity: "bed",
      action: "updated",
      objectName: values.name ?? bed.name,
      relatedItemId: bedId,
      metadata: { bedId, changedFields: Object.keys(values), previousValues: bed, newValues: values },
    });
    return { success: true };
  }),

  seedStarterPlants: gardenProcedure.input(householdInput).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const language = await getGardenLang(input.householdId);
    const existing = await db.select({ id: gardenPlants.id, name: gardenPlants.name, description: gardenPlants.description }).from(gardenPlants).where(eq(gardenPlants.householdId, input.householdId));
    const ids = new Map(existing.map((plant) => [canonicalStandardName(plant), plant.id]));
    for (const plant of starterPlants) {
      if (ids.has(plant.name)) continue;
      const [result] = await db.insert(gardenPlants).values({ householdId: input.householdId, name: plant.name, description: standardDescription(plant.name, language), botanicalFamily: standardText(plant.family, language), plantType: plant.type, minimumWidthCm: plant.spacing, minimumLengthCm: plant.spacing, minimumAreaCm2: plant.spacing * plant.spacing, sowingMonths: plant.sowing ?? [], plantingMonths: plant.planting ?? [], harvestMonths: plant.harvest ?? [], createdBy: ctx.gardenMember.id });
      ids.set(plant.name, Number(result.insertId));
    }
    for (const plant of gardenEncyclopediaProfiles) {
      if (ids.has(plant.name)) continue;
      const parentPlantId = plant.parentName ? ids.get(plant.parentName) ?? null : null;
      const [result] = await db.insert(gardenPlants).values({ householdId: input.householdId, parentPlantId, name: plant.name, description: standardDescription(plant.name, language), botanicalFamily: standardText(plant.family, language), plantType: plant.type, preferredSun: plant.sun, waterNeeds: plant.water, minimumWidthCm: plant.width, minimumLengthCm: plant.length, minimumAreaCm2: plant.width * plant.length, maturityStartDays: plant.maturityStartDays, maturityEndDays: plant.maturityEndDays, sowingMonths: plant.sowing ?? [], plantingMonths: plant.planting ?? [], harvestMonths: plant.harvest ?? [], careNotes: standardText(plant.notes, language), createdBy: ctx.gardenMember.id });
      ids.set(plant.name, Number(result.insertId));
    }
    const allStarterRelations = [...starterRelations, ...gardenCompanionReferences.map((rule) => [rule.sourceName, rule.targetName, rule.relation, rule.note] as const)];
    for (const [sourceName, targetName, relation, note] of allStarterRelations) {
      const sourcePlantId = ids.get(sourceName);
      const targetPlantId = ids.get(targetName);
      if (!sourcePlantId || !targetPlantId) continue;
      const [existingRule] = await db.select({ id: gardenCompanionRules.id }).from(gardenCompanionRules).where(and(eq(gardenCompanionRules.householdId, input.householdId), eq(gardenCompanionRules.sourcePlantId, sourcePlantId), eq(gardenCompanionRules.targetPlantId, targetPlantId))).limit(1);
      if (!existingRule) await db.insert(gardenCompanionRules).values({ householdId: input.householdId, sourcePlantId, targetPlantId, relation, note: standardText(note, language), createdBy: ctx.gardenMember.id });
    }
    await syncReferenceCompanionRules(db, input.householdId, ctx.gardenMember.id);
    for (const rule of starterCareRules) {
      const gardenPlantId = ids.get(rule.plantName);
      if (!gardenPlantId) continue;
      const [existingRule] = await db.select({ id: gardenSeasonalCareRules.id }).from(gardenSeasonalCareRules).where(and(eq(gardenSeasonalCareRules.householdId, input.householdId), eq(gardenSeasonalCareRules.gardenPlantId, gardenPlantId), eq(gardenSeasonalCareRules.taskType, rule.taskType), inArray(gardenSeasonalCareRules.title, (["de", "en", "es", "fr", "tr", "zh", "ar"] as const).map(lang => standardText(rule.title, lang))))).limit(1);
      if (!existingRule) await db.insert(gardenSeasonalCareRules).values({ householdId: input.householdId, gardenPlantId, taskType: rule.taskType, months: [...rule.months], title: standardText(rule.title, language), notes: standardText(rule.notes, language), createdBy: ctx.gardenMember.id });
    }
    const created = ids.size - existing.length;
    if (created > 0) {
      await logGardenActivity({
        householdId: input.householdId,
        memberId: ctx.gardenMember.id,
        entity: "encyclopedia",
        action: "updated",
        objectName: standardText("Standardprofile", language),
        metadata: { changeType: "starter_profiles_seeded", createdProfiles: created },
      });
    }
    return { created };
  }),

  syncReferenceCompanionRules: gardenProcedure.input(householdInput).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const created = await syncReferenceCompanionRules(db, input.householdId, ctx.gardenMember.id);
    if (created > 0) {
      await logGardenActivity({
        householdId: input.householdId,
        memberId: ctx.gardenMember.id,
        entity: "encyclopedia",
        action: "updated",
        objectName: "Mischkulturregeln",
        metadata: { changeType: "reference_companion_rules_synced", createdRules: created },
      });
    }
    return { created };
  }),

  listPlants: gardenProcedure.input(householdInput).query(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const language = await getGardenLang(input.householdId);
    const rows = await db.select().from(gardenPlants).where(eq(gardenPlants.householdId, input.householdId)).orderBy(asc(gardenPlants.name));
    return rows.map(plant => displayStandardPlant(plant, language));
  }),

  seasonalPlan: gardenProcedure.input(householdInput.extend({ month: z.number().int().min(1).max(12).optional() })).query(async ({ input, ctx }) => {
    const db = await getDb();
    const month = input.month ?? new Date().getMonth() + 1;
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const plants = await db.select({ id: gardenPlants.id, name: gardenPlants.name, sowingMonths: gardenPlants.sowingMonths, plantingMonths: gardenPlants.plantingMonths, harvestMonths: gardenPlants.harvestMonths, careNotes: gardenPlants.careNotes, description: gardenPlants.description }).from(gardenPlants).where(eq(gardenPlants.householdId, input.householdId)).orderBy(asc(gardenPlants.name));
    const language = await getGardenLang(input.householdId);
    const actions = plants.map(plant => displayStandardPlant(plant, language)).flatMap((plant) => {
      const entries: Array<{ plantId: number; plantName: string; type: "sow" | "plant" | "harvest" | "water" | "mulch" | "fertilize" | "weed" | "observe"; note: string | null; title?: string }> = [];
      if ((Array.isArray(plant.sowingMonths) ? plant.sowingMonths : []).includes(month)) entries.push({ plantId: plant.id, plantName: plant.name, type: "sow", note: plant.careNotes });
      if ((Array.isArray(plant.plantingMonths) ? plant.plantingMonths : []).includes(month)) entries.push({ plantId: plant.id, plantName: plant.name, type: "plant", note: plant.careNotes });
      if ((Array.isArray(plant.harvestMonths) ? plant.harvestMonths : []).includes(month)) entries.push({ plantId: plant.id, plantName: plant.name, type: "harvest", note: plant.careNotes });
      return entries;
    });
    const careRules = await db.select({ plantId: gardenSeasonalCareRules.gardenPlantId, type: gardenSeasonalCareRules.taskType, months: gardenSeasonalCareRules.months, title: gardenSeasonalCareRules.title, note: gardenSeasonalCareRules.notes, plantName: gardenPlants.name, description: gardenPlants.description }).from(gardenSeasonalCareRules).leftJoin(gardenPlants, and(eq(gardenSeasonalCareRules.gardenPlantId, gardenPlants.id), eq(gardenPlants.householdId, input.householdId))).where(and(eq(gardenSeasonalCareRules.householdId, input.householdId), or(isNull(gardenSeasonalCareRules.gardenPlantId), isNotNull(gardenPlants.id))));
    for (const rule of careRules) if ((Array.isArray(rule.months) ? rule.months : []).includes(month)) actions.push({ plantId: rule.plantId ?? 0, plantName: rule.plantName ? displayStandardPlant({ name: rule.plantName, description: rule.description }, language).name : rule.title, type: rule.type, title: rule.title, note: rule.note });
    return { month, actions };
  }),

  createPlant: gardenProcedure.input(householdInput.extend({ name: z.string().trim().min(1).max(160), parentPlantId: z.number().int().positive().optional(), botanicalFamily: z.string().trim().max(120).optional(), plantType: plantTypeSchema.optional(), description: z.string().trim().max(4000).optional(), preferredSun: z.enum(["full_sun", "partial_sun", "shade", "flexible"]).optional(), soilRequirements: z.string().trim().max(2000).optional(), waterNeeds: z.enum(["low", "medium", "high"]).optional(), minimumAreaCm2: z.number().int().positive().max(25000000).optional(), minimumWidthCm: z.number().int().positive().max(5000).optional(), minimumLengthCm: z.number().int().positive().max(5000).optional(), maturityStartDays: z.number().int().min(0).max(3650).optional(), maturityEndDays: z.number().int().min(0).max(3650).optional(), sowingMonths: z.array(z.number().int().min(1).max(12)).max(12).optional(), plantingMonths: z.array(z.number().int().min(1).max(12)).max(12).optional(), harvestMonths: z.array(z.number().int().min(1).max(12)).max(12).optional(), careNotes: z.string().trim().max(2000).optional() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const parent = input.parentPlantId ? await requirePlant(db, input.householdId, input.parentPlantId) : null;
    const { memberId: _memberId, householdId, ...values } = input;
    const memberId = ctx.gardenMember.id;
    const minimumWidthCm = input.minimumWidthCm ?? parent?.minimumWidthCm ?? null;
    const minimumLengthCm = input.minimumLengthCm ?? parent?.minimumLengthCm ?? null;
    const [result] = await db.insert(gardenPlants).values({ householdId, ...values, parentPlantId: input.parentPlantId || null, botanicalFamily: input.botanicalFamily ?? parent?.botanicalFamily ?? null, plantType: input.plantType ?? parent?.plantType ?? "vegetable", description: userDescription(input.description) ?? (parent ? displayStandardPlant(parent, await getGardenLang(householdId)).description : null) ?? null, preferredSun: input.preferredSun ?? parent?.preferredSun ?? null, soilRequirements: input.soilRequirements ?? parent?.soilRequirements ?? null, waterNeeds: input.waterNeeds ?? parent?.waterNeeds ?? null, minimumWidthCm, minimumLengthCm, minimumAreaCm2: minimumWidthCm && minimumLengthCm ? minimumWidthCm * minimumLengthCm : input.minimumAreaCm2 ?? parent?.minimumAreaCm2 ?? null, maturityStartDays: input.maturityStartDays ?? parent?.maturityStartDays ?? null, maturityEndDays: input.maturityEndDays ?? parent?.maturityEndDays ?? null, sowingMonths: input.sowingMonths ?? parent?.sowingMonths ?? [], plantingMonths: input.plantingMonths ?? parent?.plantingMonths ?? [], harvestMonths: input.harvestMonths ?? parent?.harvestMonths ?? [], careNotes: input.careNotes ?? parent?.careNotes ?? null, createdBy: memberId });
    const id = Number(result.insertId);
    await logGardenActivity({ householdId, memberId, entity: "plant", action: "created", objectName: input.name, relatedItemId: id, metadata: { plantId: id, parentPlantId: input.parentPlantId ?? null, plantType: input.plantType ?? parent?.plantType ?? "vegetable" } });
    return { id };
  }),

  updatePlant: gardenProcedure.input(householdInput.extend({ plantId: z.number().int().positive(), parentPlantId: z.number().int().positive().nullable().optional(), name: z.string().trim().min(1).max(160).optional(), botanicalFamily: z.string().trim().max(120).nullable().optional(), plantType: plantTypeSchema.optional(), description: z.string().trim().max(4000).nullable().optional(), preferredSun: z.enum(["full_sun", "partial_sun", "shade", "flexible"]).nullable().optional(), soilRequirements: z.string().trim().max(2000).nullable().optional(), waterNeeds: z.enum(["low", "medium", "high"]).nullable().optional(), minimumAreaCm2: z.number().int().positive().max(25000000).nullable().optional(), minimumWidthCm: z.number().int().positive().max(5000).nullable().optional(), minimumLengthCm: z.number().int().positive().max(5000).nullable().optional(), maturityStartDays: z.number().int().min(0).max(3650).nullable().optional(), maturityEndDays: z.number().int().min(0).max(3650).nullable().optional(), sowingMonths: z.array(z.number().int().min(1).max(12)).max(12).optional(), plantingMonths: z.array(z.number().int().min(1).max(12)).max(12).optional(), harvestMonths: z.array(z.number().int().min(1).max(12)).max(12).optional(), careNotes: z.string().trim().max(2000).nullable().optional() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const plant = await requirePlant(db, input.householdId, input.plantId);
    if (input.parentPlantId === input.plantId) throw new TRPCError({ code: "BAD_REQUEST", message: "Eine Pflanze kann nicht ihre eigene Oberkategorie sein." });
    if (input.parentPlantId) {
      const visited = new Set<number>([input.plantId]);
      let parentId: number | null = input.parentPlantId;
      while (parentId) {
        if (visited.has(parentId)) throw new TRPCError({ code: "BAD_REQUEST", message: "Plant hierarchy cycle" });
        visited.add(parentId);
        const parent = await requirePlant(db, input.householdId, parentId);
        parentId = parent.parentPlantId ?? null;
      }
    }
    const { householdId: _householdId, memberId: _memberId, plantId, ...values } = input;
    if ("minimumWidthCm" in values || "minimumLengthCm" in values) {
      const width = values.minimumWidthCm === undefined ? plant.minimumWidthCm : values.minimumWidthCm;
      const length = values.minimumLengthCm === undefined ? plant.minimumLengthCm : values.minimumLengthCm;
      if (width && length) values.minimumAreaCm2 = width * length;
    }
    const language = await getGardenLang(input.householdId);
    const canonicalName = canonicalStandardName(plant);
    if (plant.name === canonicalName && values.name === standardText(canonicalName, language)) values.name = canonicalName;
    if (values.description !== undefined) values.description = preserveStandardDescription(plant.description, userDescription(values.description) ?? null);
    await db.update(gardenPlants).set(values).where(and(eq(gardenPlants.id, plantId), eq(gardenPlants.householdId, input.householdId)));
    await logGardenActivity({
      householdId: input.householdId,
      memberId: ctx.gardenMember.id,
      entity: "plant",
      action: "updated",
      objectName: values.name ?? plant.name,
      relatedItemId: plantId,
      metadata: { plantId, changedFields: Object.keys(values), previousValues: plant, newValues: values },
    });
    return { success: true };
  }),

  getPlantProfile: gardenProcedure.input(householdInput.extend({ plantId: z.number().int().positive() })).query(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const plant = await requirePlant(db, input.householdId, input.plantId);
    const childPlants = await db.select().from(gardenPlants).where(and(eq(gardenPlants.householdId, input.householdId), eq(gardenPlants.parentPlantId, input.plantId))).orderBy(asc(gardenPlants.name));
    const outgoing = await db.select({ id: gardenCompanionRules.id, relation: gardenCompanionRules.relation, note: gardenCompanionRules.note, relatedPlantId: gardenCompanionRules.targetPlantId, relatedPlantName: gardenPlants.name }).from(gardenCompanionRules).innerJoin(gardenPlants, and(eq(gardenCompanionRules.targetPlantId, gardenPlants.id), eq(gardenPlants.householdId, input.householdId))).where(and(eq(gardenCompanionRules.householdId, input.householdId), eq(gardenCompanionRules.sourcePlantId, input.plantId)));
    const incoming = await db.select({ id: gardenCompanionRules.id, relation: gardenCompanionRules.relation, note: gardenCompanionRules.note, relatedPlantId: gardenCompanionRules.sourcePlantId, relatedPlantName: gardenPlants.name }).from(gardenCompanionRules).innerJoin(gardenPlants, and(eq(gardenCompanionRules.sourcePlantId, gardenPlants.id), eq(gardenPlants.householdId, input.householdId))).where(and(eq(gardenCompanionRules.householdId, input.householdId), eq(gardenCompanionRules.targetPlantId, input.plantId)));
    const language = await getGardenLang(input.householdId);
    return { plant: displayStandardPlant(plant, language), childPlants: childPlants.map(child => displayStandardPlant(child, language)), companionRules: [...outgoing.map((rule) => ({ ...rule, direction: "outgoing" as const })), ...incoming.map((rule) => ({ ...rule, direction: "incoming" as const }))] };
  }),

  uploadPlantPhoto: gardenProcedure.input(householdInput.extend({ plantId: z.number().int().positive(), imageData: z.string().min(20).max(8_000_000), mimeType: plantPhotoMimeSchema })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const plant = await requirePlant(db, input.householdId, input.plantId);
    const buffer = photoBuffer(input.imageData, input.mimeType);
    if (buffer.length > 5 * 1024 * 1024) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Das Pflanzenfoto darf höchstens 5 MB groß sein." });
    const extension = input.mimeType === "image/jpeg" ? "jpg" : input.mimeType.split("/")[1];
    await requireBetaMember(ctx, input, { forUpdate: true });
    const { url } = await storagePut(`garden-plants/${input.householdId}/${input.plantId}-${Date.now()}.${extension}`, buffer, input.mimeType);
    await db.update(gardenPlants).set({ photoUrl: url }).where(and(eq(gardenPlants.id, input.plantId), eq(gardenPlants.householdId, input.householdId)));
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "plant", action: "updated", objectName: plant.name, relatedItemId: input.plantId, metadata: { plantId: input.plantId, changeType: "photo_uploaded", previousPhotoUrl: plant.photoUrl, photoUrl: url } });
    return { url };
  }),

  removePlantPhoto: gardenProcedure.input(householdInput.extend({ plantId: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const plant = await requirePlant(db, input.householdId, input.plantId);
    await db.update(gardenPlants).set({ photoUrl: null }).where(and(eq(gardenPlants.id, input.plantId), eq(gardenPlants.householdId, input.householdId)));
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "plant", action: "updated", objectName: plant.name, relatedItemId: input.plantId, metadata: { plantId: input.plantId, changeType: "photo_removed", previousPhotoUrl: plant.photoUrl } });
    return { success: true };
  }),

  bedPlan: gardenProcedure.input(householdInput.extend({ bedId: z.number().int().positive() })).query(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    const bed = await requireBed(db, input.householdId, input.bedId);
    const plantings = await db.select({ id: gardenPlantings.id, gardenPlantId: gardenPlantings.gardenPlantId, displayName: gardenPlantings.displayName, quantity: gardenPlantings.quantity, positionX: gardenPlantings.positionX, positionY: gardenPlantings.positionY, footprintKind: gardenPlantings.footprintKind, footprintWidthCm: gardenPlantings.footprintWidthCm, footprintHeightCm: gardenPlantings.footprintHeightCm, footprintAreaCm2: gardenPlantings.footprintAreaCm2, rowSpacingCm: gardenPlantings.rowSpacingCm, lengthSpacingCm: gardenPlantings.lengthSpacingCm, rotationDegrees: gardenPlantings.rotationDegrees, plantedAt: gardenPlantings.plantedAt, plannedFor: gardenPlantings.plannedFor, harvestStartDays: gardenPlantings.harvestStartDays, harvestEndDays: gardenPlantings.harvestEndDays, firstHarvestAt: gardenPlantings.firstHarvestAt, expectedHarvestAt: gardenPlantings.expectedHarvestAt, status: gardenPlantings.status, notes: gardenPlantings.notes, plantName: gardenPlants.name, plantType: gardenPlants.plantType, family: gardenPlants.botanicalFamily, plantDescription: gardenPlants.description }).from(gardenPlantings).innerJoin(gardenPlants, and(eq(gardenPlantings.gardenPlantId, gardenPlants.id), eq(gardenPlants.householdId, input.householdId))).where(and(eq(gardenPlantings.gardenBedId, bed.id), eq(gardenPlantings.householdId, input.householdId))).orderBy(desc(gardenPlantings.createdAt));
    const language = await getGardenLang(input.householdId);
    const displayedPlantings = plantings.map(({ plantDescription, ...planting }) => ({ ...planting, plantName: planting.displayName?.trim() || displayStandardPlant({ name: planting.plantName, description: plantDescription }, language).name }));
    const plantIds: number[] = displayedPlantings.map((planting) => planting.gardenPlantId);
    const rules = plantIds.length > 1 ? await db.select({ id: gardenCompanionRules.id, sourcePlantId: gardenCompanionRules.sourcePlantId, targetPlantId: gardenCompanionRules.targetPlantId, relation: gardenCompanionRules.relation, note: gardenCompanionRules.note, sourceName: gardenPlants.name, targetName: companionTargetPlants.name }).from(gardenCompanionRules).innerJoin(gardenPlants, and(eq(gardenCompanionRules.sourcePlantId, gardenPlants.id), eq(gardenPlants.householdId, input.householdId))).innerJoin(companionTargetPlants, and(eq(gardenCompanionRules.targetPlantId, companionTargetPlants.id), eq(companionTargetPlants.householdId, input.householdId))).where(and(eq(gardenCompanionRules.householdId, input.householdId), inArray(gardenCompanionRules.sourcePlantId, plantIds), inArray(gardenCompanionRules.targetPlantId, plantIds))) : [];
    return { bed, plantings: displayedPlantings, hints: rules };
  }),

  addPlanting: gardenProcedure.input(householdInput.extend({ bedId: z.number().int().positive(), plantId: z.number().int().positive(), quantity: z.number().int().positive().max(10000).default(1), positionX: z.number().int().min(-10000).max(10000).optional(), positionY: z.number().int().min(-10000).max(10000).optional(), footprintKind: z.enum(["plant", "area", "field"]).default("plant"), footprintWidthCm: z.number().int().positive().max(5000).optional(), footprintHeightCm: z.number().int().positive().max(5000).optional(), footprintAreaCm2: z.number().int().positive().max(25000000).optional(), rowSpacingCm: z.number().int().positive().max(5000).optional(), lengthSpacingCm: z.number().int().positive().max(5000).optional(), plannedFor: z.coerce.date().optional(), plantedAt: z.coerce.date().optional(), harvestStartDays: z.number().int().min(0).max(3650).optional(), harvestEndDays: z.number().int().min(0).max(3650).optional(), expectedHarvestAt: z.coerce.date().optional(), status: plantingStatusSchema.default("planned"), notes: z.string().trim().max(2000).optional() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    await requireBed(db, input.householdId, input.bedId);
    const plant = await requirePlant(db, input.householdId, input.plantId);
    const childProfiles = await db.select({ minimumAreaCm2: gardenPlants.minimumAreaCm2, minimumWidthCm: gardenPlants.minimumWidthCm, minimumLengthCm: gardenPlants.minimumLengthCm, maturityStartDays: gardenPlants.maturityStartDays, maturityEndDays: gardenPlants.maturityEndDays }).from(gardenPlants).where(and(eq(gardenPlants.householdId, input.householdId), eq(gardenPlants.parentPlantId, input.plantId))).orderBy(asc(gardenPlants.id));
    const middle = (values: Array<number | null>) => {
      const sorted = values.filter((value): value is number => value !== null).sort((a, b) => a - b);
      if (!sorted.length) return undefined;
      const half = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[half] : Math.round((sorted[half - 1] + sorted[half]) / 2);
    };
    const defaultMinimumArea = plant.minimumAreaCm2 ?? middle(childProfiles.map((child) => child.minimumAreaCm2));
    const defaultWidth = plant.minimumWidthCm ?? middle(childProfiles.map((child) => child.minimumWidthCm));
    const defaultHeight = plant.minimumLengthCm ?? middle(childProfiles.map((child) => child.minimumLengthCm));
    const footprintWidthCm = input.footprintWidthCm ?? (input.footprintAreaCm2 ? undefined : defaultWidth);
    const footprintHeightCm = input.footprintHeightCm ?? (input.footprintAreaCm2 ? undefined : defaultHeight);
    const effectiveArea = input.footprintAreaCm2 ?? defaultMinimumArea;
    const fallbackSide = effectiveArea ? Math.max(1, Math.round(Math.sqrt(effectiveArea))) : undefined;
    const resolvedFootprintWidthCm = footprintWidthCm ?? (footprintHeightCm && effectiveArea ? Math.max(1, Math.round(effectiveArea / footprintHeightCm)) : fallbackSide);
    const resolvedFootprintHeightCm = footprintHeightCm ?? (resolvedFootprintWidthCm && effectiveArea ? Math.max(1, Math.round(effectiveArea / resolvedFootprintWidthCm)) : fallbackSide);
    const harvestStartDays = input.harvestStartDays ?? plant.maturityStartDays ?? middle(childProfiles.map((child) => child.maturityStartDays));
    const harvestEndDays = input.harvestEndDays ?? plant.maturityEndDays ?? middle(childProfiles.map((child) => child.maturityEndDays));
    const footprintAreaCm2 = resolvedFootprintWidthCm && resolvedFootprintHeightCm ? resolvedFootprintWidthCm * resolvedFootprintHeightCm : effectiveArea;
    const plantedAt = input.plantedAt ?? (input.status === "planted" ? new Date() : undefined);
    const harvestWindow = calculateHarvestWindow({ ...input, plantedAt, harvestStartDays, harvestEndDays });
    const [result] = await db.insert(gardenPlantings).values({ householdId: input.householdId, gardenBedId: input.bedId, gardenPlantId: input.plantId, quantity: input.quantity, positionX: input.positionX, positionY: input.positionY, footprintKind: input.footprintKind, footprintWidthCm: resolvedFootprintWidthCm, footprintHeightCm: resolvedFootprintHeightCm, footprintAreaCm2, rowSpacingCm: input.rowSpacingCm, lengthSpacingCm: input.lengthSpacingCm, plannedFor: input.plannedFor, plantedAt, harvestStartDays, harvestEndDays, firstHarvestAt: harvestWindow.firstHarvestAt, expectedHarvestAt: harvestWindow.lastHarvestAt ?? input.expectedHarvestAt, status: input.status, notes: input.notes || null, createdBy: ctx.gardenMember.id });
    const id = Number(result.insertId);
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "planting", action: "created", objectName: plant.name, relatedItemId: id, metadata: { plantingId: id, bedId: input.bedId, plantId: input.plantId, status: input.status, footprintCm: { width: resolvedFootprintWidthCm ?? null, height: resolvedFootprintHeightCm ?? null }, plannedFor: input.plannedFor ?? null, plantedAt: input.plantedAt ?? null, firstHarvestAt: harvestWindow.firstHarvestAt ?? null, expectedHarvestAt: harvestWindow.lastHarvestAt ?? input.expectedHarvestAt ?? null } });
    return { id };
  }),

  updatePlanting: gardenProcedure.input(householdInput.extend({ plantingId: z.number().int().positive(), quantity: z.number().int().positive().max(10000).optional(), positionX: z.number().int().min(-10000).max(10000).nullable().optional(), positionY: z.number().int().min(-10000).max(10000).nullable().optional(), footprintKind: z.enum(["plant", "area", "field"]).optional(), footprintWidthCm: z.number().int().positive().max(5000).nullable().optional(), footprintHeightCm: z.number().int().positive().max(5000).nullable().optional(), footprintAreaCm2: z.number().int().positive().max(25000000).nullable().optional(), rowSpacingCm: z.number().int().positive().max(5000).nullable().optional(), lengthSpacingCm: z.number().int().positive().max(5000).nullable().optional(), rotationDegrees: z.number().int().min(0).max(315).multipleOf(45).optional(), plannedFor: z.coerce.date().nullable().optional(), plantedAt: z.coerce.date().nullable().optional(), harvestStartDays: z.number().int().min(0).max(3650).nullable().optional(), harvestEndDays: z.number().int().min(0).max(3650).nullable().optional(), status: plantingStatusSchema.optional(), notes: z.string().trim().max(2000).nullable().optional() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const [planting] = await db.select().from(gardenPlantings).where(and(eq(gardenPlantings.id, input.plantingId), eq(gardenPlantings.householdId, input.householdId))).limit(1);
    if (!planting) throw new TRPCError({ code: "NOT_FOUND", message: "Bepflanzung wurde nicht gefunden." });
    await requireBed(db, input.householdId, planting.gardenBedId);
    await requirePlant(db, input.householdId, planting.gardenPlantId);
    const { householdId: _householdId, memberId: _memberId, plantingId, ...values } = input;
    const update = plantingUpdateValues(planting, values);
    await db.update(gardenPlantings).set(update).where(and(eq(gardenPlantings.id, plantingId), eq(gardenPlantings.householdId, input.householdId)));
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "planting", action: "updated", objectName: planting.displayName?.trim() || `#${planting.gardenPlantId}`, relatedItemId: plantingId, metadata: { plantingId, changedFields: Object.keys(update), previousValues: planting, newValues: update } });
    return { success: true };
  }),

  updatePlantingIdentity: gardenProcedure.input(householdInput.extend({ plantingId: z.number().int().positive(), plantId: z.number().int().positive(), displayName: z.string().trim().max(255).nullable(), care: z.object({ footprintKind: z.enum(["plant", "area", "field"]).optional(), rowSpacingCm: z.number().int().positive().max(5000).nullable().optional(), lengthSpacingCm: z.number().int().positive().max(5000).nullable().optional(), plantedAt: z.coerce.date().nullable().optional(), harvestStartDays: z.number().int().min(0).max(3650).nullable().optional(), harvestEndDays: z.number().int().min(0).max(3650).nullable().optional(), notes: z.string().trim().max(2000).nullable().optional() }).optional() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const [planting] = await db.select().from(gardenPlantings).where(and(eq(gardenPlantings.id, input.plantingId), eq(gardenPlantings.householdId, input.householdId))).limit(1);
    if (!planting) throw new TRPCError({ code: "NOT_FOUND", message: "Bepflanzung wurde nicht gefunden." });
    await requireBed(db, input.householdId, planting.gardenBedId);
    await requirePlant(db, input.householdId, planting.gardenPlantId);
    const plant = await requirePlant(db, input.householdId, input.plantId);
    await db.update(gardenPlantings).set({ ...(input.care ? plantingUpdateValues(planting, input.care) : {}), gardenPlantId: input.plantId, displayName: input.displayName || null }).where(and(eq(gardenPlantings.id, input.plantingId), eq(gardenPlantings.householdId, input.householdId)));
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "planting", action: "updated", objectName: input.displayName?.trim() || plant.name, relatedItemId: input.plantingId, metadata: { plantingId: input.plantingId, changeType: "identity_updated", previousPlantId: planting.gardenPlantId, plantId: input.plantId, previousDisplayName: planting.displayName, displayName: input.displayName || null } });
    return { success: true };
  }),

  deletePlanting: gardenProcedure.input(householdInput.extend({ plantingId: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const [planting] = await db.select().from(gardenPlantings).where(and(eq(gardenPlantings.id, input.plantingId), eq(gardenPlantings.householdId, input.householdId))).limit(1);
    if (!planting) throw new TRPCError({ code: "NOT_FOUND", message: "Bepflanzung wurde nicht gefunden." });
    await requireBed(db, input.householdId, planting.gardenBedId);
    await requirePlant(db, input.householdId, planting.gardenPlantId);
    await db.delete(gardenPlantings).where(and(eq(gardenPlantings.id, input.plantingId), eq(gardenPlantings.householdId, input.householdId)));
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "planting", action: "deleted", objectName: planting.displayName?.trim() || `#${planting.gardenPlantId}`, relatedItemId: input.plantingId, metadata: { plantingId: input.plantingId, deletedPlanting: planting } });
    return { success: true };
  }),

  updatePlantingStatus: gardenProcedure.input(householdInput.extend({ plantingId: z.number().int().positive(), status: plantingStatusSchema, plantedAt: z.coerce.date().nullable().optional(), expectedHarvestAt: z.coerce.date().nullable().optional(), notes: z.string().trim().max(2000).nullable().optional() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const [planting] = await db.select().from(gardenPlantings).where(and(eq(gardenPlantings.id, input.plantingId), eq(gardenPlantings.householdId, input.householdId))).limit(1);
    if (!planting) throw new TRPCError({ code: "NOT_FOUND", message: "Bepflanzung wurde nicht gefunden." });
    await requireBed(db, input.householdId, planting.gardenBedId);
    await requirePlant(db, input.householdId, planting.gardenPlantId);
    const { householdId: _householdId, memberId: _memberId, plantingId, ...values } = input;
    const update = plantingUpdateValues(planting, values);
    await db.update(gardenPlantings).set(update).where(and(eq(gardenPlantings.id, plantingId), eq(gardenPlantings.householdId, input.householdId)));
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "planting", action: "updated", objectName: planting.displayName?.trim() || `#${planting.gardenPlantId}`, relatedItemId: plantingId, metadata: { plantingId, previousStatus: planting.status, ...update } });
    return { success: true };
  }),

  upsertCompanionRule: gardenProcedure.input(householdInput.extend({ sourcePlantId: z.number().int().positive(), targetPlantId: z.number().int().positive(), relation: relationSchema, note: z.string().trim().max(2000).optional() })).mutation(async ({ input, ctx }) => {
    if (input.sourcePlantId === input.targetPlantId) throw new TRPCError({ code: "BAD_REQUEST", message: "Eine Pflanze kann nicht zu sich selbst bewertet werden." });
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const [sourcePlant, targetPlant] = await Promise.all([requirePlant(db, input.householdId, input.sourcePlantId), requirePlant(db, input.householdId, input.targetPlantId)]);
    const [existing] = await db.select().from(gardenCompanionRules).where(and(eq(gardenCompanionRules.householdId, input.householdId), eq(gardenCompanionRules.sourcePlantId, input.sourcePlantId), eq(gardenCompanionRules.targetPlantId, input.targetPlantId))).limit(1);
    if (existing) await db.update(gardenCompanionRules).set({ relation: input.relation, note: input.note || null }).where(and(eq(gardenCompanionRules.id, existing.id), eq(gardenCompanionRules.householdId, input.householdId)));
    else await db.insert(gardenCompanionRules).values({ householdId: input.householdId, sourcePlantId: input.sourcePlantId, targetPlantId: input.targetPlantId, relation: input.relation, note: input.note || null, createdBy: ctx.gardenMember.id });
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "companion_rule", action: existing ? "updated" : "created", objectName: `${sourcePlant.name} ↔ ${targetPlant.name}`, relatedItemId: existing?.id, metadata: { ruleId: existing?.id ?? null, sourcePlantId: input.sourcePlantId, targetPlantId: input.targetPlantId, previousRelation: existing?.relation ?? null, relation: input.relation, previousNote: existing?.note ?? null, note: input.note ?? null } });
    return { success: true };
  }),

  deleteCompanionRule: gardenProcedure.input(householdInput.extend({ ruleId: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const [rule] = await db.select().from(gardenCompanionRules).where(and(eq(gardenCompanionRules.id, input.ruleId), eq(gardenCompanionRules.householdId, input.householdId))).limit(1);
    if (!rule) throw new TRPCError({ code: "NOT_FOUND", message: "Mischkultur-Eintrag wurde nicht gefunden." });
    const [sourcePlant, targetPlant] = await Promise.all([requirePlant(db, input.householdId, rule.sourcePlantId), requirePlant(db, input.householdId, rule.targetPlantId)]);
    await db.delete(gardenCompanionRules).where(and(eq(gardenCompanionRules.id, input.ruleId), eq(gardenCompanionRules.householdId, input.householdId)));
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "companion_rule", action: "deleted", objectName: `${sourcePlant.name} ↔ ${targetPlant.name}`, relatedItemId: input.ruleId, metadata: { ruleId: input.ruleId, deletedRule: rule } });
    return { success: true };
  }),

  addCareTask: gardenProcedure.input(householdInput.extend({ bedId: z.number().int().positive().optional(), plantingId: z.number().int().positive().optional(), taskType: careTypeSchema, title: z.string().trim().min(1).max(255), dueDate: z.coerce.date().optional(), notes: z.string().trim().max(2000).optional() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    let bedId = input.bedId;
    if (input.plantingId) {
      const [planting] = await db.select().from(gardenPlantings).where(and(eq(gardenPlantings.id, input.plantingId), eq(gardenPlantings.householdId, input.householdId))).limit(1);
      if (!planting || (bedId !== undefined && planting.gardenBedId !== bedId)) throw new TRPCError({ code: "NOT_FOUND", message: "Care planting/bed mismatch" });
      await requirePlant(db, input.householdId, planting.gardenPlantId);
      bedId = planting.gardenBedId;
    }
    if (bedId) await requireBed(db, input.householdId, bedId);
    const [result] = await db.insert(gardenCareTasks).values({ householdId: input.householdId, gardenBedId: bedId, gardenPlantingId: input.plantingId, taskType: input.taskType, title: input.title, dueDate: input.dueDate, notes: input.notes || null, createdBy: ctx.gardenMember.id });
    const id = Number(result.insertId);
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "care_task", action: "created", objectName: input.title, relatedItemId: id, metadata: { careTaskId: id, taskType: input.taskType, bedId: input.bedId ?? null, plantingId: input.plantingId ?? null, dueDate: input.dueDate ?? null, notes: input.notes ?? null } });
    return { id };
  }),

  completeCareTask: gardenProcedure.input(householdInput.extend({ taskId: z.number().int().positive(), isCompleted: z.boolean() })).mutation(async ({ input, ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Datenbank nicht verfügbar." });
    const [careTask] = await db.select().from(gardenCareTasks).where(and(eq(gardenCareTasks.id, input.taskId), eq(gardenCareTasks.householdId, input.householdId))).limit(1);
    if (!careTask) throw new TRPCError({ code: "NOT_FOUND", message: "Pflegeaufgabe wurde nicht gefunden." });
    if (careTask.gardenBedId) await requireBed(db, input.householdId, careTask.gardenBedId);
    if (careTask.gardenPlantingId) {
      const [planting] = await db.select().from(gardenPlantings).where(and(eq(gardenPlantings.id, careTask.gardenPlantingId), eq(gardenPlantings.householdId, input.householdId))).limit(1);
      if (!planting || (careTask.gardenBedId && planting.gardenBedId !== careTask.gardenBedId)) throw new TRPCError({ code: "NOT_FOUND" });
      await requireBed(db, input.householdId, planting.gardenBedId);
      await requirePlant(db, input.householdId, planting.gardenPlantId);
    }
    await db.update(gardenCareTasks).set({ isCompleted: input.isCompleted }).where(and(eq(gardenCareTasks.id, input.taskId), eq(gardenCareTasks.householdId, input.householdId)));
    await logGardenActivity({ householdId: input.householdId, memberId: ctx.gardenMember.id, entity: "care_task", action: input.isCompleted ? "completed" : "reopened", objectName: careTask.title, relatedItemId: input.taskId, metadata: { careTaskId: input.taskId, previousIsCompleted: careTask.isCompleted, isCompleted: input.isCompleted, dueDate: careTask.dueDate ?? null } });
    return { success: true };
  }),
});
