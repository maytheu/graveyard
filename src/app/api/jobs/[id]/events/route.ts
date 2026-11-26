import { NextRequest } from "next/server";
import { getJob, getEvents } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) {
    return new Response("Job not found", { status: 404 });
  }

  const url = new URL(req.url);
  const afterSeq = parseInt(url.searchParams.get("after") ?? "-1", 10);

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      // Replay past events first
      const pastEvents = await getEvents(id, afterSeq);
      for (const event of pastEvents) {
        const data = `data: ${JSON.stringify(event)}\n\n`;
        controller.enqueue(encoder.encode(data));
      }

      // If job is done or failed, close immediately
      if (job.status === "done" || job.status === "failed" || job.status === "refused") {
        controller.enqueue(encoder.encode("data: {\"type\":\"close\"}\n\n"));
        controller.close();
        return;
      }

      // Poll for new events
      let lastSeq = pastEvents.length > 0 ? pastEvents[pastEvents.length - 1].seq : afterSeq;
      let attempts = 0;
      const MAX_ATTEMPTS = 300; // 10 minutes at 2s intervals

      const poll = async () => {
        if (attempts++ > MAX_ATTEMPTS) {
          controller.enqueue(encoder.encode("data: {\"type\":\"timeout\"}\n\n"));
          controller.close();
          return;
        }

        try {
          const newEvents = await getEvents(id, lastSeq);
          for (const event of newEvents) {
            const data = `data: ${JSON.stringify(event)}\n\n`;
            controller.enqueue(encoder.encode(data));
            lastSeq = event.seq;
          }

          const currentJob = await getJob(id);
          if (
            currentJob?.status === "done" ||
            currentJob?.status === "failed" ||
            currentJob?.status === "refused"
          ) {
            controller.enqueue(encoder.encode(`data: {"type":"close","status":"${currentJob.status}"}\n\n`));
            controller.close();
            return;
          }

          setTimeout(poll, 2000);
        } catch {
          controller.close();
        }
      };

      setTimeout(poll, 2000);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
