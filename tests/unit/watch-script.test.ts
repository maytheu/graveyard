import { describe, expect, it } from "vitest";
import { disableWatchArgs, testInvocation } from "../../src/lib/sandbox/runner";

describe("disableWatchArgs", () => {
  it("turns jest --watchAll into a one-shot run", () => {
    expect(disableWatchArgs("jest --watchAll --config=jestconfig.json")).toEqual([
      "--watchAll=false",
    ]);
  });

  it("turns vitest watch into a one-shot run", () => {
    expect(disableWatchArgs("vitest --watch")).toEqual(["--run"]);
  });

  it("leaves a normal suite alone", () => {
    expect(disableWatchArgs("vitest run")).toEqual([]);
    expect(disableWatchArgs("jest --ci")).toEqual([]);
  });

  it("has no flags for an unknown runner", () => {
    expect(disableWatchArgs("mocha --watch")).toEqual([]);
  });

  it("handles a missing script", () => {
    expect(disableWatchArgs(undefined)).toEqual([]);
  });
});

describe("testInvocation", () => {
  it("passes extra args to npm behind --", () => {
    const inv = testInvocation("npm", ["--watchAll=false"]);
    expect(inv.args.slice(-3)).toEqual(["test", "--", "--watchAll=false"]);
  });

  it("passes extra args to yarn and pnpm after the script", () => {
    expect(testInvocation("yarn", ["--watchAll=false"]).args).toEqual([
      "run",
      "test",
      "--watchAll=false",
    ]);
    expect(testInvocation("pnpm", ["--run"]).args).toEqual(["run", "test", "--run"]);
  });

  it("keeps a plain test run unchanged", () => {
    expect(testInvocation("npm").args.slice(-1)).toEqual(["test"]);
  });
});
