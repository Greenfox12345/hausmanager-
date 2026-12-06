import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { authRouter } from "./routers/auth";
import { shoppingRouter } from "./routers/shopping";
import { tasksRouter } from "./routers/tasks";
import { uploadRouter } from "./routers/upload";
import { projectsRouter, planProjectsRouter } from "./routers/projects";
import { notificationsRouter } from "./routers/notifications";
import { userAuthRouter } from "./routers/userAuth";
import { userProfileRouter } from "./routers/userProfile";
import { householdManagementRouter } from "./routers/householdManagement";
import { activitiesRouter } from "./routers/activities";
import { inventoryRouter } from "./routers/inventory";
import { borrowRouter } from "./routers/borrow";
import { storageRouter } from "./routers/storage";
import { calendarRouter } from "./routers/calendar";
import { neighborhoodRouter } from "./routers/neighborhood";
import { planTemplatesRouter } from "./routers/planTemplates";
import { planBagRouter } from "./routers/planBag";
import { taskOccurrenceItemsRouter } from "./routers/taskOccurrenceItems";
import { inventoryAvailabilityRouter } from "./routers/inventoryAvailability";
import { demoRouter } from "./routers/demo";
import { unitsRouter } from "./routers/units";
import { balanceRouter } from "./routers/balance";
import { warehouseRouter } from "./routers/warehouse";
import { warehouseAdvancedRouter } from "./routers/warehouseAdvanced";
import { gardenRouter } from "./routers/garden";
import { z } from "zod";
import { deleteHousehold } from "./db";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // Feature routers
  userAuth: userAuthRouter,
  userProfile: userProfileRouter,
  householdManagement: householdManagementRouter,
  storage: storageRouter,
  household: authRouter,
  shopping: shoppingRouter,
  tasks: tasksRouter,
  upload: uploadRouter,
  projects: projectsRouter,
  planProjects: planProjectsRouter,
  notifications: notificationsRouter,
  activities: activitiesRouter,
  inventory: inventoryRouter,
  inventoryAvailability: inventoryAvailabilityRouter,
  borrow: borrowRouter,
  calendar: calendarRouter,
  taskOccurrenceItems: taskOccurrenceItemsRouter,
   neighborhood: neighborhoodRouter,
  planTemplates: planTemplatesRouter,
  planBag: planBagRouter,
  demo: demoRouter,
  units: unitsRouter,
  balance: balanceRouter,
  warehouse: warehouseRouter,
  warehouseAdvanced: warehouseAdvancedRouter,
  garden: gardenRouter,
  // Admin router
  admin: router({
    deleteHousehold: protectedProcedure
      .input(z.object({ householdId: z.number() }))
      .mutation(async ({ input }) => {
        const success = await deleteHousehold(input.householdId);
        if (!success) {
          throw new Error("Failed to delete household");
        }
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
