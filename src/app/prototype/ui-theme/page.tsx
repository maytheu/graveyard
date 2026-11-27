// PROTOTYPE — UI theme variants for the cemetery homepage.
// Three radically different treatments, switchable via ?variant=A|B|C.
// Delete this route (src/app/prototype/) from main after a winner is picked.
//
// Question being answered:
//   "Which theme — Gothic Terminal (A), Forensic Report (B), or Neon Crypt (C) —
//    is the most intuitive and visually engaging for Graveyard?"

import { Suspense } from "react";
import { listJobs } from "@/lib/db/repository";
import type { Job } from "@/lib/types";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";
import { PrototypeSwitcher } from "@/components/prototype-switcher";

export const dynamic = "force-dynamic";

type Variant = "A" | "B" | "C";

export default async function UIThemePrototype({
  searchParams,
}: {
  searchParams: Promise<{ variant?: string }>;
}) {
  const { variant } = await searchParams;
  const current: Variant =
    variant === "B" ? "B" : variant === "C" ? "C" : "A";

  let jobs: Job[] = [];
  try {
    jobs = await listJobs(50);
  } catch {
    // DB may not be initialised; prototype still renders with empty state
  }

  return (
    <>
      {current === "A" && <VariantA jobs={jobs} />}
      {current === "B" && <VariantB jobs={jobs} />}
      {current === "C" && <VariantC jobs={jobs} />}

      <Suspense>
        <PrototypeSwitcher current={current} />
      </Suspense>
    </>
  );
}
