import { NextRequest, NextResponse } from "next/server";
import { getArtifacts } from "@/lib/db/repository";
import fs from "fs";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") ?? "bundle.tar.gz";

  const artifacts = await getArtifacts(id);
  const artifact = artifacts.find((a) => a.kind === kind);

  if (!artifact) {
    return NextResponse.json({ error: "Artifact not found" }, { status: 404 });
  }

  if (!fs.existsSync(artifact.path)) {
    return NextResponse.json({ error: "Artifact file missing" }, { status: 404 });
  }

  const content = fs.readFileSync(artifact.path);
  const contentType =
    kind === "bundle.tar.gz"
      ? "application/gzip"
      : kind === "report.json"
        ? "application/json"
        : kind === "changes.patch"
          ? "text/plain"
          : "text/markdown";

  return new Response(content, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${kind}"`,
    },
  });
}
