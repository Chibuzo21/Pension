import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requirePensionerAccess } from "./lib/authorization";

export const getBiometrics = query({
  args: { pensionerId: v.id("pensioners") },
  handler: async (ctx, { pensionerId }) => {
    await requirePensionerAccess(ctx, pensionerId);
    const pensioner = await ctx.db.get(pensionerId);
    if (!pensioner) return null;
    return {
      faceEncoding: pensioner.faceEncoding,
      referencePhotoStorageId: pensioner.referencePhotoStorageId,
      fingerprintCredentialId: pensioner.fingerprintCredentialId,
      fingerprintPublicKey: pensioner.fingerprintPublicKey,
      fingerprintSignCount: pensioner.fingerprintSignCount,
      fingerprintAaguid: pensioner.fingerprintAaguid,
      voiceEncoding: pensioner.voiceEncoding,
      biometricLevel: pensioner.biometricLevel,
    };
  },
});

export const storeBiometric = mutation({
  args: {
    pensionerId: v.id("pensioners"),
    faceEncoding: v.optional(v.string()),
    referencePhotoStorageId: v.optional(v.string()),
    fingerprintCredentialId: v.optional(v.string()),
    fingerprintPublicKey: v.optional(v.string()),
    fingerprintSignCount: v.optional(v.number()),
    fingerprintAaguid: v.optional(v.string()),
    voiceEncoding: v.optional(v.string()),
    biometricLevel: v.union(v.literal("L0"), v.literal("L1"), v.literal("L2"), v.literal("L3")),
  },
  handler: async (ctx, { pensionerId, ...fields }) => {
    const actor = await requirePensionerAccess(ctx, pensionerId);
    const pensioner = await ctx.db.get(pensionerId);
    if (!pensioner) throw new Error("Pensioner not found");
    await ctx.db.patch(pensionerId, fields);
    await ctx.db.insert("auditLogs", {
      userId: actor._id,
      action: "BIOMETRIC_UPDATED",
      entityType: "pensioner",
      entityId: pensionerId,
      details: `Biometric level set to ${fields.biometricLevel}`,
    });
  },
});
