// PROTOTYPE — UI theme, responsive layout and effect variants for the cemetery homepage.
// Three radically different treatments × light/dark tokens.
// Switch with ?variant=A|B|C and ?theme=dark|light (bar at the bottom, ←/→ and T keys).
// Delete this route (src/app/prototype/) from main after a winner is picked.
// Question being answered: "Which theme — Gothic Terminal (A), Forensic Report (B), or
// Neon Crypt (C) — is the most intuitive and visually engaging for Graveyard, and does
// the same token layer hold up when flipped to its opposite mode on a phone?"

import { Suspense } from "react";
import { listCemeteryJobs } from "@/lib/db/repository";
import type { Job } from "@/lib/types";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";
import { PROTOTYPE_CSS, defaultTheme, type ProtoTheme } from "./theme-css";
import { PrototypeSwitcher } from "@/components/prototype-switcher";

export const dynamic = "force-dynamic";

type Variant = "A" | "B" | "C";

export default async function UIThemePrototype({
  searchParams,
}: {
  searchParams: Promise<{ variant?: string; theme?: string }>;
}) {
  const { variant, theme: themeParam } = await searchParams;
  const current: Variant = variant === "B" ? "B" : variant === "C" ? "C" : "A";
  const theme: ProtoTheme =
    themeParam === "light" || themeParam === "dark" ? themeParam : defaultTheme(current);

  let jobs: Job[] = [];
  try {
    jobs = await listCemeteryJobs(50);
  } catch {}

  return (
    <>
      <div data-pv={current} data-pt={theme}>
        <style dangerouslySetInnerHTML={{ __html: PROTOTYPE_CSS }} />
        {current === "A" && <VariantA jobs={jobs} />}
        {current === "B" && <VariantB jobs={jobs} />}
        {current === "C" && <VariantC jobs={jobs} />}
      </div>
      <Suspense>
        <PrototypeSwitcher current={current} theme={theme} />
      </Suspense>
    </>
  );
}