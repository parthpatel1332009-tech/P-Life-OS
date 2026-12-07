import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser, isResponse, readBody } from "@/lib/api";

export const dynamic = "force-dynamic";

const TEXT_FIELDS = [
  "fullName",
  "introduction",
  "education",
  "college",
  "branch",
  "currentGoals",
  "skills",
  "interests",
  "strengths",
  "ambitions",
  "achievements",
  "myVision",
] as const;

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const db = await getDb();
  let rows = await (db as any).select().from(schema.profiles).where(eq(schema.profiles.userId, user.id)).limit(1);
  if (rows.length === 0) {
    rows = await (db as any).insert(schema.profiles).values({ userId: user.id }).returning();
  }
  return NextResponse.json({ item: rows[0] });
}

export async function PATCH(req: Request) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const body = await readBody(req);
  const db = await getDb();

  const values: Record<string, unknown> = { updatedAt: new Date() };
  for (const f of TEXT_FIELDS) {
    if (f in body) {
      const v = body[f];
      values[f] = typeof v === "string" ? v.slice(0, 20000) : "";
    }
  }
  if ("dob" in body) values.dob = body.dob ? String(body.dob) : null;
  if ("photo" in body) {
    const photo = body.photo;
    if (photo === null || photo === "") values.photo = null;
    else if (typeof photo === "string") {
      if (photo.length > 2_000_000) return NextResponse.json({ error: "Image too large (max ~1.5MB)" }, { status: 400 });
      values.photo = photo;
    }
  }
  if ("vision" in body && body.vision && typeof body.vision === "object") {
    const v = body.vision as Record<string, unknown>;
    const clean: Record<string, string> = {};
    for (const k of ["whoIam", "become", "achieve", "longTerm", "plans"]) {
      clean[k] = typeof v[k] === "string" ? String(v[k]).slice(0, 20000) : "";
    }
    values.vision = clean;
  }

  const existing = await (db as any)
    .select()
    .from(schema.profiles)
    .where(eq(schema.profiles.userId, user.id))
    .limit(1);

  let updated;
  if (existing.length === 0) {
    updated = await (db as any)
      .insert(schema.profiles)
      .values({ userId: user.id, ...values })
      .returning();
    updated = updated[0];
  } else {
    updated = await (db as any)
      .update(schema.profiles)
      .set(values)
      .where(eq(schema.profiles.userId, user.id))
      .returning();
    updated = updated[0];
  }
  return NextResponse.json({ item: updated });
}
