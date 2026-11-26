import { NextRequest, NextResponse } from "next/server";
import { getJob, getAutopsy, getPlan, getArtifacts } from "@/lib/db/repository";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const [autopsyRow, planRow, artifactRows] = await Promise.all([
    getAutopsy(id),
    getPlan(id),
    getArtifacts(id),
  ]);

  return NextResponse.json({
    job,
    autopsy: autopsyRow ? JSON.parse(autopsyRow.json) : null,
    plan: planRow ? JSON.parse(planRow.json) : null,
    artifacts: artifactRows,
  });
}
