import { z } from "zod";
import { ASSIGNMENT_TYPES } from "./household-logic";

/** Chore form schema (shared by the form dialog and the assignment fields). */
export const choreFormSchema = z
  .object({
    name: z.string().min(1, "validationName"),
    description: z.string(),
    periodType: z.enum([
      "manually",
      "hourly",
      "daily",
      "weekly",
      "monthly",
      "yearly",
      "adaptive",
    ]),
    periodInterval: z.number().int().min(1).max(999),
    weeklyDays: z.array(z.number().int().min(1).max(7)),
    monthlyDay: z.number().int().min(1).max(31),
    trackDateOnly: z.boolean(),
    rollover: z.boolean(),
    active: z.boolean(),
    startDate: z.string(),
    consumeProduct: z.boolean(),
    productId: z.string(),
    productAmount: z.number().positive(),
    assignmentType: z.enum(ASSIGNMENT_TYPES),
    assignmentUserIds: z.array(z.number().int().positive()),
  })
  .superRefine((values, ctx) => {
    if (values.periodType === "weekly" && values.weeklyDays.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["weeklyDays"], message: "validationWeeklyDays" });
    }
    if (values.consumeProduct && values.productId === "none") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["productId"], message: "validationProduct" });
    }
    if (values.assignmentType !== "no-assignment" && values.assignmentUserIds.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["assignmentUserIds"], message: "validationAssignmentUsers" });
    }
  });

export type ChoreForm = z.infer<typeof choreFormSchema>;
