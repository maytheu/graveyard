import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { redactSecrets } from "@/lib/sandbox/redact";

// P9: Sandbox command log never contains a value from the secret list
describe("P9 — Redact never leaks secrets", () => {
  it("redacted output does not contain the secret value", () => {
    // Set a fake secret in env
    const fakeSecret = "super-secret-token-xyz-12345";
    process.env.OPENAI_API_KEY = fakeSecret;

    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 100 }),
        (prefix) => {
          const input = `${prefix}${fakeSecret}suffix`;
          const redacted = redactSecrets(input);
          expect(redacted).not.toContain(fakeSecret);
        },
      ),
    );

    delete process.env.OPENAI_API_KEY;
  });

  it("redacted output still contains non-secret content", () => {
    process.env.OPENAI_API_KEY = "my-secret-key-abc";

    const input = "npm install my-package --no-scripts";
    const redacted = redactSecrets(input);
    expect(redacted).toBe(input); // No secret in this string

    delete process.env.OPENAI_API_KEY;
  });
});
