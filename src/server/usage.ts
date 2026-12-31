import "server-only";
import type { LanguageModelUsage, ProviderMetadata } from "ai";

export type Usage = { model: string; inputTokens: number; outputTokens: number; costUsd: number };

export const usageOf = (result: {
  response: { modelId: string };
  usage: LanguageModelUsage;
  providerMetadata: ProviderMetadata | undefined;
}): Usage => ({
  model: result.response.modelId,
  inputTokens: result.usage.inputTokens ?? 0,
  outputTokens: result.usage.outputTokens ?? 0,
  costUsd: Number(result.providerMetadata?.gateway?.cost ?? 0),
});

/** One scan can take several models. */
export const addUsage = (a: Usage, b: Usage): Usage => ({
  model: `${a.model}, ${b.model}`,
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  costUsd: a.costUsd + b.costUsd,
});
