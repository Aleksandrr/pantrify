import { z } from "zod";
import { grocyRequest } from "../client";
import { dbChangedTimeSchema, systemConfigSchema, systemInfoSchema, systemTimeSchema } from "../schemas/misc";

/** System endpoints (6 operations). */

export function getSystemInfo(): Promise<z.infer<typeof systemInfoSchema>> {
  return grocyRequest(["system", "info"], systemInfoSchema);
}

export function getSystemConfig(): Promise<z.infer<typeof systemConfigSchema>> {
  return grocyRequest(["system", "config"], systemConfigSchema);
}

export function getDbChangedTime(): Promise<z.infer<typeof dbChangedTimeSchema>> {
  return grocyRequest(["system", "db-changed-time"], dbChangedTimeSchema);
}

const localizationStringsSchema = z.record(z.string(), z.unknown());

export function getLocalizationStrings(): Promise<Record<string, unknown>> {
  return grocyRequest(["system", "localization-strings"], localizationStringsSchema);
}

export function logMissingLocalization(text: string): Promise<undefined> {
  return grocyRequest(["system", "log-missing-localization"], z.undefined(), {
    method: "POST",
    body: { text },
  });
}

export function getSystemTime(): Promise<z.infer<typeof systemTimeSchema>> {
  return grocyRequest(["system", "time"], systemTimeSchema);
}
