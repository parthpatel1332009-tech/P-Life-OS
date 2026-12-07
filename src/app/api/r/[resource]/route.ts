import { NextResponse } from "next/server";
import { requireUser, isResponse, readBody, err, ok } from "@/lib/api";
import { listResource, createResource, resources, isErr } from "@/lib/resources";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ resource: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { resource } = await ctx.params;
  if (!resources[resource]) return err("Unknown resource", 404);
  const result = await listResource(resource, new URL(req.url).searchParams, user.id);
  if (isErr(result)) return err(result.error, result.status);
  return ok({ items: result });
}

export async function POST(req: Request, ctx: { params: Promise<{ resource: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const { resource } = await ctx.params;
  if (!resources[resource]) return err("Unknown resource", 404);
  const body = await readBody(req);
  const result = await createResource(resource, body, user.id);
  if (isErr(result)) return err(result.error, result.status);
  return ok({ item: result }, { status: 201 });
}
