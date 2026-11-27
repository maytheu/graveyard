import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { diffApiSurface } from "@/lib/autopsy/apiSurface";
import type { ApiSymbol } from "@/lib/types";

const symbolArb = fc.record({
  name: fc.stringMatching(/^[a-zA-Z_][a-zA-Z0-9_]{0,15}$/),
  kind: fc.constantFrom("FunctionDeclaration", "VariableDeclaration", "ClassDeclaration"),
  signature: fc.string({ minLength: 1, maxLength: 40 }),
});

// extractApiSurface dedupes on name|kind, so the model has to as well
const uniqueSymbols = (minLength: number, maxLength: number) =>
  fc.uniqueArray(symbolArb, {
    minLength,
    maxLength,
    selector: (s) => `${s.name}|${s.kind}`,
  });

// P6: API surface diff reports a change if and only if the symbol set differs
describe("P6 - API surface diff", () => {
  it("diff is empty when before and after are identical", () => {
    fc.assert(
      fc.property(uniqueSymbols(0, 10), (symbols) => {
        const { removed, added, changed } = diffApiSurface(symbols, symbols);
        expect(removed).toHaveLength(0);
        expect(added).toHaveLength(0);
        expect(changed).toHaveLength(0);
      }),
    );
  });

  it("removed export appears in diff.removed", () => {
    fc.assert(
      fc.property(uniqueSymbols(1, 8), fc.nat({ max: 7 }), (symbols, removeIdx) => {
        const idx = removeIdx % symbols.length;
        const after = symbols.filter((_, i) => i !== idx);
        const { removed } = diffApiSurface(symbols, after);
        expect(removed.some((s) => s.name === symbols[idx].name)).toBe(true);
      }),
    );
  });

  it("added export appears in diff.added", () => {
    const extra: ApiSymbol = {
      name: "newExport",
      kind: "FunctionDeclaration",
      signature: "function newExport()",
    };
    fc.assert(
      fc.property(uniqueSymbols(0, 8), (symbols) => {
        const before = symbols.filter(
          (s) => !(s.name === extra.name && s.kind === extra.kind),
        );
        const { added } = diffApiSurface(before, [...before, extra]);
        expect(added.some((s) => s.name === extra.name)).toBe(true);
      }),
    );
  });
});