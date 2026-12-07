import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireAdmin, requirePensionerAccess } from "./lib/authorization";

export const getBiometrics = query({
  args: { pensionerId: v.id("pensioners") },
  handler: async (ctx, { pensionerId }) => {
    await requirePensionerAccess(ctx, pensionerId);
    const pensioner = await ctx.db.get(pensionerId);
    if (!pensioner) return null;
    return {
      hasFace: Boolean(pensioner.faceEncoding),
      hasReferencePhoto: Boolean(pensioner.referencePhotoStorageId),
      hasVoice: Boolean(pensioner.voiceEncoding),
      biometricLevel: pensioner.biometricLevel,
    };
  },
});

/** Return only the templates needed by an authenticated verification request. */
export const getVerificationTemplates = query({
  args: { pensionerId: v.id("pensioners") },
  handler: async (ctx, { pensionerId }) => {
    await requirePensionerAccess(ctx, pensionerId);
    const pensioner = await ctx.db.get(pensionerId);
    if (!pensioner) return null;
    return {
      faceEncoding: pensioner.faceEncoding,
      voiceEncoding: pensioner.voiceEncoding,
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
    const actor = await requireAdmin(ctx);
    const pensioner = await ctx.db.get(pensionerId);
    if (!pensioner) throw new Error("Pensioner not found");
    const patch = { ...fields };
    if (fields.faceEncoding !== undefined) {
      if (
        pensioner.referencePhotoStorageId &&
        pensioner.referencePhotoStorageId !== fields.referencePhotoStorageId
      ) {
        await ctx.storage.delete(
          pensioner.referencePhotoStorageId as Id<"_storage">,
        );
      }
      Object.assign(patch, {
        faceReviewStatus: fields.referencePhotoStorageId ? "pending" : undefined,
        faceReviewViewedByUserId: undefined,
        faceReviewViewedAt: undefined,
        faceReviewedByUserId: undefined,
        faceReviewedAt: undefined,
        faceReviewNote: undefined,
      });
    }
    await ctx.db.patch(pensionerId, patch);
    await ctx.db.insert("auditLogs", {
      userId: actor._id,
      action: "BIOMETRIC_UPDATED",
      entityType: "pensioner",
      entityId: pensionerId,
      details: `Biometric level set to ${fields.biometricLevel}`,
    });
  },
});

/** Reveal the selfie and ID-card uploads only for a logged, admin-led review. */
export const beginFaceReview = mutation({
  args: { pensionerId: v.id("pensioners") },
  handler: async (ctx, { pensionerId }) => {
    const actor = await requireAdmin(ctx);
    const pensioner = await ctx.db.get(pensionerId);
    if (!pensioner) throw new Error("Pensioner not found");
    if (!pensioner.referencePhotoStorageId)
      throw new Error("No enrollment selfie is available for review");
    if (pensioner.faceReviewStatus && pensioner.faceReviewStatus !== "pending")
      throw new Error("This selfie has already been reviewed");
    const reviewLockExpired =
      pensioner.faceReviewViewedAt !== undefined &&
      Date.now() - pensioner.faceReviewViewedAt > 15 * 60 * 1000;
    if (
      pensioner.faceReviewViewedByUserId &&
      pensioner.faceReviewViewedByUserId !== actor._id &&
      !reviewLockExpired
    ) {
      throw new Error("Another admin has already started this review");
    }

    const selfieUrl = await ctx.storage.getUrl(
      pensioner.referencePhotoStorageId as Id<"_storage">,
    );
    if (!selfieUrl) throw new Error("The enrollment selfie could not be opened");

    const idCards = await ctx.db
      .query("documents")
      .withIndex("by_pensioner", (q) => q.eq("pensionerId", pensionerId))
      .collect();
    const documents = await Promise.all(
      idCards
        .filter((doc) => doc.documentType === "ID Card")
        .map(async (doc) => ({
          filename: doc.filename,
          mimeType: doc.mimeType,
          url: await ctx.storage.getUrl(doc.storageId),
        })),
    );

    await ctx.db.patch(pensionerId, {
      faceReviewViewedByUserId: actor._id,
      faceReviewViewedAt: Date.now(),
    });
    await ctx.db.insert("auditLogs", {
      userId: actor._id,
      action: "FACE_REVIEW_VIEWED",
      entityType: "pensioner",
      entityId: pensionerId,
      details: "Enrollment selfie and ID-card images opened for review",
    });

    return {
      selfieUrl,
      documents: documents.filter(
        (document): document is typeof document & { url: string } =>
          Boolean(document.url),
      ),
    };
  },
});

export const completeFaceReview = mutation({
  args: {
    pensionerId: v.id("pensioners"),
    decision: v.union(
      v.literal("matched"),
      v.literal("mismatch"),
      v.literal("recapture"),
    ),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { pensionerId, decision, note }) => {
    const actor = await requireAdmin(ctx);
    if (note && note.length > 500) throw new Error("Review notes are limited to 500 characters");
    const pensioner = await ctx.db.get(pensionerId);
    if (!pensioner) throw new Error("Pensioner not found");
    if (!pensioner.referencePhotoStorageId)
      throw new Error("No enrollment selfie is available for review");
    if (pensioner.faceReviewStatus && pensioner.faceReviewStatus !== "pending")
      throw new Error("This selfie has already been reviewed");
    if (pensioner.faceReviewViewedByUserId !== actor._id)
      throw new Error("Open the selfie review before recording a decision");
    if (decision === "matched") {
      const idCards = await ctx.db
        .query("documents")
        .withIndex("by_pensioner", (q) => q.eq("pensionerId", pensionerId))
        .filter((q) => q.eq(q.field("documentType"), "ID Card"))
        .collect();
      const availableIdCard = await Promise.all(
        idCards.map((document) => ctx.storage.getUrl(document.storageId)),
      );
      if (!availableIdCard.some(Boolean))
        throw new Error("An ID card must be available before marking a match");
    }

    await ctx.db.patch(pensionerId, {
      faceReviewStatus: decision,
      faceReviewedByUserId: actor._id,
      faceReviewedAt: Date.now(),
      faceReviewNote: note?.trim() || undefined,
    });
    await ctx.db.insert("auditLogs", {
      userId: actor._id,
      action: "FACE_REVIEW_COMPLETED",
      entityType: "pensioner",
      entityId: pensionerId,
      details: `Enrollment selfie review decision: ${decision}${note?.trim() ? `; note: ${note.trim()}` : ""}`,
    });
  },
});
