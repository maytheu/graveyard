import { describe, it, expect } from "vitest";
import {
  installInvocation,
  testInvocation,
  devDependencyInvocation,
} from "@/lib/sandbox/runner";

const bin = (name: "yarn" | "pnpm") =>
  process.platform === "win32" ? `${name}.cmd` : name;

describe("package manager invocations", () => {
  it("npm install disables scripts and audit", () => {
    const inv = installInvocation("npm");
    const invoked = [inv.command, ...inv.args].join(" ");
    expect(invoked).toMatch(/npm/);
    expect(inv.args).toEqual(
      expect.arrayContaining(["--ignore-scripts", "--no-audit", "--legacy-peer-deps"]),
    );
  });

  it("yarn install is non-interactive with scripts disabled", () => {
    const inv = installInvocation("yarn");
    expect(inv.command).toBe(bin("yarn"));
    expect(inv.args).toEqual([
      "install",
      "--ignore-scripts",
      "--non-interactive",
      "--no-progress",
    ]);
  });

  it("pnpm install lets the lockfile update after a bump", () => {
    const inv = installInvocation("pnpm");
    expect(inv.command).toBe(bin("pnpm"));
    expect(inv.args).toEqual([
      "install",
      "--ignore-workspace",
      "--ignore-scripts",
      "--no-frozen-lockfile",
    ]);
  });

  it("test commands use each manager's runner", () => {
    expect(testInvocation("npm").args).toContain("test");
    expect(testInvocation("yarn").args).toEqual(["run", "test"]);
    expect(testInvocation("pnpm").args).toEqual(["run", "test"]);
  });

  it("dev dependency commands add the runner without executing scripts", () => {
    expect(devDependencyInvocation("npm", "vitest@^3").args).toEqual(
      expect.arrayContaining(["install", "--save-dev", "--ignore-scripts", "vitest@^3"]),
    );
    expect(devDependencyInvocation("yarn", "vitest@^3").args).toEqual([
      "add",
      "--dev",
      "--ignore-scripts",
      "vitest@^3",
    ]);
    expect(devDependencyInvocation("pnpm", "vitest@^3").args).toEqual([
      "install",
      "--ignore-workspace",
      "--save-dev",
      "--ignore-scripts",
      "vitest@^3",
    ]);
  });
});
