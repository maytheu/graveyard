import { z } from "zod";
import path from "path";
import fs from "fs";
import { createHash } from "crypto";

export type LLMProvider = "bedrock" | "openai" | "mock" | "none";

export interface LLMRequest {
  prompt: string;
  schema?: z.ZodType;
  maxTokens?: number;
}

export interface LLMResponse<T = string> {
  content: T;
  tokensUsed: number;
}

export interface LLMAdapter {
  complete(req: LLMRequest): Promise<LLMResponse>;
  provider: LLMProvider;
}

// ── Mock provider ─────────────────────────────────────────────────────────────

class MockAdapter implements LLMAdapter {
  provider: LLMProvider = "mock";
  private fixturesDir: string;

  constructor() {
    this.fixturesDir = path.join(process.cwd(), "tests", "golden", "llm");
    fs.mkdirSync(this.fixturesDir, { recursive: true });
  }

  async complete(req: LLMRequest): Promise<LLMResponse> {
    const hash = createHash("sha256").update(req.prompt).digest("hex").substring(0, 16);
    const fixturePath = path.join(this.fixturesDir, `${hash}.json`);

    if (fs.existsSync(fixturePath)) {
      const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as { content: string; tokensUsed: number };
      return fixture;
    }

    // Generate a deterministic placeholder
    const response: LLMResponse = {
      content: `[Mock LLM response for prompt hash ${hash}]`,
      tokensUsed: 10,
    };
    fs.writeFileSync(fixturePath, JSON.stringify(response, null, 2));
    return response;
  }
}

// ── None provider ─────────────────────────────────────────────────────────────

class NoneAdapter implements LLMAdapter {
  provider: LLMProvider = "none";

  async complete(_req: LLMRequest): Promise<LLMResponse> {
    return { content: "", tokensUsed: 0 };
  }
}

// ── OpenAI-compatible provider ────────────────────────────────────────────────

class OpenAIAdapter implements LLMAdapter {
  provider: LLMProvider = "openai";
  private baseUrl: string;
  private apiKey: string;
  private model: string;

  constructor() {
    this.baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    this.apiKey = process.env.OPENAI_API_KEY ?? "";
    this.model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  }

  async complete(req: LLMRequest): Promise<LLMResponse> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [{ role: "user", content: req.prompt }],
        max_tokens: req.maxTokens ?? 1000,
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!res.ok) {
      return { content: "", tokensUsed: 0 };
    }

    const data = await res.json() as {
      choices: Array<{ message: { content: string } }>;
      usage: { total_tokens: number };
    };
    return {
      content: data.choices[0]?.message?.content ?? "",
      tokensUsed: data.usage?.total_tokens ?? 0,
    };
  }
}

// ── Factory ───────────────────────────────────────────────────────────────────

let _adapter: LLMAdapter | null = null;

export function getLLMAdapter(): LLMAdapter {
  if (_adapter) return _adapter;
  const provider = (process.env.LLM_PROVIDER ?? "none") as LLMProvider;
  switch (provider) {
    case "mock":
      _adapter = new MockAdapter();
      break;
    case "openai":
      _adapter = new OpenAIAdapter();
      break;
    case "none":
    default:
      _adapter = new NoneAdapter();
      break;
  }
  return _adapter;
}

/**
 * Generate rationale text for a plan step. Degrades gracefully.
 */
export async function generateRationale(
  stepType: string,
  evidence: string,
  existingRationale: string,
): Promise<{ rationale: string; tokensUsed: number }> {
  const adapter = getLLMAdapter();
  if (adapter.provider === "none") {
    return { rationale: existingRationale, tokensUsed: 0 };
  }

  const prompt = `You are a package resurrection assistant. Write a one-paragraph rationale (2-3 sentences, plain English, no markdown) for a ${stepType} step.
Evidence: ${evidence}
Existing rationale: ${existingRationale}
Write an improved rationale that is specific, concise, and cites the evidence.`;

  const response = await adapter.complete({ prompt, maxTokens: 200 });
  const rationale = response.content.trim() || existingRationale;
  return { rationale, tokensUsed: response.tokensUsed };
}
