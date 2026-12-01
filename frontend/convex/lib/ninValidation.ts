import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export async function validateNextOfKinNin(
  ctx: MutationCtx,
  nextOfKinId: Id<"nextOfKin">,
  nin: string,
) {
  const nok = await ctx.db.get(nextOfKinId);
  const now = Date.now();
  const recent = await ctx.db
    .query("ninVerificationAttempts")
    .withIndex("by_nextOfKin", (q) => q.eq("nextOfKinId", nextOfKinId).gte("attemptedAt", now - 15 * 60 * 1000))
    .collect();
  if (recent.length >= 10) throw new ConvexError("Too many attempts. Please try again later.");

  const succeeded = !!nok?.nin && nok.nin.trim() === nin.trim();
  await ctx.db.insert("ninVerificationAttempts", { nextOfKinId, attemptedAt: now, succeeded });
  return succeeded;
}
