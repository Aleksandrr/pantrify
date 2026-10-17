import { z } from "zod";
import { grocyRequest } from "../client";
import { stockLogEntrySchema } from "../schemas/stock";

/** Stock bookings and transactions (4 operations) — journal + undo. */

/** GET /stock/bookings/{bookingId} — single journal row. */
export function getBooking(bookingId: number): Promise<z.infer<typeof stockLogEntrySchema>> {
  return grocyRequest(["stock", "bookings", bookingId], stockLogEntrySchema);
}

/** POST /stock/bookings/{bookingId}/undo. */
export function undoBooking(bookingId: number): Promise<undefined> {
  return grocyRequest(["stock", "bookings", bookingId, "undo"], z.undefined(), { method: "POST" });
}

/** GET /stock/transactions/{transactionId} — all bookings of a transaction. */
export function getTransaction(transactionId: string): Promise<z.infer<typeof stockLogEntrySchema>[]> {
  return grocyRequest(["stock", "transactions", transactionId], z.array(stockLogEntrySchema));
}

/** POST /stock/transactions/{transactionId}/undo. */
export function undoTransaction(transactionId: string): Promise<undefined> {
  return grocyRequest(["stock", "transactions", transactionId, "undo"], z.undefined(), { method: "POST" });
}
