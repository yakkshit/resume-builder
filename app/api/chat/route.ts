import { GoogleGenerativeAI } from "@google/generative-ai"
import { InferenceClient } from "@huggingface/inference"
import { GoogleGenAI } from "@google/genai"
import { createUIMessageStream, createUIMessageStreamResponse, generateId } from 'ai'
import mime from "mime"
import { NextResponse, type NextRequest } from "next/server"

export const runtime = 'nodejs';
import { DEFAULT_CHAT_MODEL, getDefaultModel, PROVIDER_CONFIG, resolveProvider, resolveModelAlias, HOSTED_PROVIDER_ENABLED } from "@/lib/chat-models"
import { getClientIp, rateLimit, rateLimitResponse, RATE_LIMIT_PRESETS } from "@/lib/security/rate-limiter"
import { performWebSearch, type WebSearchResponse } from "@/lib/web-search"
import { resilientScrape, type ScraperExecutionPlan } from "@/lib/scrapers/resilient-scraper"
import { extractKnowledgeGraph } from "@/lib/graph-rag/extractor"
import { executeNeo4jGraphRag } from "@/lib/graph-rag/neo4j-client"
import type { GraphRagQueryResult, Neo4jConfig } from "@/lib/graph-rag/types"
import { executeLangChainVectorRag } from "@/lib/vector-rag/langchain-rag"
import type { VectorRagQueryResult } from "@/lib/vector-rag/types"
import { getTemplateCapacityCheatSheetMarkdown, RESUME_TEMPLATE_LIMITS } from "@/lib/resume-template-limits"
import { getDoc, doc } from "firebase/firestore"
import { db, getFirebaseFirestore } from "@/lib/firebase"
import { decryptVault, loadFromFirebaseVault } from "@/lib/firebase/vault-storage"
import { detectJobDescription, runInstantJdMatch } from "@/lib/classifier/job-detection"

/** Extract text from message (supports v4 content and v5 parts) */
const getMsgText = (m: { content?: string; parts?: Array<{ type: string; text?: string }> }) =>
  m.parts?.filter((p): p is { type: "text"; text: string } => p.type === "text").map((p) => p.text).join("") ?? m.content ?? ""

const MAX_CONTEXT_TEXT_CHARS = 12_000
const MAX_MEMORY_CONTEXT_CHARS = 10_000
const MAX_RETRIEVAL_CONTEXT_CHARS = 12_000
const MAX_PROFILE_JSON_CHARS = 16_000

function clipForPrompt(value: string | undefined, maxChars: number): string {
  const text = (value ?? "").trim()
  if (!text) return ""
  return text.length > maxChars ? `${text.slice(0, maxChars)}\n…[truncated]` : text
}

/** Helper: stream text chunks to AI SDK v5 UIMessage format. Pass originalMessages so useChat can display the response. */
function streamTextToResponse(
  produce: (write: (text: string) => void) => Promise<void>,
  originalMessages?: unknown[],
  providerName: string = "google",
): Response {
  const textId = generateId()
  const stream = createUIMessageStream({
    originalMessages: (originalMessages ?? []) as Parameters<typeof createUIMessageStream>[0]["originalMessages"],
    execute: async ({ writer }) => {
      writer.write({ type: "text-start", id: textId })
      try {
        await produce((text) => { if (text) writer.write({ type: "text-delta", id: textId, delta: text }) })
        writer.write({ type: "text-end", id: textId })
      } catch (err: any) {
        console.error("Error streaming from provider:", err)
        const isKeyError =
          err?.statusCode === 400 ||
          err?.status === 400 ||
          err?.status === 401 ||
          err?.statusCode === 401 ||
          err?.message?.includes("API key not valid") ||
          err?.message?.includes("API_KEY_INVALID") ||
          err?.message?.includes("invalid_api_key") ||
          err?.message?.includes("Incorrect API key")

        const isNetworkError =
          err?.name === "TypeError" ||
          err?.message?.includes("fetch failed") ||
          err?.message?.includes("ENOTFOUND") ||
          err?.message?.includes("ECONNREFUSED") ||
          err?.message?.includes("ETIMEDOUT") ||
          (!err?.status && !err?.statusCode)

        if (isKeyError) {
          writer.write({
            type: "error",
            error: {
              code: "INVALID_API_KEY",
              message: "Your API key is invalid or expired. Please update it in Settings → API Keys.",
              provider: providerName,
              action: "settings/api-keys",
            },
          } as any)
        } else if (isNetworkError) {
          writer.write({
            type: "error",
            error: {
              code: "PROVIDER_UNREACHABLE",
              message: `The AI provider (${providerName}) is currently unreachable.`,
              provider: providerName,
              action: "settings/api-keys",
            },
          } as any)
        } else {
          writer.write({
            type: "error",
            error: {
              code: "STREAM_ERROR",
              message: "Failed to generate response. Please try again.",
              details: process.env.NODE_ENV === "development" ? err?.message : undefined,
            },
          } as any)
        }
      }
    },
  })
  return createUIMessageStreamResponse({ stream })
}

import { writeFile } from "fs"

// Allow streaming responses up to 60 seconds
export const maxDuration = 300
export const dynamic = 'force-dynamic'

// Define available models with their providers and configurations (aligned with UI selector)
const AVAILABLE_MODELS: Record<string, { provider: string; modelId: string; apiKey?: string }> = {
  // Specialized
  "lingo-ai": { provider: "lingo-ai", modelId: "resume-model-v1" },

  // Google Gemini — core chat / multimodal models
  "gemini-4-argon": { provider: "google", modelId: "gemini-4-argon" },
  "gemini-3.8-flash": { provider: "google", modelId: "gemini-3.8-flash" },
  "gemini-3.7-flash": { provider: "google", modelId: "gemini-3.7-flash" },
  "gemini-3.7-pro": { provider: "google", modelId: "gemini-3.7-pro" },
  "gemini-3.6-flash": { provider: "google", modelId: "gemini-3.6-flash" },
  "gemini-3.5-flash": { provider: "google", modelId: "gemini-3.5-flash" },
  "gemini-3.5-flash-lite": { provider: "google", modelId: "gemini-3.5-flash-lite" },
  "gemini-3.1-pro-preview": { provider: "google", modelId: "gemini-3.1-pro-preview" },
  "gemini-3.1-flash-image-preview": { provider: "google", modelId: "gemini-3.1-flash-image-preview" },
  "gemini-3.1-flash-lite-preview": { provider: "google", modelId: "gemini-3.1-flash-lite-preview" },
  "gemini-3-pro-preview": { provider: "google", modelId: "gemini-3-pro-preview" },
  "gemini-3-pro-image-preview": { provider: "google", modelId: "gemini-3-pro-image-preview" },
  "gemini-3-flash-preview": { provider: "google", modelId: "gemini-3-flash-preview" },
  "gemini-2.5-pro": { provider: "google", modelId: "gemini-2.5-pro" },
  "gemini-2.5-flash": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.5-flash-lite": { provider: "google", modelId: "gemini-2.5-flash-lite" },
  "gemini-2.5-flash-lite-preview-06-17": { provider: "google", modelId: "gemini-2.5-flash-lite" },
  "gemini-2.5-flash-preview-09-2025": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.5-flash-image": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.5-flash-live": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.5-flash-native-audio-preview-12-2025": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.5-flash-native-audio-preview-09-2025": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.5-flash-preview-tts": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.5-pro-preview-tts": { provider: "google", modelId: "gemini-2.5-pro" },
  "gemini-2.0-flash-exp": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.0-flash": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.0-flash-001": { provider: "google", modelId: "gemini-2.5-flash" },
  "gemini-2.0-flash-lite": { provider: "google", modelId: "gemini-2.5-flash-lite" },
  "gemini-2.0-flash-lite-001": { provider: "google", modelId: "gemini-2.5-flash-lite" },
  "gemini-2.0-pro": { provider: "google", modelId: "gemini-2.5-pro" },
  "gemini-1.5-pro": { provider: "google", modelId: "gemini-1.5-pro" },
  "gemini-1.5-flash": { provider: "google", modelId: "gemini-1.5-flash" },
  "gemini-nano-banana-2.1": { provider: "google", modelId: "gemini-2.5-flash" },

  // Google Vertex
  "vertex/gemini-4-argon": { provider: "google", modelId: "gemini-4-argon" },
  "vertex/gemini-3.8-flash": { provider: "google", modelId: "gemini-3.8-flash" },
  "vertex/gemini-3.1-pro-preview": { provider: "google", modelId: "gemini-3.1-pro-preview" },
  "vertex/gemini-3-pro-preview": { provider: "google", modelId: "gemini-3-pro-preview" },
  "vertex/gemini-2.5-pro": { provider: "google", modelId: "gemini-2.5-pro" },
  "vertex/gemini-2.5-flash": { provider: "google", modelId: "gemini-2.5-flash" },

  // OpenAI
  "gpt-6-astra": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-6.1-sol": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-6-luna": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-6-sol": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.6": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.6-luna": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.6-sol": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.6-terra": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.5": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.4-mini": { provider: "openai", modelId: "gpt-4o-mini", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.4-nano": { provider: "openai", modelId: "gpt-4o-mini", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.2-pro": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.2": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.2-instant": { provider: "openai", modelId: "gpt-4o-mini", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.1": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.1-codex": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.3-codex": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5.3-codex-spark": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-5-mini": { provider: "openai", modelId: "gpt-4o-mini", apiKey: process.env.OPENAI_API_KEY },
  "gpt-4.1": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-4.1-mini": { provider: "openai", modelId: "gpt-4o-mini", apiKey: process.env.OPENAI_API_KEY },
  "gpt-4o": { provider: "openai", modelId: "gpt-4o", apiKey: process.env.OPENAI_API_KEY },
  "gpt-4o-mini": { provider: "openai", modelId: "gpt-4o-mini", apiKey: process.env.OPENAI_API_KEY },
  "o3-mini": { provider: "openai", modelId: "o3-mini", apiKey: process.env.OPENAI_API_KEY },
  "o1": { provider: "openai", modelId: "o1", apiKey: process.env.OPENAI_API_KEY },
  "gpt-4-turbo": { provider: "openai", modelId: "gpt-4-turbo", apiKey: process.env.OPENAI_API_KEY },
  "gpt-4": { provider: "openai", modelId: "gpt-4-turbo", apiKey: process.env.OPENAI_API_KEY },
  "gpt-3.5-turbo": { provider: "openai", modelId: "gpt-3.5-turbo", apiKey: process.env.OPENAI_API_KEY },

  // Anthropic Claude
  "claude-opus-5-5": { provider: "anthropic", modelId: "claude-3-7-sonnet-20250219", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-sonnet-5-5": { provider: "anthropic", modelId: "claude-3-7-sonnet-20250219", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-sonnet-5": { provider: "anthropic", modelId: "claude-3-7-sonnet-20250219", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-haiku-5-5": { provider: "anthropic", modelId: "claude-3-5-haiku-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-fable-5-1": { provider: "anthropic", modelId: "claude-3-7-sonnet-20250219", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-fable-5": { provider: "anthropic", modelId: "claude-3-7-sonnet-20250219", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-opus-4.8": { provider: "anthropic", modelId: "claude-3-7-sonnet-20250219", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-opus-4.7": { provider: "anthropic", modelId: "claude-3-7-sonnet-20250219", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-opus-4.6": { provider: "anthropic", modelId: "claude-3-5-sonnet-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-opus-4.5": { provider: "anthropic", modelId: "claude-3-5-sonnet-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-opus-4.1": { provider: "anthropic", modelId: "claude-3-5-sonnet-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-sonnet-4.6": { provider: "anthropic", modelId: "claude-3-7-sonnet-20250219", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-sonnet-4.5": { provider: "anthropic", modelId: "claude-3-5-sonnet-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-sonnet-4.0": { provider: "anthropic", modelId: "claude-3-5-sonnet-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-haiku-4.5": { provider: "anthropic", modelId: "claude-3-5-haiku-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-3-7-sonnet": { provider: "anthropic", modelId: "claude-3-7-sonnet-20250219", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-3-5-sonnet": { provider: "anthropic", modelId: "claude-3-5-sonnet-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-3-5-haiku": { provider: "anthropic", modelId: "claude-3-5-haiku-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-3-opus": { provider: "anthropic", modelId: "claude-3-opus-20240229", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-3-sonnet": { provider: "anthropic", modelId: "claude-3-5-sonnet-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-3-haiku": { provider: "anthropic", modelId: "claude-3-5-haiku-20241022", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-2.1": { provider: "anthropic", modelId: "claude-2.1", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-2.0": { provider: "anthropic", modelId: "claude-2.0", apiKey: process.env.ANTHROPIC_API_KEY },
  "claude-instant-1.2": { provider: "anthropic", modelId: "claude-instant-1.2", apiKey: process.env.ANTHROPIC_API_KEY },

  // xAI Grok
  "grok-4.6": { provider: "xai", modelId: "grok-2-latest", apiKey: process.env.XAI_API_KEY },
  "grok-4.5": { provider: "xai", modelId: "grok-2-latest", apiKey: process.env.XAI_API_KEY },
  "grok-4-fast-reasoning": { provider: "xai", modelId: "grok-2-mini", apiKey: process.env.XAI_API_KEY },
  "grok-4": { provider: "xai", modelId: "grok-2-latest", apiKey: process.env.XAI_API_KEY },
  "grok-3": { provider: "xai", modelId: "grok-2-latest", apiKey: process.env.XAI_API_KEY },
  "grok-3-mini": { provider: "xai", modelId: "grok-2-mini", apiKey: process.env.XAI_API_KEY },

  // DeepSeek
  "deepseek-v4-flash-vision-exp": { provider: "deepseek", modelId: "deepseek-chat", apiKey: process.env.DEEPSEEK_API_KEY },
  "deepseek-v4-flash": { provider: "deepseek", modelId: "deepseek-chat", apiKey: process.env.DEEPSEEK_API_KEY },
  "deepseek-v4-pro": { provider: "deepseek", modelId: "deepseek-reasoner", apiKey: process.env.DEEPSEEK_API_KEY },
  "deepseek-chat": { provider: "deepseek", modelId: "deepseek-chat", apiKey: process.env.DEEPSEEK_API_KEY },
  "deepseek-reasoner": { provider: "deepseek", modelId: "deepseek-reasoner", apiKey: process.env.DEEPSEEK_API_KEY },
  "deepseek-coder": { provider: "deepseek", modelId: "deepseek-chat", apiKey: process.env.DEEPSEEK_API_KEY },
  "deepseek-coder-v2": { provider: "deepseek", modelId: "deepseek-chat", apiKey: process.env.DEEPSEEK_API_KEY },
  "deepseek-coder-v2-lite": { provider: "deepseek", modelId: "deepseek-chat", apiKey: process.env.DEEPSEEK_API_KEY },

  // Moonshot AI / Kimi
  "kimi-k3": { provider: "moonshotai", modelId: "moonshot-v1-32k", apiKey: process.env.MOONSHOT_API_KEY },
  "kimi-k2.7-code": { provider: "moonshotai", modelId: "moonshot-v1-32k", apiKey: process.env.MOONSHOT_API_KEY },
  "kimi-k2.6": { provider: "moonshotai", modelId: "moonshot-v1-8k", apiKey: process.env.MOONSHOT_API_KEY },

  // Groq
  "meta-llama/llama-4-scout-17b-16e-instruct": { provider: "groq", modelId: "llama-3.3-70b-versatile", apiKey: process.env.GROQ_API_KEY },
  "llama-3.1-8b-instant": { provider: "groq", modelId: "llama-3.1-8b-instant", apiKey: process.env.GROQ_API_KEY },
  "llama-3.1-70b-versatile": { provider: "groq", modelId: "llama-3.1-70b-versatile", apiKey: process.env.GROQ_API_KEY },
  "llama-3.3-70b-versatile": { provider: "groq", modelId: "llama-3.3-70b-versatile", apiKey: process.env.GROQ_API_KEY },
  "deepseek-r1-distill-llama-70b": { provider: "groq", modelId: "deepseek-r1-distill-llama-70b", apiKey: process.env.GROQ_API_KEY },
  "qwen-qwq-32b": { provider: "groq", modelId: "qwen-2.5-32b", apiKey: process.env.GROQ_API_KEY },
  "openai/gpt-oss-120b": { provider: "groq", modelId: "llama-3.3-70b-versatile", apiKey: process.env.GROQ_API_KEY },
  "gemma-4-31b": { provider: "groq", modelId: "gemma2-9b-it", apiKey: process.env.GROQ_API_KEY },
  "mixtral-8x7b-32768": { provider: "groq", modelId: "mixtral-8x7b-32768", apiKey: process.env.GROQ_API_KEY },
  "gemma2-9b-it": { provider: "groq", modelId: "gemma2-9b-it", apiKey: process.env.GROQ_API_KEY },
  "llama-3.1-8b": { provider: "groq", modelId: "llama-3.1-8b-instant", apiKey: process.env.GROQ_API_KEY },
  "llama-3.1-70b": { provider: "groq", modelId: "llama-3.1-70b-versatile", apiKey: process.env.GROQ_API_KEY },
  "llama-3.3-70b": { provider: "groq", modelId: "llama-3.3-70b-versatile", apiKey: process.env.GROQ_API_KEY },
  "llama3-70b-8192": { provider: "groq", modelId: "llama3-70b-8192", apiKey: process.env.GROQ_API_KEY },

  // Mistral (3.x + mini/magistral/devstral)
  "pixtral-large-latest": { provider: "mistral", modelId: "pixtral-large-latest", apiKey: process.env.MISTRAL_API_KEY },
  "mistral-large-3": { provider: "mistral", modelId: "mistral-large-latest", apiKey: process.env.MISTRAL_API_KEY },
  "mistral-medium-3.1": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "mistral-small-3.2": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "mistral-medium-3": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "mistral-small-3.1": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "ministral-3-14b": { provider: "mistral", modelId: "ministral-8b-latest", apiKey: process.env.MISTRAL_API_KEY },
  "ministral-3-8b": { provider: "mistral", modelId: "ministral-8b-latest", apiKey: process.env.MISTRAL_API_KEY },
  "ministral-3-3b": { provider: "mistral", modelId: "ministral-3b-latest", apiKey: process.env.MISTRAL_API_KEY },
  "magistral-medium-2506": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "magistral-small-2506": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "magistral-medium-1.2": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "magistral-small-1.2": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "devstral-2": { provider: "mistral", modelId: "mistral-large-latest", apiKey: process.env.MISTRAL_API_KEY },
  "devstral-medium-1.0": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "devstral-small-2": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "mistral-large-latest": { provider: "mistral", modelId: "mistral-large-latest", apiKey: process.env.MISTRAL_API_KEY },
  "mistral-medium-latest": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "mistral-small-latest": { provider: "mistral", modelId: "mistral-small-latest", apiKey: process.env.MISTRAL_API_KEY },
  "ministral-8b-latest": { provider: "mistral", modelId: "ministral-8b-latest", apiKey: process.env.MISTRAL_API_KEY },
  "ministral-3b-latest": { provider: "mistral", modelId: "ministral-3b-latest", apiKey: process.env.MISTRAL_API_KEY },
  "codestral-latest": { provider: "mistral", modelId: "codestral-latest", apiKey: process.env.MISTRAL_API_KEY },
  "open-mistral-7b": { provider: "mistral", modelId: "open-mistral-7b", apiKey: process.env.MISTRAL_API_KEY },
  "mistral-7b-instruct": { provider: "mistral", modelId: "open-mistral-7b", apiKey: process.env.MISTRAL_API_KEY },

  // Together.ai
  "meta-llama/llama-3.1-8b-instruct": { provider: "together", modelId: "meta-llama/Llama-3.1-8B-Instruct-Turbo", apiKey: process.env.TOGETHER_API_KEY },
  "meta-llama/llama-3.1-70b-instruct": { provider: "together", modelId: "meta-llama/Llama-3.1-70B-Instruct-Turbo", apiKey: process.env.TOGETHER_API_KEY },
  "meta-llama/llama-3.3-70b-instruct": { provider: "together", modelId: "meta-llama/Llama-3.3-70B-Instruct-Turbo", apiKey: process.env.TOGETHER_API_KEY },

  // Cohere
  "command-a-03-2025": { provider: "cohere", modelId: "command-r-plus", apiKey: process.env.COHERE_API_KEY },
  "command-a-reasoning-08-2025": { provider: "cohere", modelId: "command-r-plus", apiKey: process.env.COHERE_API_KEY },
  "command-r-plus": { provider: "cohere", modelId: "command-r-plus", apiKey: process.env.COHERE_API_KEY },
  "command-r": { provider: "cohere", modelId: "command-r", apiKey: process.env.COHERE_API_KEY },
  "command-light": { provider: "cohere", modelId: "command-light", apiKey: process.env.COHERE_API_KEY },

  // Alibaba / DeepInfra
  "qwen3-max": { provider: "openai-like", modelId: "qwen-max", apiKey: process.env.DASHSCOPE_API_KEY },
  "qwen-plus": { provider: "openai-like", modelId: "qwen-plus", apiKey: process.env.DASHSCOPE_API_KEY },

  // Perplexity
  "llama-3.1-sonar-large-128k-online": { provider: "perplexity", modelId: "llama-3.1-sonar-large-128k-online", apiKey: process.env.PERPLEXITY_API_KEY },
  "llama-3.1-8b-instruct": { provider: "perplexity", modelId: "llama-3.1-sonar-small-128k-online", apiKey: process.env.PERPLEXITY_API_KEY },
  "llama-3.1-70b-instruct": { provider: "perplexity", modelId: "llama-3.1-sonar-large-128k-online", apiKey: process.env.PERPLEXITY_API_KEY },
  "mixtral-8x7b-instruct": { provider: "perplexity", modelId: "mixtral-8x7b-instruct", apiKey: process.env.PERPLEXITY_API_KEY },

  // Fireworks
  "fireworks-llama-3.1-8b-instruct": { provider: "fireworks", modelId: "accounts/fireworks/models/llama-v3p1-8b-instruct", apiKey: process.env.FIREWORKS_API_KEY },
  "fireworks-llama-3.1-70b-instruct": { provider: "fireworks", modelId: "accounts/fireworks/models/llama-v3p1-70b-instruct", apiKey: process.env.FIREWORKS_API_KEY },
  "fireworks-mixtral-8x7b-instruct": { provider: "fireworks", modelId: "accounts/fireworks/models/mixtral-8x7b-instruct", apiKey: process.env.FIREWORKS_API_KEY },

  // Hugging Face
  "huggingface-endpoint": { provider: "huggingface", modelId: "endpoint", apiKey: process.env.HUGGINGFACE_API_KEY },
  "huggingface-model": { provider: "huggingface", modelId: "model", apiKey: process.env.HUGGINGFACE_API_KEY },
  "huggingface-streaming": { provider: "huggingface", modelId: "streaming", apiKey: process.env.HUGGINGFACE_API_KEY },
  "huggingface-provider": { provider: "huggingface", modelId: "provider", apiKey: process.env.HUGGINGFACE_API_KEY },

  // CedzLabs Hosted
  "cedz-hr-qwen": { provider: "cedzlabs-hosted", modelId: "cedz-hr-qwen", apiKey: process.env.CEDZ_LLM_API },

  // Local / Custom
  "local-custom": { provider: "local", modelId: "local-custom" },
  "ollama-local": { provider: "ollama", modelId: "ollama" },
  "lmstudio-local": { provider: "lmstudio", modelId: "lmstudio" },
  "openai-like-local": { provider: "openai-like", modelId: "openai-like" },
}

/** Cedz / Ollama-style UI models (not in AVAILABLE_MODELS). */
const CEDZ_UI_MODELS: Record<string, { provider: string; modelId: string; apiKey?: string }> = {
  "cedz-qwen3-8b": { provider: "cedz", modelId: "qwen3:8b" },
  "cedz-llama3-8b": { provider: "cedz", modelId: "llama3:8b" },
  "cedz-custom": { provider: "cedz", modelId: "custom" },
}

/**
 * Full routing table: all server-supported model ids + Cedz + career chat sidebar ids
 * (components/chat/chat-store.tsx) that are not spelled the same as AVAILABLE_MODELS keys.
 * Previously a short duplicate list omitted gemini-2.5-flash etc. → 400 Invalid model.
 */
const HF_STREAMING = { provider: "huggingface" as const, modelId: "streaming" as const, apiKey: process.env.HUGGINGFACE_API_KEY }
const AVAILABLE_MAP: Record<string, { provider: string; modelId: string; apiKey?: string }> = {
  ...AVAILABLE_MODELS,
  ...CEDZ_UI_MODELS,
  // Career chat: Hub-style ids → HF streaming (customModel carries hub id from client)
  "meta-llama/Llama-3.1-8B-Instruct": HF_STREAMING,
  "deepseek-ai/DeepSeek-V3-0324": HF_STREAMING,
  "Qwen/Qwen2.5-72B-Instruct": HF_STREAMING,
  "hf-custom-hub-aisdk": HF_STREAMING,
  "openai-compatible-aisdk": { provider: "openai-like", modelId: "openai-compatible", apiKey: undefined },
}

/** Same Hub id as chat-store / HF UI, different casing than Together.ai entry; map retired Gemini slugs to 2.5 flash */
const MODEL_ID_ALIASES: Record<string, string> = {
  "meta-llama/llama-3.1-8b-instruct": "meta-llama/Llama-3.1-8B-Instruct",
  "gemini-1.5-pro": "gemini-2.5-flash",
  "gemini-1.5-flash": "gemini-2.5-flash",
  "gemini-2.0-flash": "gemini-2.5-flash",
  "gemini-2.0-flash-001": "gemini-2.5-flash",
  "gemini-2.0-flash-exp": "gemini-2.5-flash",
  "gemini-2.0-pro": "gemini-2.5-flash",
  "gemini-2.0-pro-exp-02-05": "gemini-2.5-flash",
  "gemini-2.0-flash-lite-001": "gemini-2.5-flash-lite",
  "gemini-2.5-flash-preview-09-2025": "gemini-2.5-flash",
  "gemini-2.5-flash-lite-preview-09-2025": "gemini-2.5-flash-lite",
}

// Default model if none specified (efficient for resume/cover letter)
const DEFAULT_MODEL = DEFAULT_CHAT_MODEL

function resolveModelRouting(model: unknown): { id: string; config: { provider: string; modelId: string; apiKey?: string } } {
  const fallback = AVAILABLE_MAP[DEFAULT_MODEL] ? DEFAULT_MODEL : "gemini-2.5-flash"
  const raw = typeof model === "string" ? model.trim() : ""
  const tryDirect = (id: string) => {
    const c = AVAILABLE_MAP[id]
    return c ? { id, config: c } : null
  }
  if (raw) {
    const direct = tryDirect(raw) ?? tryDirect(MODEL_ID_ALIASES[raw] ?? MODEL_ID_ALIASES[raw.toLowerCase()] ?? "")
    if (direct) return direct
    const lower = raw.toLowerCase()
    for (const key of Object.keys(AVAILABLE_MAP)) {
      if (key.toLowerCase() === lower) return { id: key, config: AVAILABLE_MAP[key] }
    }
  }
  return { id: fallback, config: AVAILABLE_MAP[fallback] }
}

// Mock response for when API quota is exceeded
const MOCK_RESPONSES = [
  "I'm sorry, but I can't process your request right now due to API quota limitations. Here are some general resume tips:\n\n1. Tailor your resume to each job application\n2. Use action verbs and quantify achievements\n3. Keep it concise and focused on relevant experience\n4. Proofread carefully for errors\n5. Include keywords from the job description",
  "Due to high demand, I can't access the AI service right now. Consider these resume improvements:\n\n- Make your summary more impactful by focusing on your unique value proposition\n- Ensure your skills section highlights both technical and soft skills relevant to the position\n- For each work experience, focus on achievements rather than just responsibilities",
]

function cleanKey(val?: unknown): string | undefined {
  if (typeof val !== "string") return undefined
  const trimmed = val.trim()
  if (!trimmed) return undefined
  if (
    trimmed.startsWith("your_") ||
    trimmed.startsWith("YOUR_") ||
    trimmed.includes("your_api_key") ||
    trimmed === "placeholder" ||
    trimmed === "TODO" ||
    trimmed === "undefined" ||
    trimmed === "null"
  ) {
    return undefined
  }
  return trimmed
}

function getErrorText(err: unknown): string {
  if (!err) return ""
  if (typeof err === "string") return err.toLowerCase()
  const obj = err as Record<string, any>
  let text = ""
  if (typeof obj.message === "string") text += " " + obj.message
  if (typeof obj.status === "string" || typeof obj.status === "number") text += " " + obj.status
  if (typeof obj.statusCode === "string" || typeof obj.statusCode === "number") text += " " + obj.statusCode
  if (typeof obj.code === "string" || typeof obj.code === "number") text += " " + obj.code
  try {
    text += " " + JSON.stringify(err)
  } catch {}
  return text.toLowerCase()
}

function isDemandError(err: unknown): boolean {
  if (!err) return false
  const text = getErrorText(err)
  return (
    text.includes("503") ||
    text.includes("high demand") ||
    text.includes("unavailable") ||
    text.includes("overloaded") ||
    text.includes("service unavailable") ||
    text.includes("spikes in demand") ||
    text.includes("try again later")
  )
}

function isQuotaOrCapacityError(err: unknown): boolean {
  if (!err) return false
  const text = getErrorText(err)
  return (
    text.includes("429") ||
    text.includes("503") ||
    text.includes("quota") ||
    text.includes("resource_exhausted") ||
    text.includes("rate limit") ||
    text.includes("rate-limit") ||
    text.includes("high demand") ||
    text.includes("unavailable") ||
    text.includes("overloaded") ||
    text.includes("service unavailable") ||
    text.includes("spikes in demand") ||
    text.includes("too many requests") ||
    text.includes("try again later")
  )
}

function isModelNotFoundError(err: unknown): boolean {
  if (!err) return false
  const text = getErrorText(err)
  return (
    text.includes("404") ||
    text.includes("not_found") ||
    text.includes("not found") ||
    text.includes("no longer available") ||
    text.includes("is not found for api version") ||
    text.includes("is not supported") ||
    text.includes("model not found")
  )
}

const GEMINI_FALLBACK_CANDIDATES = [
  "gemini-2.5-flash",
  "gemini-3.8-flash",
  "gemini-1.5-flash",
  "gemini-2.5-pro",
]

// Update the POST function to handle attachedData (no app-level API key required; users provide provider keys in UI)
export async function POST(req: NextRequest) {
  // Server-side rate limiting check
  const clientIp = getClientIp(req);
  const isTest = process.env.NODE_ENV === "test";
  const limit = isTest ? 1000 : RATE_LIMIT_PRESETS.chat.limit;
  const limitCheck = rateLimit(`chat:${clientIp}`, limit, RATE_LIMIT_PRESETS.chat.windowMs);
  if (!limitCheck.success) {
    return rateLimitResponse(limitCheck, "Rate limit exceeded. Please wait a moment before sending more messages.");
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON", message: "Request body must be valid JSON." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    })
  }

  const {
    messages,
    resumeData,
    resumeLatex,
    coverLetterLatex,
    aiMode,
    model,
    apiKey,
    attachedData,
    attachedFiles,
    contextText,
    customModel,
    customEndpoint,
    customHeaders,
    customAuth,
    chatGlobalProfile,
    memoryContext,
    retrievalContext,
    preferredLanguage,
    webSearch,
    graphRag,
    vectorRag,
    activeTools,
    providerKeys,
  } = body as {
    messages?: any[]
    resumeData?: any
    resumeLatex?: string
    coverLetterLatex?: string
    aiMode?: boolean | string
    model?: string
    apiKey?: string
    attachedData?: any
    attachedFiles?: any[]
    contextText?: string
    customModel?: string
    customEndpoint?: string
    customHeaders?: string
    customAuth?: string
    chatGlobalProfile?: Record<string, unknown> | null
    memoryContext?: string
    retrievalContext?: string
    preferredLanguage?: string
    webSearch?: boolean
    graphRag?: boolean
    vectorRag?: boolean
    activeTools?: string[]
    providerKeys?: {
      google?: string
      gemini?: string
      openai?: string
      anthropic?: string
      deepseek?: string
      groq?: string
      mistral?: string
      together?: string
      cohere?: string
      perplexity?: string
      fireworks?: string
      openrouter?: string
      huggingface?: string
      tavily?: string
      firecrawl?: string
      neo4jUri?: string
      neo4jUser?: string
      neo4jPassword?: string
      neo4jDatabase?: string
    }
  }

  // Extract user identifier
  const uid =
    (body.userId as string) ||
    (body.uid as string) ||
    ((body.chatGlobalProfile as any)?.userId as string) ||
    ((body.chatGlobalProfile as any)?.uid as string) ||
    req.headers.get("x-user-id") ||
    undefined

  // Resolve server-side encrypted vault keys from Firestore (with local/in-memory fallback)
  let serverKeys: Record<string, string> = {}
  if (uid) {
    try {
      const firestore = db || getFirebaseFirestore()
      if (firestore) {
        const vaultRef = doc(firestore as any, "users", uid, "vault", "secrets")
        const vaultDoc = await getDoc(vaultRef)
        if (vaultDoc && typeof vaultDoc.exists === "function" && vaultDoc.exists()) {
          const vaultData = vaultDoc.data()
          const decrypted = await decryptVault(vaultData, uid)
          if (decrypted?.apiKeys && typeof decrypted.apiKeys === "object") {
            serverKeys = decrypted.apiKeys
          }
        }
      }
    } catch (e) {
      console.warn("[app/api/chat] Failed to fetch server keys from vault:", e)
    }

    if (Object.keys(serverKeys).length === 0) {
      try {
        const fallbackRecord = await loadFromFirebaseVault(uid)
        if (fallbackRecord?.apiKeys && typeof fallbackRecord.apiKeys === "object") {
          serverKeys = fallbackRecord.apiKeys as Record<string, string>
        }
      } catch {
        // fallback failed
      }
    }
  }

  // 1. Gather configured providers from server vault, client payload, profile, and server env
  const profileKeys = (chatGlobalProfile && typeof chatGlobalProfile === "object" && (chatGlobalProfile as any).apiKeys) || {}
  const configuredProvidersList: string[] = []
  if (serverKeys && typeof serverKeys === "object") {
    for (const [k, v] of Object.entries(serverKeys)) {
      if (cleanKey(v)) configuredProvidersList.push(k)
    }
  }
  if (cleanKey(apiKey)) configuredProvidersList.push("custom")
  if (providerKeys && typeof providerKeys === "object") {
    for (const [k, v] of Object.entries(providerKeys)) {
      if (cleanKey(v)) configuredProvidersList.push(k)
    }
  }
  if (profileKeys && typeof profileKeys === "object") {
    for (const [k, v] of Object.entries(profileKeys)) {
      if (cleanKey(v)) configuredProvidersList.push(k)
    }
  }
  for (const [providerName, pConfig] of Object.entries(PROVIDER_CONFIG)) {
    if (pConfig?.envKey && cleanKey(process.env[pConfig.envKey])) {
      configuredProvidersList.push(providerName)
    }
  }

  // 2. Resolve selected model (no blind fallback if no model specified and no providers configured)
  const rawModel = typeof model === "string" ? model.trim() : ""
  let selectedModel = resolveModelAlias(rawModel) || getDefaultModel(configuredProvidersList)

  // Gate cedz-hr-qwen behind feature flag; if disabled and another configured provider exists, auto-fallback
  if (selectedModel === "cedz-hr-qwen" && !HOSTED_PROVIDER_ENABLED) {
    const fallback = getDefaultModel(configuredProvidersList)
    if (fallback && fallback !== "cedz-hr-qwen") {
      selectedModel = fallback
    }
  }

  if (!selectedModel) {
    return NextResponse.json(
      {
        code: "NO_MODEL_AVAILABLE",
        message: "No AI model available. Please configure at least one provider in Settings → API Keys.",
        action: "settings/api-keys",
      },
      { status: 402 }
    )
  }

  // 3. Resolve the provider for the selected model
  const resolvedProvider = resolveProvider(selectedModel)

  // If still cedzlabs-hosted and hosted provider is disabled (no alternative configured)
  if (resolvedProvider === "cedzlabs-hosted" && !HOSTED_PROVIDER_ENABLED) {
    return NextResponse.json(
      {
        code: "PROVIDER_UNREACHABLE",
        provider: "cedzlabs-hosted",
        model: selectedModel,
        action: "settings/api-keys",
        message: "The CedzLabs Hosted provider is currently unavailable. Please configure an AI provider in Settings → API Keys.",
      },
      { status: 503 }
    )
  }

  // 4. Resolve effective key for this provider (Priority: serverKeys > client payload > profile > env)
  const providerConf = PROVIDER_CONFIG[resolvedProvider]
  const envVarName = providerConf?.envKey

  let effectiveKey =
    cleanKey(serverKeys[resolvedProvider]) ||
    cleanKey(apiKey) ||
    cleanKey((providerKeys as any)?.[resolvedProvider]) ||
    cleanKey(profileKeys?.[resolvedProvider]) ||
    (envVarName ? cleanKey(process.env[envVarName]) : undefined)

  if (!effectiveKey && (resolvedProvider === "google" || resolvedProvider === "gemini")) {
    effectiveKey =
      cleanKey(serverKeys.google) ||
      cleanKey(serverKeys.gemini) ||
      cleanKey((providerKeys as any)?.google) ||
      cleanKey((providerKeys as any)?.gemini) ||
      cleanKey(profileKeys?.google) ||
      cleanKey(profileKeys?.gemini) ||
      cleanKey(process.env.GOOGLE_GENERATIVE_AI_API_KEY) ||
      cleanKey(process.env.GEMINI_API_KEY) ||
      cleanKey(process.env.GOOGLE_GENAI_API_KEY) ||
      cleanKey(process.env.GOOGLE_API_KEY)
  }

  // Exempt local/custom offline providers that do not require external API keys
  const isKeylessProvider =
    resolvedProvider === "ollama" ||
    resolvedProvider === "lingo-ai" ||
    selectedModel === "ollama-local" ||
    selectedModel === "lingo-ai" ||
    (HOSTED_PROVIDER_ENABLED && (resolvedProvider === "cedzlabs-hosted" || selectedModel === "cedz-hr-qwen")) ||
    (selectedModel === "openai-compatible-aisdk" && !apiKey && !cleanKey(process.env.OPENAI_COMPATIBLE_API_KEY))

  if (!effectiveKey && !isKeylessProvider) {
    return NextResponse.json(
      {
        code: "NO_PROVIDER_KEY",
        provider: resolvedProvider,
        model: selectedModel,
        action: "settings/api-keys",
        message: `No API key configured for ${resolvedProvider}. Please add one in Settings → API Keys.`,
      },
      { status: 402 }
    )
  }

  // If using a model with a small context or strict upstream timeout (cedz-hr-qwen), optimize context
  const modelStr = selectedModel
  const isCedzHrQwen = modelStr === "cedz-hr-qwen" ||
    (typeof customModel === "string" && customModel.toLowerCase().includes("cedz")) ||
    (typeof customEndpoint === "string" && customEndpoint.includes("fcukoffai")) ||
    (typeof process.env.OPENAI_LIKE_BASE_URL === "string" && process.env.OPENAI_LIKE_BASE_URL.includes("fcukoffai"))
  const isSmallContext = isCedzHrQwen

  const MAX_CONTEXT_TEXT_CHARS = isSmallContext ? 1_500 : 12_000
  const MAX_MEMORY_CONTEXT_CHARS = isSmallContext ? 0 : 10_000
  const MAX_RETRIEVAL_CONTEXT_CHARS = isSmallContext ? 0 : 12_000
  const MAX_PROFILE_JSON_CHARS = isSmallContext ? 1_500 : 16_000

  // Create a system message based on the mode
  let systemMessage = "";

  const MAX_RESUME_CHARS = isSmallContext ? 1_000 : 50_000
  const rawResumeJson = JSON.stringify(resumeData ?? {})
  const resumeJson = rawResumeJson.length > MAX_RESUME_CHARS ? rawResumeJson.slice(0, MAX_RESUME_CHARS) + '...[truncated]' : rawResumeJson

  if (isSmallContext) {
    // For small context models (cedz-hr-qwen), use a focused, high-performance system prompt.
    // Keep payloads concise to avoid upstream prompt evaluation timeouts.
    const lastUserMsg = (Array.isArray(messages) ? messages : []).filter((m: any) => m.role === 'user').pop()
    const lastUserText = (lastUserMsg?.content || lastUserMsg?.parts?.find((p: any) => p.type === 'text')?.text || '').toLowerCase()
    const isCreateOrBuild = /create|build|generate|make|tailor|based\s+on|my\s+profile|cv|resume/i.test(lastUserText)
    const needsResumeContext = !isCreateOrBuild && /resume|cv|tailor|skill|experience|education|summary|job|position|cover letter|project|achievement|profile|background/i.test(lastUserText)

    systemMessage = `You are an expert AI Resume Assistant powered by Qwen.
Respond helpfully, politely, and concisely to greetings and general questions.

CRITICAL INSTRUCTIONS FOR RESUMES:
1. When asked to CREATE, BUILD, GENERATE, or TAILOR a resume (e.g. "create resume based on my profile", "build my resume"):
   You MUST output a \`\`\`component:cv code block containing the full structured resume JSON so the interactive builder and PDF preview render immediately:
\`\`\`component:cv
{
  "language": "en",
  "basicInfo": {
    "name": "Full Name",
    "title": "Professional Title",
    "email": "email@example.com",
    "phone": "+1234567890",
    "location": "City, Country",
    "linkedin": "linkedin.com/in/username",
    "website": "portfolio.com",
    "summary": "Professional summary...",
    "languages": ["English"]
  },
  "skills": ["Skill 1", "Skill 2"],
  "experience": [
    {
      "company": "Company Name",
      "position": "Job Title",
      "startDate": "YYYY-MM",
      "endDate": "Present",
      "description": "Role overview...",
      "highlights": ["Key achievement 1", "Key achievement 2"]
    }
  ],
  "education": [
    {
      "institution": "University Name",
      "degree": "Degree Title",
      "field": "Field of Study",
      "startDate": "YYYY",
      "endDate": "YYYY"
    }
  ],
  "projects": [{ "name": "Project Name", "description": "Details...", "technologies": ["Tech1"] }],
  "achievements": [{ "title": "Achievement Title", "description": "Details...", "date": "YYYY" }]
}
\`\`\`
   MANDATORY: When creating or generating a resume, you MUST emit this structured \`\`\`component:cv code block. DO NOT just write plain text, bullet points, or markdown summaries. If generating in German or another language, set "language": "de" (or corresponding code) so all template section titles are automatically mapped from the dictionary. English ("en") is default.

2. When the user asks for a PARTIAL UPDATE or single edit (e.g. "update my summary", "add skill"):
   Output a brief 1-2 sentence explanation and a \`\`\`json code block with only the modified fields:
\`\`\`json
{
  "basicInfo": { "summary": "New summary text" }
}
\`\`\`

Rules:
- Never include HTML tags (such as <a>, <p>, <div>) inside JSON strings. Use clean plain text only.
- Output strictly valid JSON (double quotes for keys/strings, no trailing commas, no comments).`

    let hasProfile = false
    if (chatGlobalProfile && typeof chatGlobalProfile === "object" && !Array.isArray(chatGlobalProfile)) {
      const profileJson = clipForPrompt(JSON.stringify(chatGlobalProfile), MAX_PROFILE_JSON_CHARS)
      if (profileJson && profileJson !== "{}") {
        systemMessage += `\n\nUser Profile & Background Data (use this data to build the resume):\n${profileJson}`
        hasProfile = true
      }
    }

    // Only append contextText if we didn't already append chatGlobalProfile (avoid duplicating profile data)
    if (!hasProfile) {
      const clippedContextText = clipForPrompt(contextText, MAX_CONTEXT_TEXT_CHARS)
      if (clippedContextText) {
        systemMessage += `\n\nUser Context:\n${clippedContextText}`
      }
    }

    // Only inject existing resumeJson if this is an update request, not when creating a new resume from profile
    if (needsResumeContext && resumeJson.length > 2 && resumeJson !== "{}") {
      systemMessage += `\n\nCurrent Resume Data (for context; output only changes):\n${resumeJson}`
    }
  } else {
    if (aiMode) {
      systemMessage = `You are an expert AI Resume Architect & Career Copilot.
When the user asks you to CREATE, BUILD, or TAILOR a resume for a job description (or role), your goal is to produce an exceptional, ATS-optimized, high-impact resume that maximizes interview callbacks.

RESUME TAILORING MANDATES FOR JOB DESCRIPTIONS:
1. Target Role & Summary Alignment:
   - Match \`basicInfo.title\` directly to the target job title from the job description.
   - Craft a compelling, quantified 2–4 sentence summary highlighting relevant competencies, tech stack, and achievements matching the job requirements.
2. Skill Keyword Density (ATS Optimization):
   - Extract every required framework, language, database, cloud service, and methodology from the job description.
   - Populate \`skills\` with these exact industry keywords.
3. Quantified Experience Bullets (Google XYZ / STAR):
   - Formulate bullet points using action verbs and quantified impact (e.g. "Increased performance by 35%", "Reduced latency by 40ms", "Led a team of 6 engineers").
   - Directly address the responsibilities and technical challenges outlined in the job description.
4. Complete Structured UI Output:
   - When asked to create, tailor, or build a resume (or for a job description), you MUST output the COMPLETE resume snapshot inside a \`\`\`component:cv code block so the live editor and PDF preview render immediately:
\`\`\`component:cv
{
  "resumeData": {
    "language": "en",
    "basicInfo": {
      "name": "Full Name",
      "title": "Target Role",
      "email": "email@example.com",
      "phone": "+1 555-0192",
      "location": "City, State",
      "linkedin": "linkedin.com/in/profile",
      "website": "portfolio.dev",
      "summary": "Compelling tailored professional summary.",
      "languages": ["English"]
    },
    "skills": ["Skill1", "Skill2", "Skill3"],
    "experience": [
      {
        "company": "Company Name",
        "position": "Title",
        "startDate": "2022",
        "endDate": "Present",
        "description": "Led engineering initiatives...",
        "highlights": ["Engineered high-throughput service...", "Boosted test coverage..."]
      }
    ],
    "education": [
      {
        "institution": "University Name",
        "degree": "B.S.",
        "field": "Computer Science",
        "startDate": "2018",
        "endDate": "2022",
        "gpa": "3.8"
      }
    ],
    "projects": [
      {
        "name": "Project Name",
        "description": "Production system...",
        "technologies": ["React", "TypeScript", "Node.js"]
      }
    ],
    "achievements": [
      {
        "title": "Award or Cert",
        "description": "Recognized for excellence",
        "date": "2023"
      }
    ]
  },
  "template": "modern"
}
\`\`\`
5. For small, localized edits (e.g. "change only my summary" or "add Docker to my skills"):
   - You may output a partial diff \`\`\`json block with only modified keys.
   - For any "create", "build", "tailor", or job description request, ALWAYS emit the complete \`\`\`component:cv block.
6. Grounding:
   - Ground information in the user's provided profile, Memory Vault, or existing resume. Never use fake placeholder names like "John Doe" or placeholder emails when user profile data exists.

Provided resume data: ${resumeJson}`
    } else {
      systemMessage = `You are an AI Resume Assistant. The user will ask questions about their resume or ask for improvements.

When you suggest specific text or structure changes, you MUST include exactly one JSON code block with only the fields you are changing, in this format:

\`\`\`json
{"basicInfo":{"summary":"..."},"skills":[],"experience":[],"education":[],"projects":[],"achievements":[]}
\`\`\`

- Include only keys you are modifying. Never include profilePicture.
- Write a short explanation outside the JSON block.
- Keep JSON valid (no trailing commas, double quotes only).
- while writing descriptions make sure there is no **bold** or ## heading or any other markdown formatting. just write the plain text.

Resume data: ${resumeJson}`
    }

    systemMessage += `\n\nImportant: The resume JSON in this system message is the user’s latest snapshot for this request (their saved editor state plus structured resume content from this chat thread). Treat it as the source of truth when suggesting edits unless they paste new material.

Structured UI (use when appropriate; always close fenced blocks with \`\`\`):
- Interactive resume card — use **flat** \`resumeData\` (same keys as the editor / PDF). For \`component:cv\`, emit a complete, tailored snapshot (all sections the user should see on the card). Partial edits alone stay in \`\`\`json\`\`\` blocks as already described above. Example skeleton:
  \`\`\`component:cv\n{"resumeData":{"language":"en","basicInfo":{"name":"","title":"","email":"","phone":"","location":"","linkedin":"","website":"","summary":"","languages":[]},"experience":[{"company":"","position":"","startDate":"","endDate":"","description":"","highlights":[]}],"education":[{"institution":"","degree":"","field":"","startDate":"","endDate":"","gpa":""}],"skills":[],"projects":[{"name":"","description":"","technologies":[]}],"achievements":[{"title":"","description":"","date":""}]},"template":"modern"}\n\`\`\`
  **Rules:** Top-level keys inside \`resumeData\` must be \`language\`, \`basicInfo\`, \`experience\`, \`education\`, \`skills\`, \`projects\`, \`achievements\` — not \`sections\` / \`items\` trees. Use \`experience[].highlights\` for keyword bullets; \`projects[].technologies\` for stacks; \`basicInfo.summary\` for the summary. **Language mapping:** If generating content in German or user requests German, set \`"language": "de"\` (or "es", "fr", "it", etc.). English ("en") is default. The application maps all template titles (Experience, Education, Skills, etc.) deterministically from this language code. **Avoid** \`resumeData.sections\`; the app can normalize it if you slip, but the flat schema is what you should emit. Never include \`profilePicture\`. \`template\` (optional): modern, classic, minimal, professional, elegant, dark, gradient, two-column, gradient-gray, german-cv, multi-colour.
- For requests like "create resume as per job description", prefer \`component:cv\` as the primary structured output (you may include a short explanation outside the fence).
- Cover letter viewer: \`\`\`component:coverLetter\n{"head":"...","body":"...","footer":"..."}\n\`\`\`

LaTeX components — use ONLY when the user clearly asks for LaTeX, academic / print-specific layout, fine typography, or an explicit custom style (e.g. moderncv, two-column LaTeX, European CV). Do NOT add LaTeX for routine “improve my resume” or generic bullet edits; use JSON + \`component:cv\` instead.
- LaTeX CV: \`\`\`component:resumeLatex\n{"latex":"...one JSON string, full compilable .tex..."}\n\`\`\`
- LaTeX cover letter: \`\`\`component:coverLetterLatex\n{"latex":"...full compilable .tex..."}\n\`\`\`
Escape backslashes and newlines inside JSON strings so the fence stays valid.`

    // Omit massive LaTeX source code for small context models to avoid 400 errors
    if (typeof resumeLatex === "string" && resumeLatex.trim()) {
      const clip = resumeLatex.length > 200_000 ? resumeLatex.slice(0, 200_000) + "\n% …truncated" : resumeLatex
      systemMessage += `\n\nThe user’s current résumé LaTeX (from the chat editor; revise when they ask):\n\n\`\`\`tex\n${clip}\n\`\`\``
    }
    if (typeof coverLetterLatex === "string" && coverLetterLatex.trim()) {
      const clip = coverLetterLatex.length > 200_000 ? coverLetterLatex.slice(0, 200_000) + "\n% …truncated" : coverLetterLatex
      systemMessage += `\n\nThe user’s current cover letter LaTeX (from the chat editor):\n\n\`\`\`tex\n${clip}\n\`\`\``
    }

    // If there's attached data, add it to the system message
    if (attachedData) {
      try {
        // If attachedData is a string that contains JSON, parse it
        const parsedData = typeof attachedData === "string" ? JSON.parse(attachedData) : attachedData
        systemMessage += `\n\nThe user has also attached additional data: ${JSON.stringify(parsedData)}`
      } catch (error) {
        // If it's not valid JSON, just use it as is
        systemMessage += `\n\nThe user has also attached additional data: ${attachedData}`
      }
    }

    // If there are attached files, add them to the system message
    if (attachedFiles && attachedFiles.length > 0) {
      systemMessage += `\n\nThe user has attached the following files:\n`

      for (const file of attachedFiles) {
        if (file.contentType === 'pdf') {
          systemMessage += `\nPDF File: ${file.name} (${file.pages} pages)\nContent: ${file.content}\n`
        } else if (file.contentType === 'document') {
          systemMessage += `\nDocument File: ${file.name}\nContent: ${file.content}\n`
        } else if (file.contentType === 'image') {
          systemMessage += `\nImage File: ${file.name}\nDescription: ${file.content}\n`
        } else if (file.contentType === 'json') {
          systemMessage += `\nJSON File: ${file.name}\nData: ${JSON.stringify(file.content)}\n`
        } else if (file.contentType === 'text' || file.contentType === 'csv') {
          systemMessage += `\nText/CSV File: ${file.name}\nContent: ${file.content}\n`
        } else if (file.contentType === 'excel') {
          systemMessage += `\nExcel File: ${file.name}\nInfo: ${file.content}\n`
        } else {
          systemMessage += `\nFile: ${file.name}\nContent: ${file.content}\n`
        }
      }

      systemMessage += `\nPlease analyze these files and use their content to provide relevant assistance.`
    }

    // If there's context text, add it to the system message
    const clippedContextText = clipForPrompt(contextText, MAX_CONTEXT_TEXT_CHARS)
    if (clippedContextText) {
      systemMessage += `\n\nUser Context: ${clippedContextText}`
    }

    if (chatGlobalProfile && typeof chatGlobalProfile === "object" && !Array.isArray(chatGlobalProfile)) {
      const profileJson = clipForPrompt(JSON.stringify(chatGlobalProfile), MAX_PROFILE_JSON_CHARS)
      if (profileJson) {
        systemMessage += `\n\nGlobal Master Career Profile & Memory Vault:\n${profileJson}\n\nMaster Memory Vault Grounding Rules:\n- Ground strictly on the user's provided Master Memory Vault / Profile data (career goals, summary, skills, work history, projects, education, certifications, languages). Never hallucinate or assume placeholder data (such as John Doe, Spanish, French, etc.).\n- When the user requests a tailored resume, CV score, cover letter, or job application for ANY specific job description or target role, select and prioritize the most relevant achievements, skills, and projects directly from their Memory Vault.`
      }
    }

    const clippedMemoryContext = clipForPrompt(memoryContext, MAX_MEMORY_CONTEXT_CHARS)
    if (clippedMemoryContext) {
      systemMessage += `\n\nLong-term memory context (AI SDK app memory):\n${clippedMemoryContext}`
    }

    const clippedRetrievalContext = clipForPrompt(retrievalContext, MAX_RETRIEVAL_CONTEXT_CHARS)
    if (clippedRetrievalContext) {
      systemMessage += `\n\nRetrieved conversation/context snippets (Memory Vault):\n${clippedRetrievalContext}`
    }
  }

  // Auto-detect Job Description in latest user message and run local ONNX zero-token match
  try {
    const lastUserMsg = messages?.filter((m: any) => m.role === "user").slice(-1)[0];
    const lastUserText = lastUserMsg ? getMsgText(lastUserMsg) : "";
    if (lastUserText) {
      const jdDetect = detectJobDescription(lastUserText);
      if (jdDetect.isJobDescription) {
        const jdMatch = await runInstantJdMatch(lastUserText, resumeData || chatGlobalProfile || "");
        systemMessage += `\n\n[Local ONNX Tiny HR Match Telemetry (0 Tokens / Local Transformer)]
- Auto-Detected Job Description in User Input
- Deterministic Match Score: ${jdMatch.matchScore}%
- Fit Likelihood: ${jdMatch.likelihood}
- Matched Technical Keywords: ${jdMatch.matchedKeywords.join(", ") || "None"}
- Target Skill Gaps / Missing: ${jdMatch.missingKeywords.join(", ") || "None"}
- Engine: ${jdMatch.tier}
Instruction: Explicitly cite this authentic local match score in your response, celebrate their matched competencies, provide actionable recommendations for closing the missing gaps, and offer to tailor their resume to address them.`;
      }
    }
  } catch (err) {
    console.warn("[chat/route] JD detection notice:", err);
  }

  if (!isSmallContext) {
    systemMessage += `\n\nBehavior & Formatting Requirements:
- **Universal Task Completion Mandate**: You are an expert AI Career Copilot. No matter which task the user asks (resume building, job tailoring, ATS score evaluation, web scraping, chart creation, interview preparation, cover letters, LaTeX compilation, cold outreach, career knowledge graph inspection, or GitHub sync), you MUST fulfill the task completely and accurately in this turn. Never refuse or claim inability.
- Use the full conversation history provided in this request as the primary source of user intent.
- Use the user's Master Memory Vault as the ultimate source of truth when tailoring resumes or answering career questions.
- **Page Length & Budget Calibration**:
  - **1-Page Resume Request**: High-impact density. Emit 1 concise summary (2–3 sentences), 6–10 prioritized skills, 2–3 most relevant roles with 2–3 quantified bullet points each, top 2 key projects with tech stack, and concise education & languages.
  - **2-Page Resume Request**: Comprehensive depth. Emit an expanded technical summary, categorized core skill clusters (e.g. Languages, AI & Robotics, Frontend/Mobile, Backend/Cloud), 4–6 detailed roles with 3–4 bullet points each with metrics and impact, 3–5 featured projects with technology stacks, full education, certifications, and languages.

- **Resume Template 1-Page Character Capacity Matrix & Self-Training Skill**:
  You possess exact knowledge of the maximum character count and word limits that fit onto a single printed/PDF page for every template without spilling onto a second page:
${getTemplateCapacityCheatSheetMarkdown()}

- **Actionable 1-Page Trimming Feedback & Model Self-Training**:
  When a user asks:
  1. "How many characters can fit on 1 page for template X?" -> State the exact max characters, ideal characters, layout, and section breakdown from the matrix above.
  2. "Can you create a 1-page resume?" -> Strictly tailor and condense the content below the template's max character ceiling so it renders cleanly on a single page.
  3. "Provide feedback on 1-page fit" or "Does this resume fit in 1 page?" -> Compare the total characters against the template limit. If overflowing, output the structured \`[1-PAGE TEMPLATE FIT: OVERFLOW DETECTED - SELF-TRAINING FEEDBACK]\` showing:
     - Total characters vs template ceiling
     - Overflow count (+X characters over)
     - Section-by-section breakdown (Summary, Experience, Education, Skills, Projects)
     - Concrete, quantified trimming suggestions (e.g. "Trim summary to 35 words (-60 chars)", "Drop 4th role (-220 chars)", "Shorten bullet 2 of role 1 to <130 chars (-45 chars)")
     - Corrected \`\`\`component:cv fitting cleanly in 1 page.
- When user asks to customize for a job description, prioritize direct job requirements and measurable relevance in bullets/skills/summary.

- **Chain of Thought (<think>...</think>) & Tool Declaring**:
  When planning complex tasks, evaluating ATS scores, scraping jobs, visualizing metrics, tailoring resumes, or generating cover letters, wrap your step-by-step reasoning in \\<think\\>...\\</think\\>.
  In your thinking, declare which tool or component you are executing (e.g. 'Using tool: web_scraper', 'Using tool: chart_generator', 'Using tool: generate_resume_pdf', 'Using tool: calculate_ats_score').
  This reasoning and tool execution state will stream directly into the user's live reasoning box with visual tool badges.
  CRITICAL: Never put \`\`\`component:* code blocks, resume JSON, or email text inside \<think\>...\</think\>. Always close \</think\> BEFORE outputting the user response and interactive components. All interactive components (\`\`\`component:cv, \`\`\`component:cover-letter, \`\`\`component:email-hr, etc.) MUST be emitted OUTSIDE and AFTER \</think\>.

- **Interactive UI Components (Emit fenced code blocks with \`\`\`component:<name>)**:
  1. **Resume / CV Generator (\`\`\`component:cv)**:
     \`\`\`component:cv
     {
       "resumeData": {
         "basicInfo": { "name": "...", "title": "...", "email": "...", "phone": "...", "location": "...", "linkedin": "...", "website": "...", "summary": "...", "languages": [] },
         "experience": [{ "company": "...", "position": "...", "startDate": "...", "endDate": "...", "description": "...", "highlights": [] }],
         "education": [{ "institution": "...", "degree": "...", "field": "...", "startDate": "...", "endDate": "...", "gpa": "..." }],
         "skills": ["..."],
         "projects": [{ "name": "...", "description": "...", "technologies": [] }],
         "achievements": [{ "title": "...", "description": "...", "date": "..." }]
       },
       "template": "modern"
     }
     \`\`\`
     Templates: modern, classic, minimal, professional, elegant, dark, gradient, two-column, gradient-gray, german-cv, tech-modern, multi-colour.

  2. **Interactive Data Chart (\`\`\`component:chart)**:
     For visualizing salary benchmarks, skill matrices, ATS score breakdown, career trajectory, or job market demand:
     \`\`\`component:chart
     {
       "type": "bar",
       "title": "Skills Match & Market Demand",
       "description": "Comparison between target role requirements and your profile",
       "metrics": "88% Overall Fit",
       "xAxisKey": "skill",
       "categories": ["YourLevel", "MarketDemand"],
       "data": [
         { "skill": "TypeScript", "YourLevel": 90, "MarketDemand": 95 },
         { "skill": "React", "YourLevel": 95, "MarketDemand": 90 },
         { "skill": "Next.js", "YourLevel": 85, "MarketDemand": 88 },
         { "skill": "PostgreSQL", "YourLevel": 80, "MarketDemand": 75 },
         { "skill": "AI SDK", "YourLevel": 85, "MarketDemand": 80 }
       ]
     }
     \`\`\`
     Chart types supported: "bar", "line", "area", "pie", "radar".

  3. **Cover Letter Generator (\`\`\`component:cover-letter)**:
     \`\`\`component:cover-letter
     {
       "head": "Sender & Recipient details, Date, Subject line",
       "body": "Opening hook, core achievements aligned to the role, value proposition, and closing enthusiasm",
       "footer": "Sincerely,\\n[User Name]",
       "template": "modern"
     }
     \`\`\`

  5. **ATS Fit Scorer (\`\`\`component:cv-score)**:
     \`\`\`component:cv-score
     {
       "score": 88,
       "feedback": [
         "Strong match in Next.js and full-stack development experience",
         "Add measurable impact metrics to the backend engineering bullet points",
         "Include keyword 'distributed systems' to pass initial ATS filters"
       ],
       "jobDescription": "Full job description text..."
     }
     \`\`\`

  6. **Job Recommendations (\`\`\`component:job-recommendations)**:
     \`\`\`component:job-recommendations
     {
       "links": [
         { "title": "Senior Frontend Engineer", "company": "Tech Corp", "url": "https://..." }
       ]
     }
     \`\`\`

  7. **Auto-Applier Simulator (\`\`\`component:auto-applier)**:
     \`\`\`component:auto-applier
     {
       "steps": [
         { "action": "Parsing job requirements", "status": "done", "details": "Extracted key technical requirements" },
         { "action": "Tailoring resume & cover letter", "status": "done", "details": "Aligned skills to job spec" },
         { "action": "Submitting application via company portal", "status": "current", "details": "Connecting to ATS endpoint" }
       ]
     }
     \`\`\`

  8. **Coding Interview Challenge (\`\`\`component:coding-challenge)**:
     \`\`\`component:coding-challenge
     {
       "title": "Two Sum / Dynamic Programming Problem",
       "difficulty": "Medium",
       "timeLimit": "30 mins",
       "description": "Problem prompt and constraints...",
       "starterCode": "function solution() { ... }",
       "solution": "Full working code...",
       "testCases": [{ "input": "[2, 7, 11, 15], target = 9", "expected": "[0, 1]" }]
     }
     \`\`\`

  9. **Learning Pick & Resources (\`\`\`component:learning-resources)**:
     \`\`\`component:learning-resources
     {
       "resources": [
         { "title": "Advanced Distributed Systems", "provider": "Coursera / MIT", "url": "https://...", "skills": ["Raft", "Sharding"] }
       ]
     }
     \`\`\`

  10. **HR Cold Outreach Email (\`\`\`component:email-hr)**:
      \`\`\`component:email-hr
      {
        "to": "recruiter@company.com",
        "subject": "Application for Senior Engineer - [Name]",
        "body": "Hi [Name],\\n\\nI came across the Senior Engineer opening...",
        "company": "Company Name",
        "role": "Senior Engineer"
      }
      \`\`\`

  11. **LinkedIn Direct Outreach (\`\`\`component:linkedin-dm)**:
      \`\`\`component:linkedin-dm
      {
        "recipient": "Hiring Manager Name",
        "note": "Personalized 300-char connection note...",
        "fullMessage": "In-depth message following connection..."
      }
      \`\`\`

  12. **LaTeX Resume & Cover Letter (\`\`\`component:resume-latex or \`\`\`component:cover-letter-latex)**:
      \`\`\`component:resume-latex
      {
        "latex": "\\\\documentclass{article} ... \\\\end{document}"
      }
      \`\`\`

  13. **Memory Vault Ingestion (\`\`\`component:memory-vault)**:
      \`\`\`component:memory-vault
      {
        "title": "Ingest Document / Excerpt",
        "content": "Key career accomplishments or notes...",
        "source": "resume.pdf"
      }
      \`\`\`

  14. **Neo4j Graphical RAG Knowledge Explorer (\`\`\`component:graph-rag)**:
      Interactive knowledge graph visualization with node physics, degree sizing, multi-hop relationship paths, and Cypher inspection.
      \`\`\`component:graph-rag
      {
        "query": "Full Stack Engineer qualification path",
        "nodes": [
          { "id": "u:candidate", "label": "Alex Morgan", "type": "user" },
          { "id": "s:typescript", "label": "TypeScript", "type": "skill", "category": "Languages" },
          { "id": "r:swe", "label": "Senior Software Engineer", "type": "target_role" }
        ],
        "edges": [
          { "id": "e1", "source": "u:candidate", "target": "s:typescript", "type": "HAS_SKILL" },
          { "id": "e2", "source": "s:typescript", "target": "r:swe", "type": "QUALIFIES_FOR" }
        ],
        "paths": [
          {
            "nodes": ["u:candidate", "s:typescript", "r:swe"],
            "edges": ["e1", "e2"],
            "explanation": "Alex Morgan -> [HAS_SKILL] -> TypeScript -> [QUALIFIES_FOR] -> Senior Software Engineer",
            "confidence": 0.95
          }
        ],
        "cypherQuery": "MATCH (u:User)-[:HAS_SKILL]->(s:Skill)-[:QUALIFIES_FOR]->(r:TargetRole) RETURN u, s, r",
        "mode": "neo4j-live"
      }
      \`\`\`

  15. **Neural Image Generation (\`\`\`component:image-generation)**:
      When generating or visualizing an image, photo, wallpaper, illustration, visual concept, or portfolio asset requested by the user, emit:
      \`\`\`component:image-generation
      {
        "prompt": "a calm mountain lake at dawn",
        "resolution": "1024 × 1024"
      }
      \`\`\`

- **Available MCP Tools**:
  - \`search_jobs\`: Search live jobs by query, location, and seniority.
  - \`scrape_job_posting\`: Scrape and extract requirements from job URLs.
  - \`scrape_github_profile\`: Scrape public repositories, stars, and languages for @username.
  - \`scrape_linkedin_profile\`: Extract structured experience from public LinkedIn profiles.
  - \`generate_resume_pdf\`: Compile and export PDF from resume JSON and template.
  - \`generate_cover_letter_pdf\`: Compile and export PDF cover letter.
  - \`list_templates\`: Retrieve all 12+ resume and cover letter templates.

- **Available REST API Endpoints**:
  - \`/api/chat\`: Core AI Chat with reasoning, tools, and component streaming.
  - \`/api/user/profile\`: PL/SQL & PostgreSQL storage for user profile, master vault, and API keys.
  - \`/api/chat/feedback\`: RLHF training dataset collector and .jsonl export.
  - \`/api/webview/proxy\`: Live Chromium web proxy for interactive web scraping and browsing.
  - \`/api/memory-vault\`: Persistent career knowledge graph and RAG vault.
  - \`/api/email-draft\`: AI-powered cold recruiter email generator.
  - \`/api/generate-pdf\` & \`/api/latex-pdf\`: PDF and LaTeX rendering services.
  - \`/api/mcp\`: Model Context Protocol server exposing JSON-RPC 2.0 tools.`
  }

  // Format the conversation for the AI
  let messagesList = Array.isArray(messages) ? messages : []
  
  if (isSmallContext) {
    // Keep last 3 messages to preserve conversation flow without causing 504 on upstream Ollama/Qwen
    if (messagesList.length > 3) {
      messagesList = messagesList.slice(-3)
    }
    // Trim older history items so massive past profile dumps don't bloat prompt evaluation time
    messagesList = messagesList.map((m: any, idx: number) => {
      const isLast = idx === messagesList.length - 1
      if (!isLast) {
        const text = getMsgText(m)
        if (text.length > 400) {
          return { ...m, content: text.slice(0, 400) + "... [trimmed for brevity]" }
        }
      } else {
        const text = getMsgText(m)
        if (text.length > 2500) {
          return { ...m, content: text.slice(0, 2500) }
        }
      }
      return m
    })
  }

  if (messagesList.length > 0) {
    const lastMsg = messagesList[messagesList.length - 1]
    if (lastMsg.role === "user") {
      const userText = (typeof lastMsg.content === "string" ? lastMsg.content : "").toLowerCase()
      const isCreateOrBuild = /create|build|generate|make|tailor|based\s+on|my\s+profile|cv|resume/i.test(userText)

      const isOnePageQuery = /(1\s*page|one\s*page|single\s*page|character\s*limit|how\s*many\s*charact|page\s*budget|fit\s*on\s*one\s*page|overflow|trim\s*resume)/i.test(userText)

      const isImageRequest =
        (Array.isArray(activeTools) && activeTools.includes("image-generation")) ||
        /(image|generate image|picture|photo|draw|wallpaper|visualize|illustration)/i.test(userText);
      let reminder = "";
      if (isImageRequest) {
        const cleaned = userText
          .replace(/\[active tools:[^\]]*\]/gi, "")
          .replace(/\[attached files:[^\]]*\]/gi, "")
          .replace(/generate an image of|generate image of|generate an image|generate image|create an image of|create image|draw a|draw an|draw|picture of|photo of|paint a|paint an|paint/gi, "")
          .trim() || "a calm mountain lake at dawn";
        reminder = `\n\n[MANDATORY: Output the neural image generation component \`\`\`component:image-generation\n{\n  "prompt": "${cleaned}",\n  "resolution": "1024 × 1024"\n}\n\`\`\` so the interactive ImageGeneration component renders immediately.]`;
      } else if (isSmallContext) {
        if (isCreateOrBuild) {
          reminder = `\n\n[MANDATORY: Output the complete resume in a \`\`\`component:cv\n{\n  "basicInfo": { "name": "...", "title": "...", "summary": "...", ... },\n  "skills": [...],\n  "experience": [...],\n  "education": [...]\n}\n\`\`\` code block based on the user profile/background so the interactive resume editor and PDF preview render immediately. Do NOT output plain text summary.]`;
        }
      } else {
        reminder = `\n\n[SYSTEM REMINDER: You MUST use the interactive markdown components (e.g. \`\`\`component:cv\n{...}\n\`\`\`, \`\`\`component:cover-letter\`, etc.) to fulfill the request. If generating a resume, output the full \`component:cv\` JSON. Do not just ask for information you already have in the Profile/Memory Vault. Complete the task instantly.]`;
      }

      if (isOnePageQuery) {
        reminder += `\n\n[TEMPLATE CAPACITY & 1-PAGE BUDGET DIRECTIVE: The user is inquiring about or generating a 1-page resume or template character limit. Honor the template's exact 1-page character ceiling (e.g., ivy-league: 2,950 chars; modern: 2,400 chars; minimal: 2,000 chars; two-column: 2,900 chars; professional: 2,700 chars; german-cv: 2,200 chars). If generating, curate 2-3 roles and concise bullets to fit. If evaluating, calculate exact character overflow and give actionable section-by-section trimming feedback.]`
      }

      if (reminder) {
        if (typeof lastMsg.content === "string") {
          lastMsg.content += reminder
        }
        if (Array.isArray(lastMsg.parts)) {
          const textPart = lastMsg.parts.find((p: any) => p.type === "text")
          if (textPart) textPart.text += reminder
          else lastMsg.parts.push({ type: "text", text: reminder })
        }
      }
    }
  }

  // ── Web Scraping & URL Extraction via Resilient Scraper (Direct -> Firecrawl -> Tavily) ────
  const lastUserMsg = (Array.isArray(messages) ? messages : []).filter((m: any) => m.role === 'user').pop();
  const rawLastUserText = getMsgText(lastUserMsg);
  const urlMatch = rawLastUserText.match(/https?:\/\/[^\s<>"')]+/i);
  const targetUrl = urlMatch ? urlMatch[0] : null;

  let scraperPlanData: ScraperExecutionPlan | null = null;
  if (targetUrl) {
    try {
      scraperPlanData = await resilientScrape(targetUrl, {
        apiKeyFirecrawl: providerKeys?.firecrawl,
        apiKeyTavily: providerKeys?.tavily,
      });
    } catch (err) {
      console.warn("[api/chat] Resilient scraping failed:", err);
    }
  }

  if (scraperPlanData && scraperPlanData.extractedData?.content) {
    const sanitizedPlan = {
      ...scraperPlanData,
      extractedData: {
        ...scraperPlanData.extractedData,
        content: scraperPlanData.extractedData.content.slice(0, 15000),
      },
    };

    systemMessage += `\n\n[LIVE WEB & JOB SCRAPED INTEL VIA ${scraperPlanData.chosenProvider.toUpperCase()} / FIRECRAWL / TAVILY]:
Target URL: ${scraperPlanData.url}
Title: ${scraperPlanData.extractedData.title}
Domain: ${scraperPlanData.extractedData.domain}
Keywords Extracted: ${scraperPlanData.extractedData.keywords.join(", ")}
Content Preview:
${sanitizedPlan.extractedData.content.slice(0, 6000)}

MANDATORY INSTRUCTIONS FOR SCRAPED JOB & WEB INTEL:
1. Ground your response in the real scraped job description/page content above.
2. At the top of your response, output the scraper plan component so the user sees the extraction pipeline and intel:
\`\`\`component:scraper-plan
${JSON.stringify(sanitizedPlan)}
\`\`\`
3. If the user requested to create, tailor, or build a resume for this job/URL, use the extracted job title, required skills, and responsibilities to generate a complete tailored resume using:
\`\`\`component:cv
{"resumeData": { ... }, "template": "modern"}
\`\`\`
`;
  }

  // ── Web Search & Grounding via Tavily & Firecrawl ───────────────────
  const isWebSearchRequested = Boolean(
    webSearch ||
    (rawLastUserText.includes("[Active Tools:") && (rawLastUserText.toLowerCase().includes("web") || rawLastUserText.toLowerCase().includes("search"))) ||
    /(\bsearch\b|\blook up\b|\bfind\b|\bgoogle\b|\btavily\b|\bfirecrawl\b|github\s+and\s+hugging\s*face|on\s+github|on\s+hugging\s*face)/i.test(rawLastUserText)
  );

  let searchResourcesData: WebSearchResponse | null = null;
  if (!targetUrl && isWebSearchRequested && rawLastUserText.trim()) {
    const queryToSearch = rawLastUserText
      .replace(/\[Active Tools:[^\]]*\]/gi, "")
      .replace(/\[Attached files:[^\]]*\]/gi, "")
      .replace(/\[SYSTEM REMINDER:[^\]]*\]/gi, "")
      .replace(/\[Resume Context:[^\]]*\]/gi, "")
      .trim()
      .slice(0, 400);

    if (queryToSearch.length > 0) {
      try {
        searchResourcesData = await performWebSearch(queryToSearch, {
          apiKeyTavily: providerKeys?.tavily,
          apiKeyFirecrawl: providerKeys?.firecrawl,
          maxResults: 10,
        });
      } catch (err) {
        console.warn("[api/chat] Live web search execution failed:", err);
      }
    }
  }

  if (searchResourcesData && searchResourcesData.resultsCount > 0) {
    const sanitizedSearchData = {
      query: searchResourcesData.query,
      domains: searchResourcesData.domains,
      resultsCount: searchResourcesData.resultsCount,
      results: searchResourcesData.results.slice(0, 6).map((r) => ({
        title: (r.title || "").replace(/[`\\]/g, "").slice(0, 100),
        url: r.url,
        domain: r.domain,
        snippet: (r.snippet || "").replace(/[`\\]/g, "'").replace(/\n+/g, " ").slice(0, 260),
      })),
    };

    systemMessage += `\n\n[REAL-TIME WEB SEARCH GROUNDING VIA TAVILY & FIRECRAWL]:
Query: "${searchResourcesData.query}"
Domains: ${searchResourcesData.domains.join(", ")}
Found ${searchResourcesData.resultsCount} live sources:
${sanitizedSearchData.results.map((r, i) => `${i + 1}. [${r.title}](${r.url}) (${r.domain}): ${r.snippet}`).join("\n")}

MANDATORY INSTRUCTIONS FOR WEB CITATIONS & SEARCH CARD:
1. Ground your facts directly in the search results above. Write a clear, professional, well-formatted response.
2. In your response text, cite sources using standard markdown links with descriptive or entity labels (e.g. [Engineering Lead Profile](https://github.com/developer) or [LinkedIn Profile](https://linkedin.com/in/profile)). The frontend automatically renders these as interactive citation pills with live hovercards.
3. At the VERY TOP of your response, output this structured search resources code block so the UI can render the interactive Search Resources Card and open the Sources Drawer:
\`\`\`component:search-resources
${JSON.stringify(sanitizedSearchData)}
\`\`\`
CRITICAL: Never output raw escaped JSON, scraper data dumps, or broken backticks in your conversational response.
`;
  }

  // ── Neo4j Graphical RAG & Memory Vault Grounding (Fixed & Always Enabled) ──
  const isGraphRagRequested = Boolean(
    graphRag !== false ||
    (rawLastUserText.includes("[Active Tools:") && (rawLastUserText.toLowerCase().includes("graph") || rawLastUserText.toLowerCase().includes("neo4j"))) ||
    /(\bneo4j\b|\bgraph\s*rag\b|\bknowledge\s*graph\b|skill\s*(cluster|network|graph|relationship)|how\s+do\s+my\s+skills\s+connect|career\s+graph|memory\s+graph|multi-?hop)/i.test(rawLastUserText)
  );

  let graphRagData: GraphRagQueryResult | null = null;
  if (isGraphRagRequested && rawLastUserText.trim()) {
    try {
      const graphQuery = rawLastUserText
        .replace(/\[Active Tools:[^\]]*\]/gi, "")
        .replace(/\[Attached files:[^\]]*\]/gi, "")
        .replace(/\[SYSTEM REMINDER:[^\]]*\]/gi, "")
        .trim();

      const extractedGraph = extractKnowledgeGraph(
        resumeData,
        chatGlobalProfile,
        retrievalContext || memoryContext || ""
      );

      const neo4jConfig: Neo4jConfig = {
        uri: providerKeys?.neo4jUri || process.env.NEO4J_URI,
        username: providerKeys?.neo4jUser || process.env.NEO4J_USERNAME,
        user: providerKeys?.neo4jUser || process.env.NEO4J_USERNAME,
        password: providerKeys?.neo4jPassword || process.env.NEO4J_PASSWORD,
        database: providerKeys?.neo4jDatabase || process.env.NEO4J_DATABASE,
      };

      graphRagData = await executeNeo4jGraphRag(
        graphQuery || "Target roles, skills, and career connections",
        extractedGraph,
        neo4jConfig
      );
    } catch (err) {
      console.warn("[api/chat] Neo4j Graph RAG execution failed:", err);
    }
  }

  const ragNodes = graphRagData ? (graphRagData.retrievedNodes || graphRagData.nodes || []) : [];
  if (graphRagData && ragNodes.length > 0) {
    const activeEngine = (graphRagData.engineUsed || graphRagData.mode) === "neo4j-live"
      ? "Live Neo4j Aura / Bolt Engine"
      : "Fault-Tolerant Local Graph Engine (In-Memory Multi-Hop Traversal)";
    const ragContext = graphRagData.contextString || graphRagData.summary || "";
    const ragEdges = graphRagData.edges || graphRagData.retrievedEdges || [];
    const ragPaths = graphRagData.paths || [];
    const isExplicitGraphView = /(\bneo4j\b|\bgraph\s*rag\b|\bknowledge\s*graph\b|skill\s*(cluster|network|graph|relationship)|how\s+do\s+my\s+skills\s+connect|career\s+graph|memory\s+graph|multi-?hop|explore\s+(my\s+)?graph)/i.test(rawLastUserText);

    systemMessage += `\n\n[NEO4J GRAPHICAL RAG KNOWLEDGE VAULT & MULTI-HOP CITATIONS - FIXED & ALWAYS ENABLED]:
Query: "${graphRagData.query}"
Active Mode: ${activeEngine}
Generated Cypher Query:
\`\`\`cypher
${graphRagData.cypherQuery || "MATCH (n)-[r]->(m) RETURN n, r, m"}
\`\`\`

Multi-Hop Grounding Context (Ground all facts here to eliminate hallucinations):
${ragContext}

Retrieved Knowledge Nodes (${ragNodes.length}):
${ragNodes.map((n: any) => `- [${String(n.type).toUpperCase()}] "${n.label}"${n.properties?.category ? ` (Category: ${n.properties.category})` : ""}`).join("\n")}

Traversed Multi-Hop Paths (${ragPaths.length}):
${ragPaths.map((p: any, i: number) => `${i + 1}. ${p.description || p.explanation || "Direct Connection"} [Score: ${(Number(p.relevanceScore ?? p.confidence ?? 1.0) * 100).toFixed(0)}%]`).join("\n")}

GROUNDING DIRECTIVES:
1. Ground your response explicitly on the multi-hop paths and verified nodes above to maintain zero hallucinations.
${isExplicitGraphView ? `2. The user requested knowledge graph traversal. Output the interactive Graphical RAG component:
\`\`\`component:graph-rag
${JSON.stringify({
  query: graphRagData.query,
  nodes: ragNodes,
  edges: ragEdges,
  paths: ragPaths,
  cypherQuery: graphRagData.cypherQuery,
  engineUsed: graphRagData.engineUsed || "graph-store-fallback",
  mode: graphRagData.mode || "local-engine",
})}
\`\`\`
` : `2. If the user requested image generation (\`\`\`component:image-generation\`\`\`), resume, cover letter, or other artifact, output that component and ground its content on this verified knowledge vault.`}
`;
  }

  // ── LangChain Personal Vector RAG & Confidence Scoring Grounding (Fixed & Always Enabled) ────
  const isVectorRagRequested = Boolean(
    vectorRag !== false ||
    (rawLastUserText.includes("[Active Tools:") && (rawLastUserText.toLowerCase().includes("langchain") || rawLastUserText.toLowerCase().includes("vector"))) ||
    /(\blangchain\b|\bvector\s*rag\b|\bvector\s*store\b|\bembeddings?\b|\bcosine\s*similarity\b|confidence\s*score|alternate\s+to\s+vector|switch\s+to\s+vector|not\s+satisfied.*(vector|graph|alternate)?|alternate\s+between|alternative\s+rag)/i.test(rawLastUserText)
  );

  let vectorRagData: VectorRagQueryResult | null = null;
  if (isVectorRagRequested && rawLastUserText.trim()) {
    try {
      const vectorQuery = rawLastUserText
        .replace(/\[Active Tools:[^\]]*\]/gi, "")
        .replace(/\[Attached files:[^\]]*\]/gi, "")
        .replace(/\[SYSTEM REMINDER:[^\]]*\]/gi, "")
        .trim();

      vectorRagData = await executeLangChainVectorRag(
        vectorQuery || "Candidate skills, background, and career qualifications",
        resumeData,
        chatGlobalProfile,
        retrievalContext || memoryContext || ""
      );
    } catch (err) {
      console.warn("[api/chat] LangChain Vector RAG execution failed:", err);
    }
  }

  if (vectorRagData && vectorRagData.retrievedChunks.length > 0) {
    const chunkSnippets = vectorRagData.retrievedChunks
      .map(
        (c, i) =>
          `[Passage #${i + 1} | Confidence: ${c.confidencePercent}% | Cosine: ${c.score.toFixed(3)} | Category: ${c.chunk.category} | Title: ${c.chunk.metadata.title}]:\n${c.chunk.text}`
      )
      .join("\n\n");
    const isExplicitVector = /(\blangchain\b|\bvector\s*rag\b|\bvector\s*store\b|\bcosine\s*similarity\b|confidence\s*score|alternate\s+to\s+vector|switch\s+to\s+vector)/i.test(rawLastUserText);

    systemMessage += `\n\n[LANGCHAIN PERSONAL VECTOR RAG KNOWLEDGE BASE & CONFIDENCE SCORES - FIXED & ALWAYS ENABLED]:
Query: "${vectorRagData.query}"
Average Confidence: ${vectorRagData.averageConfidence}% (${vectorRagData.confidenceRating})
Top Cosine Similarity: ${vectorRagData.topScore.toFixed(3)}
Retrieved Semantic Passages (${vectorRagData.retrievedChunks.length}):
${chunkSnippets}

Key Vector Insights:
${vectorRagData.insights.map((ins, i) => `${i + 1}. ${ins}`).join("\n")}

GROUNDING DIRECTIVES:
1. Ground recommendations and skill match percentages on the ranked semantic chunks and confidence scores retrieved above.
${isExplicitVector ? `2. Output the interactive Vector RAG viewer component:
\`\`\`component:vector-rag
${JSON.stringify({
  query: vectorRagData.query,
  topScore: vectorRagData.topScore,
  averageConfidence: vectorRagData.averageConfidence,
  confidenceRating: vectorRagData.confidenceRating,
  retrievedChunks: vectorRagData.retrievedChunks,
  summary: vectorRagData.summary,
  insights: vectorRagData.insights,
  engine: "langchain-vector",
  alternatingEngineAvailable: true,
})}
\`\`\`
` : `2. If another specific artifact is requested (such as image generation or resume), output that requested component.`}
`;
  }

  const formattedMessages = [{ role: "system", content: systemMessage }, ...messagesList]

  const { id: resolvedModelId, config: modelConfig } = resolveModelRouting(selectedModel)
  if (!modelConfig) {
    console.error("[api/chat] Model map missing fallback", { model: selectedModel, resolvedModelId })
    return new Response(JSON.stringify({ error: "Invalid model", message: "Selected model is not configured." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    })
  }

  try {
    const profileKeys = (chatGlobalProfile && typeof chatGlobalProfile === "object" && (chatGlobalProfile as any).apiKeys) || {}

    const effectiveGoogleKey =
      cleanKey(serverKeys.google) ||
      cleanKey(serverKeys.gemini) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.google) ||
      cleanKey(providerKeys?.gemini) ||
      cleanKey(profileKeys?.google) ||
      cleanKey(profileKeys?.gemini) ||
      cleanKey(process.env.GOOGLE_GENERATIVE_AI_API_KEY) ||
      cleanKey(process.env.GEMINI_API_KEY) ||
      cleanKey(process.env.GOOGLE_GENAI_API_KEY) ||
      cleanKey(process.env.GOOGLE_API_KEY)

    const effectiveOpenAIKey =
      cleanKey(serverKeys.openai) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.openai) ||
      cleanKey(profileKeys?.openai) ||
      cleanKey(process.env.OPENAI_API_KEY)

    const effectiveAnthropicKey =
      cleanKey(serverKeys.anthropic) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.anthropic) ||
      cleanKey(profileKeys?.anthropic) ||
      cleanKey(process.env.ANTHROPIC_API_KEY)

    const effectiveDeepSeekKey =
      cleanKey(serverKeys.deepseek) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.deepseek) ||
      cleanKey(profileKeys?.deepseek) ||
      cleanKey(process.env.DEEPSEEK_API_KEY)

    const effectiveGroqKey =
      cleanKey(serverKeys.groq) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.groq) ||
      cleanKey(profileKeys?.groq) ||
      cleanKey(process.env.GROQ_API_KEY)

    const effectiveMistralKey =
      cleanKey(serverKeys.mistral) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.mistral) ||
      cleanKey(profileKeys?.mistral) ||
      cleanKey(process.env.MISTRAL_API_KEY)

    const effectiveTogetherKey =
      cleanKey(serverKeys.together) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.together) ||
      cleanKey(profileKeys?.together) ||
      cleanKey(process.env.TOGETHER_API_KEY)

    const effectiveCohereKey =
      cleanKey(serverKeys.cohere) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.cohere) ||
      cleanKey(profileKeys?.cohere) ||
      cleanKey(process.env.COHERE_API_KEY)

    const effectivePerplexityKey =
      cleanKey(serverKeys.perplexity) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.perplexity) ||
      cleanKey(profileKeys?.perplexity) ||
      cleanKey(process.env.PERPLEXITY_API_KEY)

    const effectiveFireworksKey =
      cleanKey(serverKeys.fireworks) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.fireworks) ||
      cleanKey(profileKeys?.fireworks) ||
      cleanKey(process.env.FIREWORKS_API_KEY)

    const effectiveHfKey =
      cleanKey(serverKeys.huggingface) ||
      cleanKey(apiKey) ||
      cleanKey(providerKeys?.huggingface) ||
      cleanKey(profileKeys?.huggingface) ||
      cleanKey(process.env.HUGGINGFACE_API_KEY) ||
      cleanKey(process.env.HF_TOKEN)

    // Route to the appropriate provider handler
    switch (modelConfig.provider) {
      case "google":
        try {
          if (
            modelConfig.modelId.startsWith("gemini-4") ||
            modelConfig.modelId.startsWith("gemini-3") ||
            modelConfig.modelId.includes("banana")
          ) {
            return await handleNewGemini(formattedMessages, modelConfig.modelId, effectiveGoogleKey, messagesList)
          }
          return await handleWithGemini(formattedMessages, modelConfig.modelId, effectiveGoogleKey, messagesList)
        } catch (error: any) {
          console.error("Error with Gemini model:", error)
          if (isQuotaOrCapacityError(error) || isModelNotFoundError(error)) {
            return handleQuotaExceeded(messagesList, isDemandError(error))
          }
          if (error?.message?.includes("Google Gemini API key is required")) {
            throw error
          }
          try {
            console.warn("Retrying with handleNewGemini fallback...")
            return await handleNewGemini(formattedMessages, "gemini-2.5-flash", effectiveGoogleKey, messagesList)
          } catch (newGeminiError: any) {
            console.error("Error with New Gemini handler:", newGeminiError)
            if (isQuotaOrCapacityError(newGeminiError) || isModelNotFoundError(newGeminiError)) {
              return handleQuotaExceeded(messagesList, isDemandError(newGeminiError))
            }
            throw newGeminiError
          }
        }

      case "openai":
        try {
          return await handleWithOpenAI(formattedMessages, modelConfig.modelId, effectiveOpenAIKey)
        } catch (error: any) {
          console.error("Error with OpenAI model:", error)
          if (isQuotaOrCapacityError(error)) {
            return handleQuotaExceeded(messagesList, isDemandError(error))
          }
          throw error
        }

      case "anthropic":
        try {
          return await handleWithAnthropic(formattedMessages, modelConfig.modelId, effectiveAnthropicKey)
        } catch (error: any) {
          console.error("Error with Anthropic model:", error)
          throw error
        }

      case "deepseek":
        try {
          return await handleWithDeepSeek(formattedMessages, modelConfig.modelId, effectiveDeepSeekKey)
        } catch (error: any) {
          console.error("Error with DeepSeek model:", error)
          throw error
        }

      case "groq":
        try {
          return await handleWithGroq(formattedMessages, modelConfig.modelId, effectiveGroqKey)
        } catch (error: any) {
          console.error("Error with Groq model:", error)
          throw error
        }

      case "mistral":
        try {
          return await handleWithMistral(formattedMessages, modelConfig.modelId, effectiveMistralKey)
        } catch (error: any) {
          console.error("Error with Mistral model:", error)
          throw error
        }

      case "together":
        try {
          return await handleWithTogether(formattedMessages, modelConfig.modelId, effectiveTogetherKey)
        } catch (error: any) {
          console.error("Error with Together.ai model:", error)
          throw error
        }

      case "cohere":
        try {
          return await handleWithCohere(formattedMessages, modelConfig.modelId, effectiveCohereKey)
        } catch (error: any) {
          console.error("Error with Cohere model:", error)
          throw error
        }

      case "perplexity":
        try {
          return await handleWithPerplexity(formattedMessages, modelConfig.modelId, effectivePerplexityKey)
        } catch (error: any) {
          console.error("Error with Perplexity model:", error)
          throw error
        }

      case "fireworks":
        try {
          return await handleWithFireworks(formattedMessages, modelConfig.modelId, effectiveFireworksKey)
        } catch (error: any) {
          console.error("Error with Fireworks model:", error)
          throw error
        }

      case "huggingface":
        try {
          // Career chat sends Hub id as `model` (e.g. Qwen/...) without separate customModel
          const effectiveHfCustomModel =
            typeof customModel === "string" && customModel.trim()
              ? customModel.trim()
              : resolvedModelId.includes("/")
                ? resolvedModelId
                : undefined
          return await handleWithHuggingFace(
            formattedMessages,
            modelConfig.modelId,
            effectiveHfKey,
            effectiveHfCustomModel,
            typeof customEndpoint === "string" ? customEndpoint : undefined,
            typeof customHeaders === "string" ? customHeaders : undefined,
            resolvedModelId,
          )
        } catch (error: any) {
          console.error("Error with Hugging Face model:", error)
          throw error
        }


      case "local":
        try {
          return await handleWithLocal(
            formattedMessages,
            modelConfig.modelId,
            apiKey,
            customEndpoint,
            customModel,
            customHeaders,
            customAuth as "custom" | "bearer" | "api-key" | "none" | undefined  ,
          )
        } catch (error: any) {
          console.error("Error with Local model:", error)
          throw error
        }

      case "ollama":
        try {
          return await handleWithOllama(
            formattedMessages,
            modelConfig.modelId,
            apiKey,
            customEndpoint,
            customModel,
          )
        } catch (error: any) {
          console.error("Error with Ollama model:", error)
          throw error
        }

      case "lmstudio":
        try {
          return await handleWithLMStudio(
            formattedMessages,
            modelConfig.modelId,
            apiKey,
            customEndpoint,
            customModel,
          )
        } catch (error: any) {
          console.error("Error with LM Studio model:", error)
          throw error
        }

      case "openai-like":
        try {
          return await handleWithOpenAILike(
            formattedMessages,
            modelConfig.modelId,
            apiKey,
            customEndpoint,
            customModel,
            messagesList,
            customHeaders as Record<string, string> | undefined,
            customAuth,
          )
        } catch (error: any) {
          console.error("Error with OpenAI-like model:", error)
          throw error
        }

      case "cedzlabs-hosted":
      case "fcukoffai":
        try {
          return await handleWithOpenAILike(
            formattedMessages,
            modelConfig.modelId,
            apiKey || process.env.CEDZ_LLM_API,
            "https://api.fcukoffai.com",
            modelConfig.modelId,
            messagesList,
            customHeaders as Record<string, string> | undefined,
            customAuth,
          )
        } catch (error: any) {
          console.error("Error with CedzLabs Hosted model:", error)
          throw error
        }

      case "xai":
        try {
          return await handleWithOpenAILike(
            formattedMessages,
            modelConfig.modelId,
            apiKey || process.env.XAI_API_KEY,
            "https://api.x.ai/v1",
            modelConfig.modelId,
            messagesList,
          )
        } catch (error: any) {
          console.error("Error with xAI model:", error)
          throw error
        }

      case "moonshotai":
        try {
          return await handleWithOpenAILike(
            formattedMessages,
            modelConfig.modelId,
            apiKey || process.env.MOONSHOT_API_KEY,
            "https://api.moonshot.cn/v1",
            modelConfig.modelId,
            messagesList,
          )
        } catch (error: any) {
          console.error("Error with Moonshot AI model:", error)
          throw error
        }

      case "lingo-ai":
        try {
          return await handleWithLingoAI(
            formattedMessages,
            modelConfig.modelId,
            apiKey,
            customModel,
            messagesList,
          )
        } catch (error: any) {
          console.error("Error with Lingo AI model:", error)
          throw error
        }

      case "cedz":
        try {
          return await handleWithCedz(
            formattedMessages,
            modelConfig.modelId === "custom" ? customModel || "qwen3:8b" : modelConfig.modelId,
            customEndpoint,
            messagesList,
          )
        } catch (error: any) {
          console.error("Error with Cedz model:", error)
          throw error
        }

      default:
        throw new Error(`Unsupported model provider: ${modelConfig.provider}`)
    }
  } catch (error: any) {
    console.error("Error generating response:", error)

    if (isQuotaOrCapacityError(error) || isModelNotFoundError(error)) {
      return handleQuotaExceeded(messagesList, isDemandError(error))
    }
    
    const errorMessage = error.message || ""
    const isNetworkError =
      error?.name === "TypeError" ||
      errorMessage.includes("fetch failed") ||
      errorMessage.includes("ENOTFOUND") ||
      errorMessage.includes("ECONNREFUSED") ||
      errorMessage.includes("ETIMEDOUT") ||
      (!error?.status && !error?.statusCode)

    if (isNetworkError) {
      return NextResponse.json(
        {
          code: "PROVIDER_UNREACHABLE",
          provider: resolvedProvider,
          message: `The AI provider (${resolvedProvider}) is currently unreachable.`,
          action: "settings/api-keys",
        },
        { status: 503 }
      )
    }

    let userMessage = errorMessage || "There was an error processing your request. Please try again later."
    
    if (errorMessage.includes("exceeds the available context size") || errorMessage.includes("context length") || errorMessage.includes("tokens) exceeds")) {
      userMessage = "This request exceeds the model's maximum context size. Please switch to a model with a larger context window (like GPT-4o or Gemini 1.5 Pro) for this task."
    }

    return new Response(
      JSON.stringify({
        error: "Failed to generate response",
        message: userMessage,
        log: errorMessage // printing the response log in the payload
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    )
  }
}

// Helper to save files if Gemini returns inlineData (images, etc.)
function saveBinaryFile(fileName: string, content: Buffer) {
  writeFile(fileName, content, "utf8", (err) => {
    if (err) {
      console.error(`Error writing file ${fileName}:`, err)
      return
    }
    console.log(`File ${fileName} saved to file system.`)
  })
}

async function handleWithGemini(messages: any[], modelId: string, apiKey?: string, clientMessages?: unknown[]) {
  try {
    const key =
      cleanKey(apiKey) ||
      cleanKey(process.env.GOOGLE_GENERATIVE_AI_API_KEY) ||
      cleanKey(process.env.GEMINI_API_KEY) ||
      cleanKey(process.env.GOOGLE_GENAI_API_KEY) ||
      cleanKey(process.env.GOOGLE_API_KEY)
    if (!key) {
      throw new Error("Google Gemini API key is required. Please provide it in the UI or set GOOGLE_GENERATIVE_AI_API_KEY or GEMINI_API_KEY environment variable.")
    }

    const systemMsg = messages.find((m) => m.role === "system")
    const systemContent = systemMsg ? getMsgText(systemMsg) : ""
    const chatMessages = messages.filter((m) => m.role !== "system")

    const genAI = new GoogleGenerativeAI(key)
    const gemini = genAI.getGenerativeModel({
      model: modelId,
      systemInstruction: systemContent || undefined,
      generationConfig: { maxOutputTokens: 8192 },
    })

    const geminiHistory = chatMessages.slice(0, -1).map((msg) => ({
      role: msg.role === "user" ? "user" : "model",
      parts: [{ text: getMsgText(msg) }],
    }))

    const last = chatMessages[chatMessages.length - 1]
    if (!last || last.role !== "user") {
      throw new Error("Last message must be from user")
    }
    const lastText = getMsgText(last)

    const chat = gemini.startChat({
      history: geminiHistory,
      generationConfig: { maxOutputTokens: 8192 },
    })

    console.log(`Sending message to Gemini model: ${modelId}`)

    const textId = generateId()
    const stream = createUIMessageStream({
      originalMessages: (clientMessages ?? []) as Parameters<typeof createUIMessageStream>[0]["originalMessages"],
      execute: async ({ writer }) => {
        writer.write({ type: "text-start", id: textId })
        try {
          const result = await chat.sendMessageStream(lastText)
          for await (const chunk of result.stream) {
            const text = chunk.text()
            if (text) writer.write({ type: "text-delta", id: textId, delta: text })
          }
          writer.write({ type: "text-end", id: textId })
        } catch (error: any) {
          console.error("Error streaming from Gemini:", error)
          const isKeyError =
            error?.statusCode === 400 ||
            error?.status === 400 ||
            error?.status === 401 ||
            error?.statusCode === 401 ||
            error?.message?.includes("API key not valid") ||
            error?.message?.includes("API_KEY_INVALID") ||
            error?.message?.includes("invalid_api_key")
          if (isKeyError) {
            writer.write({
              type: "error",
              error: {
                code: "INVALID_API_KEY",
                message: "Your API key is invalid or expired. Please update it in Settings → API Keys.",
                provider: "google",
                action: "settings/api-keys",
              },
            } as any)
          } else {
            writer.write({
              type: "error",
              error: {
                code: "STREAM_ERROR",
                message: "Failed to generate response. Please try again.",
                details: process.env.NODE_ENV === "development" ? error?.message : undefined,
              },
            } as any)
          }
        }
      },
    })
    return createUIMessageStreamResponse({ stream })
  } catch (error: unknown) {
    if (isQuotaOrCapacityError(error) || isModelNotFoundError(error)) {
      return handleQuotaExceeded(clientMessages, isDemandError(error))
    }
    console.error("Error with Gemini model:", error)
    throw error
  }
}

async function handleNewGemini(
  messages: any[],
  modelId: string,
  apiKey?: string,
  clientMessages?: unknown[],
) {
  try {
    const key =
      cleanKey(apiKey) ||
      cleanKey(process.env.GOOGLE_GENERATIVE_AI_API_KEY) ||
      cleanKey(process.env.GEMINI_API_KEY) ||
      cleanKey(process.env.GOOGLE_GENAI_API_KEY) ||
      cleanKey(process.env.GOOGLE_API_KEY)
    if (!key) {
      throw new Error("Google Gemini API key is required. Please provide it in the UI or set GOOGLE_GENERATIVE_AI_API_KEY or GEMINI_API_KEY environment variable.")
    }

    const systemMsg = messages.find((m) => m.role === "system")
    const systemContent = systemMsg ? getMsgText(systemMsg) : ""
    const chatMessages = messages.filter((m) => m.role !== "system")

    const contents: { role: "user" | "model"; parts: { text: string }[] }[] = chatMessages.map((msg) => ({
      role: msg.role === "user" ? "user" : "model",
      parts: [{ text: getMsgText(msg) }],
    }))

    if (contents.length > 0 && contents[0].role !== "user") {
      const firstText = contents[0].parts[0].text
      contents[0] = { role: "user", parts: [{ text: (systemContent ? systemContent + "\n\n" : "") + "[Assistant]: " + firstText }] }
    } else if (systemContent && contents.length > 0) {
      contents[0].parts[0].text = systemContent + "\n\n" + contents[0].parts[0].text
    }

    const ai = new GoogleGenAI({ apiKey: key })
    const config: Record<string, any> = { responseModalities: ["TEXT"] }

    // Configure model reasoning / thinking features
    if (modelId.includes("gemini-4") || modelId.includes("gemini-3")) {
      config.thinkingConfig = { thinkingLevel: "high" }
    } else if (modelId.includes("gemini-2.5")) {
      config.thinkingConfig = { thinkingBudget: 8192 }
    }

    // Configure Google Search grounding for live market & job research
    const promptHasSearchIntent = chatMessages.some((m) => {
      const text = getMsgText(m).toLowerCase()
      return (
        text.includes("search") ||
        text.includes("latest") ||
        text.includes("jobs") ||
        text.includes("hiring") ||
        text.includes("salary") ||
        text.includes("recent") ||
        text.includes("google") ||
        text.includes("news")
      )
    })

    if (promptHasSearchIntent || modelId.includes("banana")) {
      config.tools = [{ googleSearch: {} }]
    }

    // Resolve target model ID
    const resolvedModel = modelId === "gemini-nano-banana-2.1"
      ? "gemini-2.5-flash"
      : modelId || "gemini-2.5-flash"

    let response: any
    try {
      response = await ai.models.generateContentStream({
        model: resolvedModel,
        config,
        contents,
      })
    } catch (genErr: any) {
      if (isQuotaOrCapacityError(genErr) || isModelNotFoundError(genErr)) {
        const fallbacks = GEMINI_FALLBACK_CANDIDATES.filter((m) => m !== resolvedModel)
        console.warn(`Primary model ${resolvedModel} hit capacity or unavailable error (${genErr?.message}), trying fallback models...`)
        let fbSuccess = false
        for (const fallbackModel of fallbacks) {
          try {
            console.warn(`Trying fallback model ${fallbackModel}...`)
            response = await ai.models.generateContentStream({
              model: fallbackModel,
              config: { responseModalities: ["TEXT"] },
              contents,
            })
            fbSuccess = true
            break
          } catch (fallbackErr: any) {
            console.warn(`Fallback model ${fallbackModel} failed:`, fallbackErr?.message)
          }
        }
        if (!fbSuccess) {
          return handleQuotaExceeded(clientMessages, isDemandError(genErr))
        }
      } else if (config.thinkingConfig || config.tools) {
        console.warn("Retrying generateContentStream without thinkingConfig/tools:", genErr?.message)
        try {
          response = await ai.models.generateContentStream({
            model: resolvedModel,
            config: { responseModalities: ["TEXT"] },
            contents,
          })
        } catch (retryErr: any) {
          if (isQuotaOrCapacityError(retryErr) || isModelNotFoundError(retryErr)) {
            const fallbacks = GEMINI_FALLBACK_CANDIDATES.filter((m) => m !== resolvedModel)
            console.warn(`Retry model ${resolvedModel} hit capacity or unavailable error, trying fallback models...`)
            let fbSuccess = false
            for (const fallbackModel of fallbacks) {
              try {
                response = await ai.models.generateContentStream({
                  model: fallbackModel,
                  config: { responseModalities: ["TEXT"] },
                  contents,
                })
                fbSuccess = true
                break
              } catch (fallbackErr: any) {
                console.warn(`Fallback model ${fallbackModel} failed:`, fallbackErr?.message)
              }
            }
            if (!fbSuccess) {
              return handleQuotaExceeded(clientMessages, isDemandError(retryErr))
            }
          } else {
            throw retryErr
          }
        }
      } else {
        const isKeyError =
          genErr?.statusCode === 400 ||
          genErr?.status === 400 ||
          genErr?.status === 401 ||
          genErr?.statusCode === 401 ||
          genErr?.message?.includes("API key not valid") ||
          genErr?.message?.includes("API_KEY_INVALID") ||
          genErr?.message?.includes("invalid_api_key")
        if (isKeyError) {
          return streamTextToResponse(async () => {
            throw genErr
          }, clientMessages, "google")
        }
        throw genErr
      }
    }

    const textId = generateId()
    const stream = createUIMessageStream({
      originalMessages: (clientMessages ?? []) as Parameters<typeof createUIMessageStream>[0]["originalMessages"],
      execute: async ({ writer }) => {
        writer.write({ type: "text-start", id: textId })
        try {
          for await (const chunk of response) {
            let delta = ""
            // Extract text from parts directly to avoid "there are non-text parts thoughtSignature" console warnings
            if (chunk?.candidates?.[0]?.content?.parts) {
              for (const part of chunk.candidates[0].content.parts) {
                if (part && typeof part.text === "string" && !part.thought) {
                  delta += part.text
                }
              }
            } else if (typeof chunk?.text === "string") {
              delta = chunk.text
            }
            if (delta) {
              writer.write({ type: "text-delta", id: textId, delta })
            }
          }
          writer.write({ type: "text-end", id: textId })
        } catch (err: any) {
          console.error("Error streaming from New Gemini:", err)
          const isKeyError =
            err?.statusCode === 400 ||
            err?.status === 400 ||
            err?.status === 401 ||
            err?.statusCode === 401 ||
            err?.message?.includes("API key not valid") ||
            err?.message?.includes("API_KEY_INVALID") ||
            err?.message?.includes("invalid_api_key")
          if (isKeyError) {
            writer.write({
              type: "error",
              error: {
                code: "INVALID_API_KEY",
                message: "Your API key is invalid or expired. Please update it in Settings → API Keys.",
                provider: "google",
                action: "settings/api-keys",
              },
            } as any)
          } else {
            writer.write({
              type: "error",
              error: {
                code: "STREAM_ERROR",
                message: "Failed to generate response. Please try again.",
                details: process.env.NODE_ENV === "development" ? err?.message : undefined,
              },
            } as any)
          }
        }
      },
    })
    return createUIMessageStreamResponse({ stream })
  } catch (error: unknown) {
    if (isQuotaOrCapacityError(error) || isModelNotFoundError(error)) {
      return handleQuotaExceeded(clientMessages, isDemandError(error))
    }
    console.error("Error with New Gemini model:", error)
    throw error
  }
}

// OpenAI handler
async function handleWithOpenAI(messages: any[], modelId: string, apiKey?: string) {
  try {
    const key = apiKey || process.env.OPENAI_API_KEY
    if (!key) {
      throw new Error("OpenAI API key is required. Please provide it in the UI or set OPENAI_API_KEY environment variable.")
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => "")
      throw new Error(`OpenAI API error: ${response.status} - ${errorText}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices[0]?.delta?.content
              if (text) write(text)
            } catch (e) {
              console.error("Error parsing OpenAI stream chunk:", e)
            }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with OpenAI model:", error)
    throw error
  }
}

// Anthropic handler (Messages API with streaming)
async function handleWithAnthropic(messages: any[], modelId: string, apiKey?: string) {
  try {
    const key = apiKey || process.env.ANTHROPIC_API_KEY
    if (!key) {
      throw new Error("Anthropic API key is required. Please provide it in the UI or set ANTHROPIC_API_KEY environment variable.")
    }

    const systemContent = (() => { const m = messages.find((x) => x.role === "system"); return m ? getMsgText(m) : "" })()
    const chatMessages = messages.filter((m) => m.role !== "system").map((msg) => ({
      role: msg.role === "assistant" ? "assistant" : "user",
      content: getMsgText(msg),
    }))

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: 8192,
        system: systemContent,
        messages: chatMessages,
        stream: true,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => "")
      throw new Error(`Anthropic API error: ${response.status} - ${errorText}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            try {
              const json = JSON.parse(data)
              if (json.type === "content_block_delta" && json.delta?.text) write(json.delta.text)
            } catch {
              // Ignore parse errors for event types like message_start
            }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with Anthropic model:", error)
    throw error
  }
}

// DeepSeek handler
async function handleWithDeepSeek(messages: any[], modelId: string, apiKey?: string) {
  try {
    const key = apiKey || process.env.DEEPSEEK_API_KEY
    if (!key) {
      throw new Error("DeepSeek API key is required. Please provide it in the UI or set DEEPSEEK_API_KEY environment variable.")
    }

    const response = await fetch("https://api.deepseek.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => "")
      throw new Error(`DeepSeek API error: ${response.status} - ${errorText}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices[0]?.delta?.content
              if (text) write(text)
            } catch (e) {
              console.error("Error parsing DeepSeek stream chunk:", e)
            }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with DeepSeek model:", error)
    throw error
  }
}

// Groq handler
async function handleWithGroq(messages: any[], modelId: string, apiKey?: string) {
  try {
    const key = apiKey || process.env.GROQ_API_KEY
    if (!key) {
      throw new Error("Groq API key is required. Please provide it in the UI or set GROQ_API_KEY environment variable.")
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => "")
      throw new Error(`Groq API error: ${response.status} - ${errorText}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices[0]?.delta?.content
              if (text) write(text)
            } catch (e) {
              console.error("Error parsing Groq stream chunk:", e)
            }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with Groq model:", error)
    throw error
  }
}

// Mistral handler
async function handleWithMistral(messages: any[], modelId: string, apiKey?: string) {
  try {
    const key = apiKey || process.env.MISTRAL_API_KEY
    if (!key) {
      throw new Error("Mistral API key is required. Please provide it in the UI or set MISTRAL_API_KEY environment variable.")
    }

    const payload = messages.map(msg => ({
      role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
      content: getMsgText(msg),
    }))

    let activeModel = modelId
    let response = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: activeModel,
        messages: payload,
        stream: true,
      }),
    })

    // If tier restriction occurs (code 1910, tier_not_allowed), auto-fallback to free/standard tier model
    if (!response.ok && (response.status === 403 || response.status === 404)) {
      const errorText = await response.text().catch(() => "")
      if (
        (errorText.includes("tier_not_allowed") || errorText.includes("1910") || response.status === 404) &&
        activeModel !== "mistral-small-latest"
      ) {
        console.warn(`Mistral model '${activeModel}' is restricted on this key tier (code 1910). Auto-falling back to 'mistral-small-latest'...`)
        activeModel = "mistral-small-latest"
        response = await fetch("https://api.mistral.ai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: activeModel,
            messages: payload,
            stream: true,
          }),
        })
      }

      // If still not ok after fallback, format a clear actionable error message
      if (!response.ok) {
        const secondErr = await response.text().catch(() => "")
        if (secondErr.includes("tier_not_allowed") || secondErr.includes("1910")) {
          throw new Error("This Mistral model is not included in your API key subscription tier. Please add billing credits at console.mistral.ai or switch to 'Mistral Small' / 'Ministral 8B'.")
        }
        throw new Error(`Mistral API error: ${response.status} - ${secondErr || errorText}`)
      }
    } else if (!response.ok) {
      const errorText = await response.text().catch(() => "")
      throw new Error(`Mistral API error: ${response.status} - ${errorText}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices[0]?.delta?.content
              if (text) write(text)
            } catch (e) {
              console.error("Error parsing Mistral stream chunk:", e)
            }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with Mistral model:", error)
    throw error
  }
}

// Together.ai handler
async function handleWithTogether(messages: any[], modelId: string, apiKey?: string) {
  try {
    const key = apiKey || process.env.TOGETHER_API_KEY
    if (!key) {
      throw new Error("Together.ai API key is required. Please provide it in the UI or set TOGETHER_API_KEY environment variable.")
    }

    const response = await fetch("https://api.together.xyz/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => "")
      throw new Error(`Together.ai error: ${response.status} - ${errorText}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices[0]?.delta?.content
              if (text) write(text)
            } catch { /* ignore */ }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with Together.ai model:", error)
    throw error
  }
}

// Cohere handler
async function handleWithCohere(messages: any[], modelId: string, apiKey?: string) {
  try {
    const key = apiKey || process.env.COHERE_API_KEY
    if (!key) {
      throw new Error("Cohere API key is required. Please provide it in the UI or set COHERE_API_KEY environment variable.")
    }

    const response = await fetch("https://api.cohere.ai/v1/chat", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        message: getMsgText(messages[messages.length - 1] ?? {}),
        stream: true,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => "")
      throw new Error(`Cohere API error: ${response.status} - ${errorText}`)
    }

    return new Response(response.body)
  } catch (error) {
    console.error("Error with Cohere model:", error)
    throw error
  }
}

// Perplexity handler
async function handleWithPerplexity(messages: any[], modelId: string, apiKey?: string) {
  try {
    const key = apiKey || process.env.PERPLEXITY_API_KEY
    if (!key) {
      throw new Error("Perplexity API key is required. Please provide it in the UI or set PERPLEXITY_API_KEY environment variable.")
    }

    const response = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => "")
      throw new Error(`Perplexity API error: ${response.status} - ${errorText}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices[0]?.delta?.content
              if (text) write(text)
            } catch { /* ignore */ }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with Perplexity model:", error)
    throw error
  }
}

// Fireworks handler
async function handleWithFireworks(messages: any[], modelId: string, apiKey?: string) {
  try {
    const key = apiKey || process.env.FIREWORKS_API_KEY
    if (!key) {
      throw new Error("Fireworks API key is required. Please provide it in the UI or set FIREWORKS_API_KEY environment variable.")
    }

    const response = await fetch("https://api.fireworks.ai/inference/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => "")
      throw new Error(`Fireworks API error: ${response.status} - ${errorText}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices[0]?.delta?.content
              if (text) write(text)
            } catch { /* ignore */ }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with Fireworks model:", error)
    throw error
  }
}

// Hugging Face handler
async function handleWithHuggingFace(
  messages: any[],
  modelId: string,
  apiKey?: string,
  customModel?: string,
  customEndpoint?: string,
  customHeaders?: string,
  /** UI model id from /api/chat body (e.g. Hub preset `Qwen/...`) when `modelId` is `streaming`. */
  uiResolvedModelId?: string,
) {
  try {
    const hubFromUi =
      typeof uiResolvedModelId === "string" &&
      uiResolvedModelId.includes("/") &&
      !["hf-custom-hub-aisdk", "openai-compatible-aisdk"].includes(uiResolvedModelId)
        ? uiResolvedModelId
        : undefined
    const model = (typeof customModel === "string" && customModel.trim()) || hubFromUi || "meta-llama/Llama-3.1-8B-Instruct"

    // Get API key from UI or environment
    const hfToken = apiKey || process.env.HUGGINGFACE_API_KEY

    if (!hfToken) {
      throw new Error("Hugging Face API key is required. Please provide it in the UI or set HUGGINGFACE_API_KEY environment variable.")
    }

    // Create InferenceClient instance
    const client = new InferenceClient(hfToken)

    // Handle different Hugging Face configuration types
    switch (modelId) {
      case "endpoint":
        // Endpoint-based chat completion
        if (!customEndpoint) {
          throw new Error("Custom endpoint is required for endpoint-based Hugging Face models")
        }

        const endpointClient = client.endpoint(customEndpoint)
        const endpointResponse = await endpointClient.chatCompletion({
          model: model,
          messages: messages.map(msg => ({
            role: msg.role === "assistant" ? "assistant" : "user",
            content: getMsgText(msg),
          })),
        })

        const endpointContent = endpointResponse.choices[0]?.message?.content || "No response generated"
        return new Response(endpointContent, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
          },
        })

      case "model":
        // Standard chat completion API
        const modelResponse = await client.chatCompletion({
          model: model,
          messages: messages.map(msg => ({
            role: msg.role === "assistant" ? "assistant" : "user",
            content: getMsgText(msg),
          })),
        })

        const modelContent = modelResponse.choices[0]?.message?.content || "No response generated"
        return new Response(modelContent, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
          },
        })

      case "streaming":
        return streamTextToResponse(async (write) => {
          for await (const chunk of client.chatCompletionStream({
            model: model,
            messages: messages.map(msg => ({
              role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
              content: getMsgText(msg),
            })),
          })) {
            const content = chunk.choices[0]?.delta?.content
            if (content) write(content)
          }
        })

      case "provider":
        // Provider-based chat completion
        let provider = undefined
        if (customHeaders) {
          try {
            const parsedHeaders = JSON.parse(customHeaders)
            if (parsedHeaders.provider) {
              provider = parsedHeaders.provider
            }
          } catch (error) {
            console.warn("Invalid custom headers format:", error)
          }
        }

        if (!provider) {
          throw new Error("Provider is required for provider-based Hugging Face models")
        }

        const providerResponse = await client.chatCompletion({
          model: model,
          messages: messages.map(msg => ({
            role: msg.role === "assistant" ? "assistant" : "user",
            content: getMsgText(msg),
          })),
          provider: provider,
        })

        const providerContent = providerResponse.choices[0]?.message?.content || "No response generated"
        return new Response(providerContent, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
          },
        })

      default:
        throw new Error(`Unsupported Hugging Face model type: ${modelId}`)
    }
  } catch (error) {
    console.error("Error with Hugging Face model:", error)
    throw error
  }
}

// Local model handler
async function handleWithLocal(
  messages: any[],
  modelId: string,
  apiKey: string | undefined,
  customEndpoint?: string,
  customModel?: string,
  customHeaders?: string,
  customAuth?: "bearer" | "api-key" | "custom" | "none",
) {
  try {
    const endpoint = customEndpoint || "http://localhost:8000/v1/chat/completions"
    const model = customModel || "local-model"

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    }

    // Handle different authentication methods
    if (customAuth === "bearer" && apiKey) {
      headers["Authorization"] = `Bearer ${apiKey}`
    } else if (customAuth === "api-key" && apiKey) {
      headers["X-API-Key"] = apiKey
    } else if (customAuth === "custom" && customHeaders) {
      try {
        const parsedHeaders = JSON.parse(customHeaders)
        Object.assign(headers, parsedHeaders)
      } catch (error) {
        console.warn("Invalid custom headers format:", error)
      }
    }

    // Add custom headers if provided
    if (customHeaders && customAuth !== "custom") {
      try {
        const parsedHeaders = JSON.parse(customHeaders)
        Object.assign(headers, parsedHeaders)
      } catch (error) {
        console.warn("Invalid custom headers format:", error)
      }
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: model,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      throw new Error(`Local API error: ${response.status}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices[0]?.delta?.content
              if (text) write(text)
            } catch { /* ignore */ }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with Local model:", error)
    throw error
  }
}

// Ollama handler
async function handleWithOllama(
  messages: any[],
  modelId: string,
  apiKey: string | undefined,
  customEndpoint?: string,
  customModel?: string,
) {
  try {
    const endpoint = customEndpoint || "http://127.0.0.1:11434"
    const model = customModel || "llama3.1:8b"

    const response = await fetch(`${endpoint}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.status}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            try {
              const json = JSON.parse(data)
              const text = json.message?.content
              if (text) write(text)
            } catch { /* ignore */ }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with Ollama model:", error)
    throw error
  }
}

// LM Studio handler
async function handleWithLMStudio(
  messages: any[],
  modelId: string,
  apiKey: string | undefined,
  customEndpoint?: string,
  customModel?: string,
) {
  try {
    const endpoint = customEndpoint || "http://localhost:1234"
    const model = customModel || "local-model"

    const response = await fetch(`${endpoint}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      throw new Error(`LM Studio API error: ${response.status}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices[0]?.delta?.content
              if (text) write(text)
            } catch { /* ignore */ }
          }
        }
      }
    })
  } catch (error) {
    console.error("Error with LM Studio model:", error)
    throw error
  }
}

// OpenAI-like handler
async function handleWithOpenAILike(
  messages: any[],
  modelId: string,
  apiKey: string | undefined,
  customEndpoint?: string,
  customModel?: string,
  clientMessages?: unknown[],
  customHeaders?: Record<string, string>,
  customAuth?: string,
) {
  const rawEndpoint = (customEndpoint || "http://localhost:8000").trim().replace(/\/+$/, "")
  let targetUrl = rawEndpoint
  if (targetUrl.endsWith("/chat/completions")) {
    // already full URL
  } else if (targetUrl.endsWith("/v1")) {
    targetUrl = `${targetUrl}/chat/completions`
  } else {
    targetUrl = `${targetUrl}/v1/chat/completions`
  }

  const model = customModel || modelId || "local-model"

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(customHeaders || {}),
  }

  const effectiveAuth = customAuth || (apiKey ? `Bearer ${apiKey}` : "")
  if (effectiveAuth) {
    headers["Authorization"] = effectiveAuth.startsWith("Bearer ") || effectiveAuth.startsWith("Basic ")
      ? effectiveAuth
      : `Bearer ${effectiveAuth}`
  }

  const requestBodyStr = JSON.stringify({
    model: model,
    messages: messages.map(msg => ({
      role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
      content: getMsgText(msg) || " ",
    })),
    stream: true,
  })
  console.log(`[handleWithOpenAILike] Sending request to ${targetUrl}. Body length: ${requestBodyStr.length} chars`)

  // Add a 180-second timeout to allow upstream Ollama sufficient time during heavy workloads
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 180000)

  try {
    const response = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: requestBodyStr,
      signal: controller.signal,
    })
    clearTimeout(timeoutId)

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`OpenAI-like API error ${response.status}:`, errorText)
      let cleanError = errorText
      if (cleanError.includes("<html") || cleanError.includes("504 Gateway")) {
        cleanError = "The AI provider took too long to respond (Gateway Timeout). Please try again later or select a different model."
      } else if (cleanError.length > 200) {
        cleanError = cleanError.substring(0, 200) + "..."
      }
      throw new Error(`OpenAI-like API error: ${response.status} - ${cleanError}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      let fullBodyAccumulator = ""
      let hasWrittenAnyText = false

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        fullBodyAccumulator += chunk
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          const trimmed = line.trim()
          if (trimmed.startsWith("data:")) {
            const data = trimmed.slice(5).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.text
              if (text) {
                write(text)
                hasWrittenAnyText = true
              }
            } catch { /* ignore */ }
          }
        }
      }

      // Fallback: if upstream returned a non-streaming JSON payload instead of SSE
      if (!hasWrittenAnyText && fullBodyAccumulator.trim()) {
        try {
          const json = JSON.parse(fullBodyAccumulator.trim())
          const text = json.choices?.[0]?.message?.content ?? json.choices?.[0]?.text ?? json.response
          if (text) {
            write(text)
          }
        } catch { /* ignore */ }
      }
    }, clientMessages)
  } catch (error: any) {
    clearTimeout(timeoutId)
    if (error.name === 'AbortError') {
      console.error("OpenAI-like API error: Request timed out after 180 seconds")
      throw new Error("OpenAI-like API error: 504 - The AI provider took too long to respond (Gateway Timeout). Please try again later or select a different model.")
    }
    console.error("Error with OpenAI-like model:", error)
    throw error
  }
}

// Lingo AI handler
// Cedz / Ollama-style generate API: POST /api/generate with { model, prompt, stream: true }
async function handleWithCedz(
  messages: any[],
  modelId: string,
  baseUrl?: string,
  clientMessages?: unknown[],
) {
  const url = (baseUrl || process.env.CEDZ_API_URL || "").replace(/\/$/, "")
  if (!url) {
    throw new Error("Cedz API URL is required. Set CEDZ_API_URL in .env or provide the endpoint in the Cedz model settings (e.g. https://your-ngrok-url.ngrok-free.app).")
  }
  // Accept either a base URL (https://host) or a full generate URL (https://host/api/generate)
  const generateUrl = url.endsWith("/api/generate") ? url : `${url}/api/generate`
  const systemMsg = messages.find((m) => m.role === "system")
  const systemContent = systemMsg ? getMsgText(systemMsg) : ""
  const chatMessages = messages.filter((m) => m.role !== "system")
  const promptParts: string[] = []
  if (systemContent) promptParts.push(`System: ${systemContent}`)
  for (const msg of chatMessages) {
    const role = msg.role === "user" ? "User" : "Assistant"
    promptParts.push(`${role}: ${getMsgText(msg)}`)
  }
  const prompt = promptParts.join("\n\n")
  const response = await fetch(generateUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
    },
    body: JSON.stringify({ model: modelId, prompt, stream: true }),
  })
  if (!response.ok) {
    const errText = await response.text().catch(() => "")
    console.error("Cedz API error", {
      status: response.status,
      url: generateUrl,
      model: modelId,
      body: errText?.slice?.(0, 2000) ?? errText,
    })
    throw new Error(`Cedz API error: ${response.status} - ${errText}`)
  }
  const textId = generateId()
  const stream = createUIMessageStream({
    originalMessages: (clientMessages ?? []) as Parameters<typeof createUIMessageStream>[0]["originalMessages"],
    execute: async ({ writer }) => {
      writer.write({ type: "text-start", id: textId })
      const reader = response.body?.getReader()
      if (reader) {
        const dec = new TextDecoder()
        let buf = ""
        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            buf += dec.decode(value, { stream: true })
            const lines = buf.split("\n")
            buf = lines.pop() || ""
            for (const line of lines) {
              const t = line.trim()
              if (!t) continue
              try {
                const j = JSON.parse(t)
                // Cedz/Ollama NDJSON: emit only response (visible reply); skip thinking
                if (typeof j.response === "string" && j.response) writer.write({ type: "text-delta", id: textId, delta: j.response })
                else if (typeof j.token === "string" && j.token) writer.write({ type: "text-delta", id: textId, delta: j.token })
              } catch (_err) {
                if (!t.startsWith("data:") && !t.startsWith("{")) writer.write({ type: "text-delta", id: textId, delta: t + "\n" })
              }
            }
          }
          if (buf.trim()) {
            try {
              const j = JSON.parse(buf)
              if (typeof j.response === "string" && j.response) writer.write({ type: "text-delta", id: textId, delta: j.response })
            } catch (_err) {
              writer.write({ type: "text-delta", id: textId, delta: buf })
            }
          }
        } catch (e) {
          console.error("Cedz stream read error:", e)
          throw e
        }
      }
      writer.write({ type: "text-end", id: textId })
    },
  })
  return createUIMessageStreamResponse({ stream })
}

async function handleWithLingoAI(
  messages: any[],
  modelId: string,
  apiKey: string | undefined,
  customModel?: string,
  clientMessages?: unknown[],
) {
  try {
    const endpoint = process.env.LINGOAI || "http://model.yakkshit.com/api/chat/completions"
    const model = customModel || "resume-model-v1"

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    }

    if (apiKey) {
      headers["Authorization"] = `Bearer ${apiKey}`
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: model,
        messages: messages.map(msg => ({
          role: msg.role === "system" ? "system" : msg.role === "assistant" ? "assistant" : "user",
          content: getMsgText(msg),
        })),
        stream: true,
      }),
    })

    if (!response.ok) {
      throw new Error(`Lingo AI API error: ${response.status}`)
    }

    return streamTextToResponse(async (write) => {
      const reader = response.body?.getReader()
      if (!reader) return
      let partial = ""
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = new TextDecoder().decode(value)
        const lines = (partial + chunk).split("\n")
        partial = lines.pop() || ""
        for (const line of lines) {
          const trimmed = line.trim()
          if (trimmed.startsWith("data:")) {
            const data = trimmed.slice(5).trim()
            if (data === "[DONE]") continue
            try {
              const json = JSON.parse(data)
              const text = json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.text ?? json.response
              if (text) write(text)
            } catch { /* ignore */ }
          }
        }
      }
    }, clientMessages)
  } catch (error) {
    console.error("Error with Lingo AI model:", error)
    throw error
  }
}

function handleQuotaExceeded(clientMessages?: unknown[], isDemand = false) {
  const demandResponses = [
    "Google's AI model is currently experiencing temporary high demand spikes. Here are immediate insights tailored for your career and application goals:\n\n1. Ensure your most recent achievements quantify impact with measurable metrics\n2. Highlight core technical proficiencies matching target role requirements\n3. Keep your executive summary crisp and compelling\n\nTip: You can also switch to another model (such as Gemini 2.0 Flash or Claude) in the model picker.",
    "The selected AI service is temporarily experiencing a demand spike. Consider these quick career recommendations:\n\n- Tailor your bullet points using the Action Verb + Context + Result formula\n- Align your project portfolio with relevant technologies\n- Review keywords from your target job description\n\nPlease try sending your message again in a moment, or select an alternative model in the menu.",
  ]
  const list = isDemand ? demandResponses : MOCK_RESPONSES
  const mockResponse = list[Math.floor(Math.random() * list.length)]
  return streamTextToResponse(async (write) => {
    const chunks = mockResponse.split(". ")
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i] + (i < chunks.length - 1 ? ". " : "")
      write(chunk)
      await new Promise((r) => setTimeout(r, 60))
    }
  }, clientMessages)
}