/**
 * Redact known secrets from log output before persisting.
 * P9: sandbox command log never contains a value from the secret list.
 */

const SECRET_ENV_KEYS = [
  "OPENAI_API_KEY",
  "BEDROCK_SECRET_KEY",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_ACCESS_KEY_ID",
  "DATABASE_URL",
  "NPM_TOKEN",
];

function getSecrets(): string[] {
  const secrets: string[] = [];
  for (const key of SECRET_ENV_KEYS) {
    const val = process.env[key];
    if (val && val.length > 4) {
      secrets.push(val);
    }
  }
  return secrets;
}

const REDACTED = "[REDACTED]";

export function redactSecrets(text: string): string {
  let result = text;
  for (const secret of getSecrets()) {
    // Escape special regex chars in the secret
    const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escaped, "g"), REDACTED);
  }
  return result;
}
