import { NextResponse } from "next/server";
import { currentUser, type resolveAuth } from "./auth";
import type { schema } from "./db";

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function err(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/** Returns the authenticated user, or a 401 Response the route should return. */
export async function requireUser(): Promise<schema.User | NextResponse> {
  const user = await currentUser();
  if (!user) return err("Locked — authentication required", 401);
  return user;
}

export function isResponse(v: unknown): v is NextResponse {
  return v instanceof NextResponse;
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body && typeof body === "object") return body as Record<string, unknown>;
  } catch {
    /* empty body */
  }
  return {};
}

export type { resolveAuth };
