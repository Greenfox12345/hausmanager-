import { z } from "zod";
import { router, protectedProcedure } from "../_core/trpc";
import { getDb, getUserBetaEnabled, legacyUserColumns } from "../db";
import { householdMembers, users } from "../../drizzle/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { TRPCError } from "@trpc/server";
import { randomUUID } from "node:crypto";
import { getTransactionConnection, runWithTransactionConnection, type DatabaseConnection } from "../dbTransactionContext";
import type { TrpcContext } from "../_core/context";

function ownUserId(ctx: Pick<TrpcContext, "user" | "isDemoUser">) {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
  if (ctx.isDemoUser || !Number.isSafeInteger(ctx.user.id) || ctx.user.id <= 0) throw new TRPCError({ code: "FORBIDDEN" });
  return ctx.user.id;
}
async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection failed" });
  return db;
}
async function atomic<T>(db: DatabaseConnection, work: (tx: DatabaseConnection) => Promise<T>) {
  if (getTransactionConnection()) return work(db);
  return db.transaction(tx => runWithTransactionConnection(tx as unknown as DatabaseConnection,
    () => work(tx as unknown as DatabaseConnection), []));
}
export async function syncUserMemberPhotos(db: DatabaseConnection, userId: number, photoUrl: string | null) {
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new TRPCError({ code: "FORBIDDEN" });
  // Also keep own inactive slots consistent, without changing their status or permissions.
  await db.update(householdMembers).set({ photoUrl }).where(eq(householdMembers.userId, userId));
}
async function updateOwnPhoto(db: DatabaseConnection, userId: number, photoUrl: string | null) {
  return atomic(db, async tx => {
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1).for("update");
    if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
    await tx.update(users).set({ profileImageUrl: photoUrl }).where(eq(users.id, userId));
    await syncUserMemberPhotos(tx, userId, photoUrl);
  });
}

export const userProfileRouter = router({
  // Generation is only an echoed freshness proof, never a permission or target identity.
  getProfile: protectedProcedure.input(z.object({ authGeneration: z.number().int().nonnegative().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const userId = ownUserId(ctx);
      const db = await database();
      const [user] = await db.select({ id: users.id, email: users.email, name: users.name, profileImageUrl: users.profileImageUrl })
        .from(users).where(eq(users.id, userId)).limit(1);
      if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
      let betaEnabled = false;
      let betaAvailable = true;
      try { betaEnabled = await getUserBetaEnabled(userId); }
      catch { betaAvailable = false; } // preserve normal profile before migration / on preference read failure
      return { ...user, betaEnabled, betaAvailable, authGeneration: input?.authGeneration };
    }),

  setBetaEnabled: protectedProcedure.input(z.object({ betaEnabled: z.boolean() }).strict())
    .mutation(async ({ ctx, input }) => {
      const userId = ownUserId(ctx);
      const db = await database();
      return atomic(db, async tx => {
        // Locks preference row even when switching OFF; serializes against guarded feature writes.
        await getUserBetaEnabled(userId, { forUpdate: true });
        const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
        if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
        await tx.update(users).set({ betaEnabled: input.betaEnabled }).where(eq(users.id, userId));
        const confirmed = await getUserBetaEnabled(userId, { forUpdate: true });
        if (confirmed !== input.betaEnabled) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Beta preference could not be confirmed" });
        return { userId, betaEnabled: confirmed };
      });
    }),

  updateProfile: protectedProcedure.input(z.object({ name: z.string().min(1).optional(), email: z.string().email().optional() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ownUserId(ctx);
      const db = await database();
      if (input.email) {
        const [existingUser] = await db.select(legacyUserColumns).from(users).where(eq(users.email, input.email)).limit(1);
        if (existingUser && existingUser.id !== userId) throw new TRPCError({ code: "CONFLICT", message: "Diese E-Mail-Adresse wird bereits verwendet" });
      }
      const updateData: { name?: string; email?: string } = {};
      if (input.name !== undefined) updateData.name = input.name;
      if (input.email !== undefined) updateData.email = input.email;
      await db.update(users).set(updateData).where(eq(users.id, userId));
      return { success: true, message: "Profil erfolgreich aktualisiert" };
    }),

  changePassword: protectedProcedure.input(z.object({ currentPassword: z.string(), newPassword: z.string().min(8, "Passwort muss mindestens 8 Zeichen lang sein") }))
    .mutation(async ({ ctx, input }) => {
      const userId = ownUserId(ctx);
      const db = await database();
      const [user] = await db.select(legacyUserColumns).from(users).where(eq(users.id, userId)).limit(1);
      if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
      if (!user.passwordHash) throw new TRPCError({ code: "BAD_REQUEST", message: "Dieser Account verwendet OAuth-Login" });
      if (!await bcrypt.compare(input.currentPassword, user.passwordHash)) throw new TRPCError({ code: "UNAUTHORIZED", message: "Aktuelles Passwort ist falsch" });
      const passwordHash = await bcrypt.hash(input.newPassword, 10);
      await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
      return { success: true, message: "Passwort erfolgreich geändert" };
    }),

  uploadProfileImage: protectedProcedure.input(z.object({ imageData: z.string().max(7 * 1024 * 1024), mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]) }))
    .mutation(async ({ ctx, input }) => {
      const userId = ownUserId(ctx);
      const db = await database();
      const dataUrl = /^data:([^;]+);base64,([\s\S]*)$/.exec(input.imageData);
      if (dataUrl && dataUrl[1] !== input.mimeType) throw new TRPCError({ code: "BAD_REQUEST", message: "Image MIME mismatch" });
      const base64 = dataUrl ? dataUrl[2] : input.imageData;
      if (!base64 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64.length % 4 !== 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid image data" });
      const buffer = Buffer.from(base64, "base64");
      if (!buffer.length || buffer.length > 5 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "Image must be at most 5MB" });
      const { storagePut } = await import("../storage");
      const extension = input.mimeType === "image/jpeg" ? "jpg" : input.mimeType.split("/")[1];
      const { url } = await storagePut(`profile-${userId}-${randomUUID()}.${extension}`, buffer, input.mimeType);
      await updateOwnPhoto(db, userId, url);
      return { success: true, profileImageUrl: url, message: "Profilbild erfolgreich hochgeladen" };
    }),

  deleteProfileImage: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ownUserId(ctx);
    await updateOwnPhoto(await database(), userId, null);
    return { success: true, message: "Profilbild erfolgreich entfernt" };
  }),
});
