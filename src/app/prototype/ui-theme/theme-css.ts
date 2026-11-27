// PROTOTYPE — theme tokens + motion for the ui-theme variants.
// Every colour a variant paints comes from these variables, so one `?theme=`
// flip re-skins all three layouts. Delete with the prototype route.

export type ProtoTheme = "dark" | "light";

export function defaultTheme(variant: string): ProtoTheme {
  // B is the paper/light concept; A and C are native-dark concepts.
  return variant === "B" ? "light" : "dark";
}

export const PROTOTYPE_CSS = `
[data-pt="dark"] { color-scheme: dark; }
[data-pt="light"] { color-scheme: light; }

/* A — Gothic Terminal */
[data-pv="A"][data-pt="dark"] {
  --bg: #050605; --bg-img: none;
  --panel: #0a100b; --panel-2: #0d160e;
  --fg: #86efac; --strong: #4ade80; --muted: #4b7a55; --dim: #1f3d26;
  --border: #14532d; --rule: #14532d;
  --accent: #22c55e; --accent-2: #16a34a; --glow: rgba(74,222,128,.35);
  --ok: #4ade80; --warn: #facc15; --bad: #f87171; --run: #60a5fa;
  --scan: rgba(0,0,0,.16);
}
[data-pv="A"][data-pt="light"] {
  --bg: #f4f1e6; --bg-img: none;
  --panel: #fbfaf3; --panel-2: #f1edda;
  --fg: #14532d; --strong: #166534; --muted: #4d7c5f; --dim: #9db9a3;
  --border: #bccdb8; --rule: #bccdb8;
  --accent: #15803d; --accent-2: #166534; --glow: rgba(21,128,61,.18);
  --ok: #15803d; --warn: #a16207; --bad: #b91c1c; --run: #1d4ed8;
  --scan: rgba(20,83,45,.05);
}

/* B — Forensic Report */
[data-pv="B"][data-pt="light"] {
  --bg: #e7e4e0; --bg-img: none;
  --panel: #fafaf9; --panel-2: #f5f5f4;
  --fg: #1c1917; --strong: #0c0a09; --muted: #78716c; --dim: #a8a29e;
  --border: #d6d3d1; --rule: #292524;
  --accent: #7c2d12; --accent-2: #9a3412; --glow: rgba(41,37,36,.14);
  --ok: #166534; --warn: #b45309; --bad: #b91c1c; --run: #1d4ed8;
  --paper: rgba(120,113,108,.07);
}
[data-pv="B"][data-pt="dark"] {
  --bg: #171412; --bg-img: none;
  --panel: #221e1b; --panel-2: #2a2522;
  --fg: #e7e5e4; --strong: #fafaf9; --muted: #a8a29e; --dim: #78716c;
  --border: #44403c; --rule: #57534e;
  --accent: #e7e5e4; --accent-2: #d6d3d1; --glow: rgba(231,229,228,.12);
  --ok: #4ade80; --warn: #fbbf24; --bad: #f87171; --run: #93c5fd;
  --paper: rgba(255,255,255,.03);
}

/* C — Neon Crypt */
[data-pv="C"][data-pt="dark"] {
  --bg: #0d0a1a; --bg-img: linear-gradient(135deg,#0f0a1e 0%,#1a1035 50%,#0d0d1a 100%);
  --panel: rgba(30,27,75,.55); --panel-2: rgba(49,46,129,.45);
  --fg: #e0e7ff; --strong: #c7d2fe; --muted: #818cf8; --dim: #4338ca;
  --border: rgba(99,102,241,.35); --rule: rgba(99,102,241,.25);
  --accent: #a78bfa; --accent-2: #6366f1; --glow: rgba(168,85,247,.35);
  --ok: #4ade80; --warn: #fbbf24; --bad: #fb7185; --run: #60a5fa;
}
[data-pv="C"][data-pt="light"] {
  --bg: #f6f4ff; --bg-img: linear-gradient(135deg,#f5f3ff 0%,#eef2ff 55%,#fdf4ff 100%);
  --panel: rgba(255,255,255,.72); --panel-2: rgba(238,242,255,.8);
  --fg: #312e81; --strong: #1e1b4b; --muted: #6366f1; --dim: #a5b4fc;
  --border: rgba(129,140,248,.35); --rule: rgba(129,140,248,.25);
  --accent: #7c3aed; --accent-2: #4f46e5; --glow: rgba(124,58,237,.25);
  --ok: #15803d; --warn: #b45309; --bad: #be123c; --run: #1d4ed8;
}

.pv-hairline { border-color: var(--border); }
.pv-rule { border-color: var(--rule); }

@keyframes proto-rise {
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes proto-scan {
  0% { transform: translateY(-120%); }
  100% { transform: translateY(120%); }
}
@keyframes proto-drift {
  0% { transform: translate3d(0,0,0) scale(1); }
  50% { transform: translate3d(48px,-36px,0) scale(1.08); }
  100% { transform: translate3d(-24px,28px,0) scale(.96); }
}
@keyframes proto-shimmer {
  0% { background-position: 0% 50%; }
  100% { background-position: 200% 50%; }
}
@keyframes proto-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: .35; }
}
@keyframes proto-flicker {
  0%, 100% { opacity: 1; }
  42% { opacity: .82; }
  47% { opacity: 1; }
  52% { opacity: .9; }
  56% { opacity: 1; }
}

@media (prefers-reduced-motion: no-preference) {
  .proto-rise {
    animation: proto-rise .55s cubic-bezier(.16,1,.3,1) both;
    animation-delay: calc(var(--i, 0) * 45ms);
  }
  .proto-scan { animation: proto-scan 7s linear infinite; }
  .proto-drift { animation: proto-drift 22s ease-in-out infinite alternate; }
  .proto-shimmer {
    background-size: 200% 100%;
    animation: proto-shimmer 7s linear infinite;
  }
  .proto-pulse { animation: proto-pulse 1.6s ease-in-out infinite; }
  .proto-flicker { animation: proto-flicker 6s steps(2, end) infinite; }
}
`;