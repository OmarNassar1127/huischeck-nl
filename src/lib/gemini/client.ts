import {
  GoogleGenAI,
  type GenerateContentResponse,
  type Schema,
} from "@google/genai";
import { GEMINI_MODEL } from "@/lib/constants";
import { getGeminiApiKey } from "@/lib/env";
import { ConfigError, describeError, UpstreamError } from "@/lib/errors";
import type { SourceRef } from "@/lib/types";

function client(): GoogleGenAI {
  return new GoogleGenAI({ apiKey: getGeminiApiKey() });
}

/**
 * Generate a JSON object matching `schema`. No tools — grounding and structured
 * output do not mix reliably, so anything needing both is split into two calls.
 */
export async function generateJson<T>(opts: {
  system: string;
  prompt: string;
  schema: Schema;
}): Promise<T> {
  // Text-only is just the multimodal call with no images — same request +
  // parse path, kept as one implementation.
  return generateJsonMultimodal<T>({ ...opts, images: [] });
}

/** A single inline image to send alongside the prompt (base64 + MIME type). */
export interface InlineImage {
  /** Base64-encoded image bytes. */
  data: string;
  /** IANA MIME type, e.g. "image/jpeg". */
  mimeType: string;
}

/**
 * Like generateJson, but multimodal: the prompt text plus inline image parts in
 * ONE structured (no-tools) call. Same no-grounding rule — tools and
 * responseSchema do not mix reliably. With an empty `images` array it behaves
 * exactly like generateJson (text only).
 */
export async function generateJsonMultimodal<T>(opts: {
  system: string;
  prompt: string;
  images: InlineImage[];
  schema: Schema;
}): Promise<T> {
  const parts = [
    { text: opts.prompt },
    ...opts.images.map((img) => ({
      inlineData: { data: img.data, mimeType: img.mimeType },
    })),
  ];

  let text: string | undefined;
  try {
    const response = await client().models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction: opts.system,
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: opts.schema,
      },
    });
    text = response.text;
  } catch (err) {
    if (err instanceof ConfigError) throw err;
    throw new UpstreamError(
      "gemini",
      `multimodal generateContent failed: ${describeError(err)}`,
    );
  }

  if (!text || !text.trim()) {
    throw new UpstreamError("gemini", "Gemini returned an empty response.");
  }
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new UpstreamError(
      "gemini",
      `Gemini returned invalid JSON: ${describeError(err)}`,
    );
  }
}

export interface GroundedResult {
  text: string;
  sources: SourceRef[];
}

/**
 * Generate text grounded with Google Search + URL context. Plain text only —
 * no responseSchema (that combination truncates on Gemini 3).
 */
export async function generateGrounded(opts: {
  system: string;
  prompt: string;
}): Promise<GroundedResult> {
  try {
    const response = await client().models.generateContent({
      model: GEMINI_MODEL,
      contents: opts.prompt,
      config: {
        systemInstruction: opts.system,
        temperature: 0.2,
        tools: [{ googleSearch: {} }, { urlContext: {} }],
      },
    });
    return {
      text: response.text ?? "",
      sources: extractSources(response),
    };
  } catch (err) {
    if (err instanceof ConfigError) throw err;
    throw new UpstreamError(
      "gemini",
      `grounded generateContent failed: ${describeError(err)}`,
    );
  }
}

function extractSources(response: GenerateContentResponse): SourceRef[] {
  const chunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const out: SourceRef[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      out.push({ title: chunk.web?.title ?? uri, uri });
    }
  }
  return out;
}
