import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  countJobsCreatedSince,
  createJob,
  findJobByPackageVersion,
  listCemeteryJobs,
} from "@/lib/db/repository";
import { resolveVersion } from "@/lib/registry/npm";
import { GraveyardError } from "@/lib/types";

const SubmitSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(214)
    .regex(/^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/, "Invalid package name"),
  version: z.string().optional(),
  packageManager: z.enum(["npm", "yarn", "pnpm"]).optional().default("npm"),
  force: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = SubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation error", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { name, version, packageManager, force } = parsed.data;

  // Rate limiting
  const maxJobsPerHour = parseInt(process.env.MAX_JOBS_PER_HOUR ?? "20", 10);

  try {
    // Resolve version first
    const { version: resolvedVersion } = await resolveVersion(name, version);

    // Deduplication (R1.5)
    if (!force) {
      const existing = await findJobByPackageVersion(name, resolvedVersion, packageManager);
      if (existing && (existing.status === "done" || existing.status === "running")) {
        return NextResponse.json({ jobId: existing.id, existing: true });
      }
    }

    const recent = await countJobsCreatedSince(Math.floor(Date.now() / 1000) - 3600);
    if (recent >= maxJobsPerHour) {
      return NextResponse.json(
        { error: "Rate limit reached. Try again later." },
        { status: 429 },
      );
    }

    const job = await createJob(name, resolvedVersion, packageManager);
    return NextResponse.json(
      { jobId: job.id, version: resolvedVersion, packageManager },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof GraveyardError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.code === "REGISTRY_NOT_FOUND" ? 404 : 422 },
      );
    }
    console.error("POST /api/jobs error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function GET(_req: NextRequest) {
  try {
    const jobs = await listCemeteryJobs(50);
    return NextResponse.json({ jobs });
  } catch (err) {
    console.error("GET /api/jobs error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
