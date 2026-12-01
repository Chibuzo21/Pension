import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireUser } from "./lib/authorization";
import { validateNextOfKinNin } from "./lib/ninValidation";

/**
 * Generates a short-lived Convex storage upload URL.
 * Short-lived upload URLs are available only to authenticated accounts.
 */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const generateDeathClaimUploadUrl = mutation({
  args: {
    pensionerId: v.id("pensioners"),
    nextOfKinId: v.id("nextOfKin"),
    nin: v.string(),
  },
  handler: async (ctx, { pensionerId, nextOfKinId, nin }) => {
    const nok = await ctx.db.get(nextOfKinId);
    if (!nok || nok.pensionerId !== pensionerId || !nok.nin || !(await validateNextOfKinNin(ctx, nextOfKinId, nin)))
      throw new Error("NIN verification is required before uploading a certificate");
    return await ctx.storage.generateUploadUrl();
  },
});
