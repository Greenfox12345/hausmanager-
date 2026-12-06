import { TRPCError } from "@trpc/server";
import { calculateHarvestWindow } from "./gardenHarvest";

/** Changing geometry must never recalculate historical manual harvest dates. */
export function plantingUpdateValues(previous: Record<string, any>, input: Record<string, any>, now = new Date()) {
  const values = { ...input };
  const geometry = ["positionX", "positionY", "rotationDegrees", "footprintWidthCm", "footprintHeightCm", "footprintAreaCm2"];
  if (previous.status === "planted" && geometry.some(key => key in values)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Planted geometry is fixed" });
  }
  if ("footprintWidthCm" in values || "footprintHeightCm" in values) {
    const width = values.footprintWidthCm === undefined ? previous.footprintWidthCm : values.footprintWidthCm;
    const height = values.footprintHeightCm === undefined ? previous.footprintHeightCm : values.footprintHeightCm;
    if (width && height) values.footprintAreaCm2 = width * height;
  }
  if (values.status === "planted" && previous.status !== "planted" && values.plantedAt == null) values.plantedAt = now;
  const relevant = ["plannedFor", "plantedAt", "harvestStartDays", "harvestEndDays"];
  if (relevant.some(key => key in values && String(values[key]) !== String(previous[key])) || ("status" in values && values.status !== previous.status)) {
    const effective = { ...previous, ...values };
    // Reverting to planning preserves the historical actual date, but uses the planned date for the next window.
    const window = calculateHarvestWindow({ ...effective, plantedAt: effective.status === "planned" ? null : effective.plantedAt });
    values.firstHarvestAt = window.firstHarvestAt;
    if (!("expectedHarvestAt" in values)) values.expectedHarvestAt = window.lastHarvestAt;
  }
  return values;
}

export function photoBuffer(imageData: string, mimeType: "image/jpeg" | "image/png" | "image/webp") {
  const prefix = imageData.match(/^data:([^;]+);base64,/);
  if (prefix && prefix[1] !== mimeType) throw new TRPCError({ code: "BAD_REQUEST", message: "Photo MIME mismatch" });
  const data = prefix ? imageData.slice(prefix[0].length) : imageData;
  if (!data || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid photo encoding" });
  const buffer = Buffer.from(data, "base64");
  if (buffer.toString("base64") !== data) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid photo encoding" });
  if (buffer.length > 5 * 1024 * 1024) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE" });
  const valid = mimeType === "image/jpeg" ? buffer.length > 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff && buffer.at(-2) === 0xff && buffer.at(-1) === 0xd9
    : mimeType === "image/png" ? buffer.length >= 24 && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && buffer.subarray(12,16).toString() === "IHDR"
    : buffer.length >= 20 && buffer.subarray(0,4).toString() === "RIFF" && buffer.subarray(8,12).toString() === "WEBP" && ["VP8 ","VP8L","VP8X"].includes(buffer.subarray(12,16).toString());
  if (!valid) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid image signature" });
  return buffer;
}
