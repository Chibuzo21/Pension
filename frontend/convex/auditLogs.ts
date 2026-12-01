import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/authorization";

export const getAuditLogs = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 100 }) => {
    await requireAdmin(ctx);
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 500);
    const logs = await ctx.db.query("auditLogs").order("desc").take(safeLimit);
    return Promise.all(logs.map(async (log) => ({
      ...log,
      user: log.userId ? await ctx.db.get(log.userId) : null,
    })));
  },
});

export const createAuditLog = mutation({
  args: {
    userId: v.optional(v.id("users")),
    username: v.optional(v.string()),
    action: v.string(),
    details: v.optional(v.string()),
    entityType: v.optional(v.string()),
    entityId: v.optional(v.string()),
    ipAddress: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return ctx.db.insert("auditLogs", args);
  },
});

export const log = internalMutation({
  args: {
    userId: v.optional(v.id("users")),
    username: v.optional(v.string()),
    action: v.string(),
    details: v.optional(v.string()),
    entityType: v.optional(v.string()),
    entityId: v.optional(v.string()),
    ipAddress: v.optional(v.string()),
  },
  handler: async (ctx, args) => ctx.db.insert("auditLogs", args),
});
