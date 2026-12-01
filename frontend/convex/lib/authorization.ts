import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type AuthCtx = QueryCtx | MutationCtx;
export type AppRole = "admin" | "officer" | "pensioner";

export async function requireUser(ctx: AuthCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Unauthenticated");

  const user = await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
  if (!user?.isActive) throw new ConvexError("Account unavailable");
  return user;
}

export async function requireRole(ctx: AuthCtx, roles: AppRole[]) {
  const user = await requireUser(ctx);
  if (!roles.includes(user.role)) throw new ConvexError("Forbidden");
  return user;
}

export async function requireStaff(ctx: AuthCtx) {
  return requireRole(ctx, ["admin", "officer"]);
}

export async function requireAdmin(ctx: AuthCtx) {
  return requireRole(ctx, ["admin"]);
}

export async function requirePensionerAccess(
  ctx: AuthCtx,
  pensionerId: Id<"pensioners">,
) {
  const user = await requireUser(ctx);
  if (user.role === "admin" || user.role === "officer") return user;
  if (user.role !== "pensioner" || user.pensionerId !== pensionerId)
    throw new ConvexError("Forbidden");
  return user;
}
