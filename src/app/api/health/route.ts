import { NextResponse } from "next/server";
import { listJobs } from "@/lib/db/repository";

export async function GET() {
  try {
    const jobs = await listJobs(100);
    const queued = jobs.filter((j) => j.status === "queued").length;
    const running = jobs.filter((j) => j.status === "running").length;
    const done = jobs.filter((j) => j.status === "done").length;
    const failed = jobs.filter((j) => j.status === "failed").length;
    return NextResponse.json({
      ok: true,
      queue: { queued, running, done, failed },
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
