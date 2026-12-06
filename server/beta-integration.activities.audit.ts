import { createActivityLog } from "./db";

/** New auxiliary events are retained, but never turn a completed normal action into an error. */
export async function createAdditionalActivityLog(input: Parameters<typeof createActivityLog>[0]) {
  try {
    return await createActivityLog({
      ...input,
      metadata: {
        ...input.metadata,
        betaIntegration: { version: 1, feature: "activity-details" },
      },
    });
  } catch (error) {
    console.error("[Beta integration] Auxiliary activity could not be recorded", error);
    return undefined;
  }
}
