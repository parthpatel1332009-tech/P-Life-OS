import { NextResponse } from "next/server";
import { requireUser, isResponse, readBody, err, ok } from "@/lib/api";
import { updateResource, deleteResource, resources, isErr } from "@/lib/resources";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ resource: string; id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { resource, id } = await ctx.params;
  if (!resources[resource]) return err("Unknown resource", 404);
  const body = await readBody(req);
  const result = await updateResource(resource, id, body, user.id);
  if (isErr(result)) return err(result.error, result.status);
  return ok({ item: result });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ resource: string; id: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { resource, id } = await ctx.params;
  if (!resources[resource]) return err("Unknown resource", 404);
  const result = await deleteResource(resource, id, user.id);
  if (isErr(result)) return err(result.error, result.status);
  return ok({ ok: true });
}
