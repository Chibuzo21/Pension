// convex/correctionRequests.ts

import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requirePensionerAccess, requireStaff } from "./lib/authorization";

const FIELD_LABELS: Record<string, string> = {
  fullName: "Full Name",
  nin: "NIN",
  bvn: "BVN",
};

function hideSensitiveValues<T extends { field: string; currentValue?: string; requestedValue: string }>(row: T) {
  const sensitive = row.field === "nin" || row.field === "bvn";
  if (!sensitive) return { ...row, valuesHidden: false };
  return {
    ...row,
    currentValue: undefined,
    requestedValue: "••••••••••••",
    valuesHidden: true,
  };
}

// ── Queries ────────────────────────────────────────────────────────────────

/** All requests — for admin list page, newest first */
export const list = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("rejected"),
      ),
    ),
  },
  handler: async (ctx, { status }) => {
    await requireStaff(ctx);
    const base = status
      ? ctx.db
          .query("correctionRequests")
          .withIndex("by_status", (q) => q.eq("status", status))
      : ctx.db.query("correctionRequests");

    const rows = await base.order("desc").take(100);

    return Promise.all(
      rows.map(async (r) => {
        const pensioner = await ctx.db.get(r.pensionerId);
        const reviewer = r.reviewedByUserId
          ? await ctx.db.get(r.reviewedByUserId)
          : null;
        return {
          ...hideSensitiveValues(r),
          pensioner: pensioner
            ? { fullName: pensioner.fullName, pensionId: pensioner.pensionId }
            : null,
          reviewer: reviewer ? { username: reviewer.username } : null,
        };
      }),
    );
  },
});

/** Explicit, audited reveal of identity values for an admin correction review. */
export const revealValues = mutation({
  args: { requestId: v.id("correctionRequests") },
  handler: async (ctx, { requestId }) => {
    const actor = await requireAdmin(ctx);
    const request = await ctx.db.get(requestId);
    if (!request) throw new Error("Correction request not found");
    if (request.field !== "nin" && request.field !== "bvn")
      throw new Error("This request does not contain a sensitive identifier");

    await ctx.db.insert("auditLogs", {
      userId: actor._id,
      action: "SENSITIVE_CORRECTION_REVEALED",
      entityType: "pensioner",
      entityId: request.pensionerId,
      details: `${FIELD_LABELS[request.field]} values opened for correction review`,
    });
    return {
      currentValue: request.currentValue ?? "",
      requestedValue: request.requestedValue,
    };
  },
});

/** Requests for a single pensioner — for admin profile tab */
export const getForPensioner = query({
  args: { pensionerId: v.id("pensioners") },
  handler: async (ctx, { pensionerId }) => {
    await requirePensionerAccess(ctx, pensionerId);
    const rows = await ctx.db
      .query("correctionRequests")
      .withIndex("by_pensioner", (q) => q.eq("pensionerId", pensionerId))
      .order("desc")
      .take(20);

    return Promise.all(
      rows.map(async (r) => {
        const reviewer = r.reviewedByUserId
          ? await ctx.db.get(r.reviewedByUserId)
          : null;
        return { ...hideSensitiveValues(r), reviewer: reviewer ? { username: reviewer.username } : null };
      }),
    );
  },
});

/** Pending count — for admin dashboard badge */
export const pendingCount = query({
  args: {},
  handler: async (ctx) => {
    await requireStaff(ctx);
    const rows = await ctx.db
      .query("correctionRequests")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .collect();
    return rows.length;
  },
});

/** Pensioner's own requests */
export const getMyRequests = query({
  args: { pensionerId: v.id("pensioners") },
  handler: async (ctx, { pensionerId }) => {
    await requirePensionerAccess(ctx, pensionerId);
    const rows = await ctx.db
      .query("correctionRequests")
      .withIndex("by_pensioner", (q) => q.eq("pensionerId", pensionerId))
      .order("desc")
      .take(10);
    return rows.map(hideSensitiveValues);
  },
});

// ── Mutations ──────────────────────────────────────────────────────────────

/** Pensioner submits a correction request */
export const submit = mutation({
  args: {
    pensionerId: v.id("pensioners"),
    submittedByUserId: v.optional(v.id("users")),
    field: v.union(v.literal("fullName"), v.literal("nin"), v.literal("bvn")),
    requestedValue: v.string(),
    supportingNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePensionerAccess(ctx, args.pensionerId);
    const pensioner = await ctx.db.get(args.pensionerId);
    if (!pensioner) throw new Error("Pensioner not found");

    // Snapshot current value
    const currentValue =
      args.field === "fullName"
        ? pensioner.fullName
        : args.field === "nin"
          ? (pensioner.nin ?? "")
          : (pensioner.bvn ?? "");

    // Prevent duplicate pending requests for the same field
    const existing = await ctx.db
      .query("correctionRequests")
      .withIndex("by_pensioner_status", (q) =>
        q.eq("pensionerId", args.pensionerId).eq("status", "pending"),
      )
      .filter((q) => q.eq(q.field("field"), args.field))
      .first();

    if (existing) {
      throw new Error(
        `A pending correction for ${FIELD_LABELS[args.field]} already exists`,
      );
    }

    const id = await ctx.db.insert("correctionRequests", {
      pensionerId: args.pensionerId,
      submittedByUserId: actor._id,
      field: args.field,
      currentValue,
      requestedValue: args.requestedValue.trim(),
      supportingNote: args.supportingNote?.trim() || undefined,
      status: "pending",
    });

    // Audit log
    await ctx.db.insert("auditLogs", {
      userId: actor._id,
      action: "CORRECTION_REQUESTED",
      entityType: "pensioner",
      entityId: args.pensionerId,
      details: `Field: ${FIELD_LABELS[args.field]}`,
    });

    return id;
  },
});

/** Admin approves — writes the new value directly to the pensioner record */
export const approve = mutation({
  args: {
    requestId: v.id("correctionRequests"),
    reviewedByUserId: v.id("users"),
    reviewNote: v.optional(v.string()),
  },
  handler: async (ctx, { requestId, reviewedByUserId, reviewNote }) => {
    const actor = await requireAdmin(ctx);
    if (actor._id !== reviewedByUserId) throw new Error("Forbidden");
    const req = await ctx.db.get(requestId);
    if (!req) throw new Error("Request not found");
    if (req.status !== "pending") throw new Error("Request already reviewed");

    // Patch the pensioner record
    const patch: Record<string, string> = {
      [req.field]: req.requestedValue,
    };
    await ctx.db.patch(req.pensionerId, patch);

    // Mark request resolved
    await ctx.db.patch(requestId, {
      status: "approved",
      reviewedByUserId,
      reviewedAt: Date.now(),
      reviewNote: reviewNote?.trim() || undefined,
    });

    // Audit log
    await ctx.db.insert("auditLogs", {
      userId: reviewedByUserId,
      action: "CORRECTION_APPROVED",
      entityType: "pensioner",
      entityId: req.pensionerId,
      details: `${FIELD_LABELS[req.field]} correction approved`,
    });
  },
});

/** Admin rejects — request closed, record untouched */
export const reject = mutation({
  args: {
    requestId: v.id("correctionRequests"),
    reviewedByUserId: v.id("users"),
    reviewNote: v.string(), // required for rejection
  },
  handler: async (ctx, { requestId, reviewedByUserId, reviewNote }) => {
    const actor = await requireAdmin(ctx);
    if (actor._id !== reviewedByUserId) throw new Error("Forbidden");
    const req = await ctx.db.get(requestId);
    if (!req) throw new Error("Request not found");
    if (req.status !== "pending") throw new Error("Request already reviewed");

    await ctx.db.patch(requestId, {
      status: "rejected",
      reviewedByUserId,
      reviewedAt: Date.now(),
      reviewNote: reviewNote.trim(),
    });

    await ctx.db.insert("auditLogs", {
      userId: reviewedByUserId,
      action: "CORRECTION_REJECTED",
      entityType: "pensioner",
      entityId: req.pensionerId,
      details: `${FIELD_LABELS[req.field]} — rejected: ${reviewNote.trim()}`,
    });
  },
});
