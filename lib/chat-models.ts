import { sortModels } from "@/lib/sorting";

/**
 * Curated AI model IDs supported by this project (stable APIs).
 * Grouped by provider for the UI with full capability intelligence.
 */
export const CHAT_MODELS_BY_PROVIDER: Record<string, readonly string[]> = {
  "Cedz": ["cedz-qwen3-8b", "cedz-llama3-8b", "cedz-custom"],
  "Lingo AI": ["lingo-ai"],
  "Google Gemini": [
    "gemini-4-argon",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.7-pro",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-pro-preview",
    "gemini-3.1-flash-image-preview",
    "gemini-3.1-flash-lite-preview",
    "gemini-3-pro-preview",
    "gemini-3-pro-image-preview",
    "gemini-3-flash-preview",
    "gemini-2.5-pro",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash-lite-preview-06-17",
    "gemini-2.0-flash",
    "gemini-2.0-pro",
    "gemini-nano-banana-2.1",
  ],
  "Google Vertex": [
    "vertex/gemini-4-argon",
    "vertex/gemini-3.8-flash",
    "vertex/gemini-3.1-pro-preview",
    "vertex/gemini-3-pro-preview",
    "vertex/gemini-2.5-pro",
    "vertex/gemini-2.5-flash",
  ],
  "OpenAI": [
    "gpt-6-astra",
    "gpt-6.1-sol",
    "gpt-6-luna",
    "gpt-6-sol",
    "gpt-5.6",
    "gpt-5.6-luna",
    "gpt-5.6-sol",
    "gpt-5.6-terra",
    "gpt-5.5",
    "gpt-5.4-mini",
    "gpt-5.4-nano",
    "gpt-5.2-pro",
    "gpt-5.2",
    "gpt-5.1",
    "gpt-5.1-codex",
    "gpt-5",
    "gpt-5-mini",
    "gpt-4.1",
    "gpt-4.1-mini",
    "gpt-4o",
    "gpt-4o-mini",
    "o3-mini",
    "o1",
    "gpt-4-turbo",
    "gpt-3.5-turbo",
  ],
  "Anthropic Claude": [
    "claude-opus-5-5",
    "claude-sonnet-5-5",
    "claude-sonnet-5",
    "claude-haiku-5-5",
    "claude-fable-5-1",
    "claude-fable-5",
    "claude-opus-4-8",
    "claude-opus-4-7",
    "claude-opus-4-6",
    "claude-sonnet-4-6",
    "claude-opus-4-5",
    "claude-sonnet-4-5",
    "claude-haiku-4-5",
    "claude-opus-4-1",
    "claude-sonnet-4-0",
    "claude-3-7-sonnet",
    "claude-3-5-sonnet",
    "claude-3-5-haiku",
    "claude-3-opus",
  ],
  "xAI Grok": [
    "grok-4.6",
    "grok-4.5",
    "grok-4-fast-reasoning",
    "grok-4",
    "grok-3",
    "grok-3-mini",
  ],
  "DeepSeek": [
    "deepseek-v4-flash-vision-exp",
    "deepseek-v4-flash",
    "deepseek-v4-pro",
    "deepseek-v3.2",
    "deepseek-v3",
    "deepseek-chat",
    "deepseek-reasoner",
  ],
  "Moonshot AI (Kimi)": [
    "kimi-k3",
    "kimi-k2.7-code",
    "kimi-k2.6",
  ],
  "Groq": [
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "deepseek-r1-distill-llama-70b",
    "qwen-qwq-32b",
    "openai/gpt-oss-120b",
  ],
  "Mistral": [
    "pixtral-large-latest",
    "mistral-large-latest",
    "magistral-medium-2506",
    "magistral-small-2506",
    "mistral-small-latest",
    "ministral-8b-latest",
  ],
  "Cohere": [
    "command-a-03-2025",
    "command-a-reasoning-08-2025",
    "command-r-plus",
    "command-r",
  ],
  "Together AI": [
    "meta-llama/Meta-Llama-3.3-70B-Instruct-Turbo",
    "Qwen/Qwen2.5-72B-Instruct-Turbo",
    "deepseek-ai/DeepSeek-V3",
    "mistralai/Mixtral-8x22B-Instruct-v0.1",
  ],
  "Fireworks": [
    "accounts/fireworks/models/deepseek-r1",
    "accounts/fireworks/models/deepseek-v3",
    "accounts/fireworks/models/llama-v3p3-70b-instruct",
    "accounts/fireworks/models/qwen2-vl-72b-instruct",
  ],
  "Alibaba": [
    "qwen3-max",
    "qwen-plus",
  ],
  "DeepInfra": [
    "meta-llama/Llama-4-Maverick-17B-128E-Instruct-FP8",
    "meta-llama/Llama-4-Scout-17B-16E-Instruct",
    "meta-llama/Llama-3.3-70B-Instruct",
    "deepseek-ai/DeepSeek-V3",
    "deepseek-ai/DeepSeek-R1",
    "Qwen/QwQ-32B",
  ],
  "Cerebras": [
    "gpt-oss-120b",
    "gemma-4-31b",
  ],
  "Hugging Face": [
    "meta-llama/Llama-3.1-8B-Instruct",
    "moonshotai/Kimi-K2-Instruct",
    "huggingface-endpoint",
    "huggingface-model",
    "huggingface-streaming",
    "huggingface-provider",
  ],
  "Baseten": [
    "Qwen/Qwen3-235B-A22B-Instruct-2507",
    "deepseek-ai/DeepSeek-V3.1",
    "moonshotai/Kimi-K2-Instruct-0905",
  ],
  "Local / Custom": ["local-custom", "ollama-local", "lmstudio-local", "openai-like-local"],
} as const;

export const CHAT_MODEL_IDS = Object.values(CHAT_MODELS_BY_PROVIDER).flat() as readonly string[];

export type ChatModelId = (typeof CHAT_MODEL_IDS)[number];

// Use a stable, non-deprecated default Gemini model
export const DEFAULT_CHAT_MODEL: ChatModelId = "gemini-2.5-flash";

export interface AvailableModel {
  value: string;
  label: string;
  provider: string;
}

export interface ProviderConfig {
  envKey: string;
  settingsTab: string;
  label: string;
  aliases?: readonly string[];
}

export const PROVIDER_CONFIG: Record<string, ProviderConfig> = {
  google: { envKey: "GOOGLE_GENERATIVE_AI_API_KEY", settingsTab: "api-keys", label: "Google Gemini", aliases: ["gemini", "Google", "Google Gemini", "vertex", "Google Vertex"] },
  openai: { envKey: "OPENAI_API_KEY", settingsTab: "api-keys", label: "OpenAI", aliases: ["OpenAI", "openai-compatible"] },
  anthropic: { envKey: "ANTHROPIC_API_KEY", settingsTab: "api-keys", label: "Anthropic", aliases: ["Anthropic", "Anthropic Claude"] },
  deepseek: { envKey: "DEEPSEEK_API_KEY", settingsTab: "api-keys", label: "DeepSeek", aliases: ["DeepSeek"] },
  groq: { envKey: "GROQ_API_KEY", settingsTab: "api-keys", label: "Groq", aliases: ["Groq"] },
  mistral: { envKey: "MISTRAL_API_KEY", settingsTab: "api-keys", label: "Mistral", aliases: ["Mistral"] },
  xai: { envKey: "XAI_API_KEY", settingsTab: "api-keys", label: "xAI", aliases: ["xAI", "xAI Grok", "grok"] },
  together: { envKey: "TOGETHER_API_KEY", settingsTab: "api-keys", label: "Together AI", aliases: ["Together AI", "togetherai"] },
  cohere: { envKey: "COHERE_API_KEY", settingsTab: "api-keys", label: "Cohere", aliases: ["Cohere"] },
  perplexity: { envKey: "PERPLEXITY_API_KEY", settingsTab: "api-keys", label: "Perplexity", aliases: ["Perplexity"] },
  fireworks: { envKey: "FIREWORKS_API_KEY", settingsTab: "api-keys", label: "Fireworks", aliases: ["Fireworks"] },
  huggingface: { envKey: "HUGGINGFACE_API_KEY", settingsTab: "api-keys", label: "Hugging Face", aliases: ["Hugging Face", "hf"] },
  moonshot: { envKey: "MOONSHOT_API_KEY", settingsTab: "api-keys", label: "Moonshot AI", aliases: ["Moonshot AI", "Moonshot AI (Kimi)", "kimi"] },
  alibaba: { envKey: "ALIBABA_API_KEY", settingsTab: "api-keys", label: "Alibaba", aliases: ["Alibaba", "qwen"] },
  deepinfra: { envKey: "DEEPINFRA_API_KEY", settingsTab: "api-keys", label: "DeepInfra", aliases: ["DeepInfra"] },
  cerebras: { envKey: "CEREBRAS_API_KEY", settingsTab: "api-keys", label: "Cerebras", aliases: ["Cerebras"] },
  baseten: { envKey: "BASETEN_API_KEY", settingsTab: "api-keys", label: "Baseten", aliases: ["Baseten"] },
};

// Feature flags for hosted and beta models
export const HOSTED_PROVIDER_ENABLED =
  process.env.NEXT_PUBLIC_HOSTED_PROVIDER_ENABLED === "true" ||
  process.env.HOSTED_PROVIDER_ENABLED === "true";

export const BETA_MODELS_ENABLED =
  process.env.NEXT_PUBLIC_BETA_MODELS_ENABLED === "true" ||
  process.env.BETA_MODELS_ENABLED === "true";

const RAW_AVAILABLE_MODELS: AvailableModel[] = [
  // Google Gemini
  { value: "gemini-4-argon", label: "Gemini 4 Argon (Flagship Reasoning)", provider: "Google" },
  { value: "gemini-3.8-flash", label: "Gemini 3.8 Flash (Next Gen)", provider: "Google" },
  { value: "gemini-3.7-flash", label: "Gemini 3.7 Flash", provider: "Google" },
  { value: "gemini-3.7-pro", label: "Gemini 3.7 Pro", provider: "Google" },
  { value: "gemini-3.6-flash", label: "Gemini 3.6 Flash", provider: "Google" },
  { value: "gemini-3.5-flash", label: "Gemini 3.5 Flash", provider: "Google" },
  { value: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite", provider: "Google" },
  { value: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro Preview", provider: "Google" },
  { value: "gemini-3.1-flash-image-preview", label: "Gemini 3.1 Flash Image", provider: "Google" },
  { value: "gemini-3.1-flash-lite-preview", label: "Gemini 3.1 Flash Lite", provider: "Google" },
  { value: "gemini-3-pro-preview", label: "Gemini 3.0 Pro Preview", provider: "Google" },
  { value: "gemini-3-pro-image-preview", label: "Gemini 3.0 Pro Image", provider: "Google" },
  { value: "gemini-3-flash-preview", label: "Gemini 3.0 Flash Preview", provider: "Google" },
  { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro", provider: "Google" },
  { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash", provider: "Google" },
  { value: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite", provider: "Google" },
  { value: "gemini-2.5-flash-lite-preview-06-17", label: "Gemini 2.5 Flash Lite (06-17)", provider: "Google" },
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash", provider: "Google" },
  { value: "gemini-2.0-pro", label: "Gemini 2.0 Pro", provider: "Google" },
  { value: "gemini-nano-banana-2.1", label: "Gemini Nano Banana 2.1", provider: "Google" },

  // Google Vertex
  { value: "vertex/gemini-4-argon", label: "Gemini 4 Argon (Vertex)", provider: "Google Vertex" },
  { value: "vertex/gemini-3.8-flash", label: "Gemini 3.8 Flash (Vertex)", provider: "Google Vertex" },
  { value: "vertex/gemini-3.1-pro-preview", label: "Gemini 3.1 Pro (Vertex)", provider: "Google Vertex" },
  { value: "vertex/gemini-3-pro-preview", label: "Gemini 3.0 Pro (Vertex)", provider: "Google Vertex" },
  { value: "vertex/gemini-2.5-pro", label: "Gemini 2.5 Pro (Vertex)", provider: "Google Vertex" },
  { value: "vertex/gemini-2.5-flash", label: "Gemini 2.5 Flash (Vertex)", provider: "Google Vertex" },

  // OpenAI
  { value: "gpt-6-astra", label: "GPT-6 Astra (Preview)", provider: "OpenAI" },
  { value: "gpt-6.1-sol", label: "GPT-6.1 Sol", provider: "OpenAI" },
  { value: "gpt-6-luna", label: "GPT-6 Luna", provider: "OpenAI" },
  { value: "gpt-6-sol", label: "GPT-6 Sol", provider: "OpenAI" },
  { value: "gpt-5.6", label: "GPT-5.6", provider: "OpenAI" },
  { value: "gpt-5.6-luna", label: "GPT-5.6 Luna", provider: "OpenAI" },
  { value: "gpt-5.6-sol", label: "GPT-5.6 Sol", provider: "OpenAI" },
  { value: "gpt-5.6-terra", label: "GPT-5.6 Terra", provider: "OpenAI" },
  { value: "gpt-5.5", label: "GPT-5.5", provider: "OpenAI" },
  { value: "gpt-5.4-mini", label: "GPT-5.4 Mini", provider: "OpenAI" },
  { value: "gpt-5.4-nano", label: "GPT-5.4 Nano", provider: "OpenAI" },
  { value: "gpt-5.2-pro", label: "GPT-5.2 Pro", provider: "OpenAI" },
  { value: "gpt-5.2", label: "GPT-5.2", provider: "OpenAI" },
  { value: "gpt-5.1", label: "GPT-5.1", provider: "OpenAI" },
  { value: "gpt-5.1-codex", label: "GPT-5.1 Codex", provider: "OpenAI" },
  { value: "gpt-5", label: "GPT-5", provider: "OpenAI" },
  { value: "gpt-5-mini", label: "GPT-5 Mini", provider: "OpenAI" },
  { value: "gpt-4.1", label: "GPT-4.1", provider: "OpenAI" },
  { value: "gpt-4.1-mini", label: "GPT-4.1 Mini", provider: "OpenAI" },
  { value: "gpt-4o", label: "GPT-4o", provider: "OpenAI" },
  { value: "gpt-4o-mini", label: "GPT-4o Mini", provider: "OpenAI" },
  { value: "o3-mini", label: "o3 Mini", provider: "OpenAI" },
  { value: "o1", label: "o1 Reasoning", provider: "OpenAI" },
  { value: "gpt-4-turbo", label: "GPT-4 Turbo", provider: "OpenAI" },

  // Anthropic Claude
  { value: "claude-opus-5-5", label: "Claude Opus 5.5", provider: "Anthropic" },
  { value: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", provider: "Anthropic" },
  { value: "claude-sonnet-5", label: "Claude Sonnet 5", provider: "Anthropic" },
  { value: "claude-haiku-5-5", label: "Claude Haiku 5.5", provider: "Anthropic" },
  { value: "claude-fable-5-1", label: "Claude Fable 5.1", provider: "Anthropic" },
  { value: "claude-fable-5", label: "Claude Fable 5", provider: "Anthropic" },
  { value: "claude-opus-4-8", label: "Claude Opus 4.8", provider: "Anthropic" },
  { value: "claude-opus-4-7", label: "Claude Opus 4.7", provider: "Anthropic" },
  { value: "claude-opus-4-6", label: "Claude Opus 4.6", provider: "Anthropic" },
  { value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", provider: "Anthropic" },
  { value: "claude-opus-4-5", label: "Claude Opus 4.5", provider: "Anthropic" },
  { value: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", provider: "Anthropic" },
  { value: "claude-haiku-4-5", label: "Claude Haiku 4.5", provider: "Anthropic" },
  { value: "claude-opus-4-1", label: "Claude Opus 4.1", provider: "Anthropic" },
  { value: "claude-sonnet-4-0", label: "Claude Sonnet 4.0", provider: "Anthropic" },
  { value: "claude-3-7-sonnet", label: "Claude 3.7 Sonnet", provider: "Anthropic" },
  { value: "claude-3-5-sonnet", label: "Claude 3.5 Sonnet", provider: "Anthropic" },
  { value: "claude-3-5-haiku", label: "Claude 3.5 Haiku", provider: "Anthropic" },

  // xAI Grok
  { value: "grok-4.6", label: "Grok 4.6", provider: "xAI" },
  { value: "grok-4.5", label: "Grok 4.5", provider: "xAI" },
  { value: "grok-4-fast-reasoning", label: "Grok 4 Fast Reasoning", provider: "xAI" },
  { value: "grok-4", label: "Grok 4", provider: "xAI" },
  { value: "grok-3", label: "Grok 3", provider: "xAI" },
  { value: "grok-3-mini", label: "Grok 3 Mini", provider: "xAI" },

  // DeepSeek
  { value: "deepseek-v4-flash-vision-exp", label: "DeepSeek V4 Flash Vision", provider: "DeepSeek" },
  { value: "deepseek-v4-flash", label: "DeepSeek V4 Flash", provider: "DeepSeek" },
  { value: "deepseek-v4-pro", label: "DeepSeek V4 Pro", provider: "DeepSeek" },
  { value: "deepseek-v3.2", label: "DeepSeek V3.2", provider: "DeepSeek" },
  { value: "deepseek-v3", label: "DeepSeek V3", provider: "DeepSeek" },
  { value: "deepseek-chat", label: "DeepSeek Chat (V3)", provider: "DeepSeek" },
  { value: "deepseek-reasoner", label: "DeepSeek R1", provider: "DeepSeek" },

  // Moonshot AI (Kimi)
  { value: "kimi-k3", label: "Kimi K3", provider: "Moonshot AI" },
  { value: "kimi-k2.7-code", label: "Kimi K2.7 Code", provider: "Moonshot AI" },
  { value: "kimi-k2.6", label: "Kimi K2.6", provider: "Moonshot AI" },

  // Groq
  { value: "meta-llama/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout (Groq)", provider: "Groq" },
  { value: "llama-3.3-70b-versatile", label: "Llama 3.3 70B", provider: "Groq" },
  { value: "llama-3.1-8b-instant", label: "Llama 3.1 8B", provider: "Groq" },
  { value: "deepseek-r1-distill-llama-70b", label: "DeepSeek R1 (Groq)", provider: "Groq" },
  { value: "qwen-qwq-32b", label: "Qwen QwQ 32B (Groq)", provider: "Groq" },
  { value: "openai/gpt-oss-120b", label: "GPT-OSS 120B (Groq)", provider: "Groq" },

  // Mistral
  { value: "pixtral-large-latest", label: "Pixtral Large", provider: "Mistral" },
  { value: "mistral-large-latest", label: "Mistral Large", provider: "Mistral" },
  { value: "magistral-medium-2506", label: "Magistral Medium", provider: "Mistral" },
  { value: "magistral-small-2506", label: "Magistral Small", provider: "Mistral" },
  { value: "mistral-small-latest", label: "Mistral Small", provider: "Mistral" },
  { value: "ministral-8b-latest", label: "Ministral 8B", provider: "Mistral" },

  // Cohere
  { value: "command-a-03-2025", label: "Command A", provider: "Cohere" },
  { value: "command-a-reasoning-08-2025", label: "Command A Reasoning", provider: "Cohere" },
  { value: "command-r-plus", label: "Command R+", provider: "Cohere" },
  { value: "command-r", label: "Command R", provider: "Cohere" },

  // Together AI
  { value: "meta-llama/Meta-Llama-3.3-70B-Instruct-Turbo", label: "Llama 3.3 70B Turbo", provider: "Together AI" },
  { value: "Qwen/Qwen2.5-72B-Instruct-Turbo", label: "Qwen 2.5 72B Turbo", provider: "Together AI" },
  { value: "deepseek-ai/DeepSeek-V3", label: "DeepSeek V3 (Together)", provider: "Together AI" },
  { value: "mistralai/Mixtral-8x22B-Instruct-v0.1", label: "Mixtral 8x22B", provider: "Together AI" },

  // Fireworks
  { value: "accounts/fireworks/models/deepseek-r1", label: "DeepSeek R1 (Fireworks)", provider: "Fireworks" },
  { value: "accounts/fireworks/models/deepseek-v3", label: "DeepSeek V3 (Fireworks)", provider: "Fireworks" },
  { value: "accounts/fireworks/models/llama-v3p3-70b-instruct", label: "Llama 3.3 70B (Fireworks)", provider: "Fireworks" },
  { value: "accounts/fireworks/models/qwen2-vl-72b-instruct", label: "Qwen2 VL 72B (Fireworks)", provider: "Fireworks" },

  // Alibaba
  { value: "qwen3-max", label: "Qwen 3 Max", provider: "Alibaba" },
  { value: "qwen-plus", label: "Qwen Plus", provider: "Alibaba" },

  // DeepInfra
  { value: "meta-llama/Llama-4-Maverick-17B-128E-Instruct-FP8", label: "Llama 4 Maverick (DeepInfra)", provider: "DeepInfra" },
  { value: "meta-llama/Llama-4-Scout-17B-16E-Instruct", label: "Llama 4 Scout (DeepInfra)", provider: "DeepInfra" },
  { value: "meta-llama/Llama-3.3-70B-Instruct", label: "Llama 3.3 70B (DeepInfra)", provider: "DeepInfra" },
  { value: "deepseek-ai/DeepSeek-R1", label: "DeepSeek R1 (DeepInfra)", provider: "DeepInfra" },
  { value: "Qwen/QwQ-32B", label: "Qwen QwQ 32B (DeepInfra)", provider: "DeepInfra" },

  // Cerebras
  { value: "gpt-oss-120b", label: "GPT-OSS 120B (Cerebras)", provider: "Cerebras" },
  { value: "gemma-4-31b", label: "Gemma 4 31B (Cerebras)", provider: "Cerebras" },

  // Hugging Face
  { value: "meta-llama/Llama-3.1-8B-Instruct", label: "Llama 3.1 8B (HF)", provider: "Hugging Face" },
  { value: "moonshotai/Kimi-K2-Instruct", label: "Kimi K2 (HF)", provider: "Hugging Face" },

  // Baseten
  { value: "Qwen/Qwen3-235B-A22B-Instruct-2507", label: "Qwen 3 235B (Baseten)", provider: "Baseten" },
  { value: "deepseek-ai/DeepSeek-V3.1", label: "DeepSeek V3.1 (Baseten)", provider: "Baseten" },
  { value: "moonshotai/Kimi-K2-Instruct-0905", label: "Kimi K2 0905 (Baseten)", provider: "Baseten" },

  // Local & Custom
  { value: "browser-distilled-swarm", label: "Browser Swarm AI (Private Local)", provider: "Browser Local" },
  ...(HOSTED_PROVIDER_ENABLED
    ? [{ value: "cedz-hr-qwen", label: "Cedz HR Qwen", provider: "CedzLabs Hosted" }]
    : []),
  ...(BETA_MODELS_ENABLED
    ? [
        { value: "ollama-local", label: "Ollama (Local)", provider: "Ollama" },
        { value: "openai-compatible-aisdk", label: "OpenAI-Compatible / Custom", provider: "OpenAI Compatible" },
      ]
    : []),
];

/** Full catalog of all supported models (including gated/hosted) for provider resolution */
export const ALL_SUPPORTED_MODELS: AvailableModel[] = [
  ...RAW_AVAILABLE_MODELS,
  { value: "cedz-hr-qwen", label: "Cedz HR Qwen", provider: "CedzLabs Hosted" },
  { value: "ollama-local", label: "Ollama (Local)", provider: "Ollama" },
  { value: "openai-compatible-aisdk", label: "OpenAI-Compatible / Custom", provider: "OpenAI Compatible" },
];

export const AVAILABLE_MODELS: AvailableModel[] = sortModels(RAW_AVAILABLE_MODELS);

/**
 * Legacy and shorthand model aliases mapped to canonical model IDs.
 */
export const MODEL_ALIASES: Record<string, string> = {
  "gpt-4": "gpt-4o",
  "gpt-4-turbo": "gpt-4o",
  "gpt-3.5": "gpt-3.5-turbo",
  "claude-2": "claude-3-5-sonnet",
  "claude-3-sonnet": "claude-3-7-sonnet",
  "gemini-pro": "gemini-2.5-flash",
  "gemini-1.5-pro": "gemini-2.5-pro",
  "gemini-1.5-flash": "gemini-2.5-flash",
  "deepseek-v2": "deepseek-v3",
  "deepseek-chat-legacy": "deepseek-chat",
};

/**
 * Resolves a model name through alias mapping if applicable.
 */
export function resolveModelAlias(modelName?: string | null): string {
  if (!modelName || typeof modelName !== "string") return "";
  const trimmed = modelName.trim();
  const lower = trimmed.toLowerCase();
  return MODEL_ALIASES[lower] || trimmed;
}

/**
 * Returns the recommended model of the first configured provider.
 * If zero providers are configured or configuredProviders is empty, returns null.
 */
export function getDefaultModel(configuredProviders?: string[]): string | null {
  if (!configuredProviders || configuredProviders.length === 0) {
    return null;
  }
  const normalized = configuredProviders
    .map((p) => p.toLowerCase().trim())
    .filter((p) => p && p !== "cedzlabs-hosted" && p !== "fcukoffai");
  if (normalized.length === 0) return null;

  for (const prov of normalized) {
    if (prov === "google" || prov === "gemini") {
      const geminiMatch = AVAILABLE_MODELS.find((m) => m.value === "gemini-2.5-flash");
      if (geminiMatch) return geminiMatch.value;
    }
    const match = AVAILABLE_MODELS.find((m) => {
      const p = m.provider.toLowerCase();
      if (prov === "google" || prov === "gemini") {
        return p === "google" || p === "google vertex";
      }
      return p === prov || p.includes(prov);
    });
    if (match) return match.value;
  }
  return null;
}

/**
 * Resolves the lowercase provider identifier for a given model string.
 */
export function resolveProvider(modelName?: unknown): string {
  if (typeof modelName !== "string" || !modelName.trim()) {
    return "google";
  }
  const canonical = resolveModelAlias(modelName.trim());
  const raw = canonical || modelName.trim();
  const found =
    ALL_SUPPORTED_MODELS.find((m) => m.value.toLowerCase() === raw.toLowerCase()) ||
    AVAILABLE_MODELS.find((m) => m.value.toLowerCase() === raw.toLowerCase());
  if (found) {
    const p = found.provider.toLowerCase();
    if (p.includes("google") || p.includes("vertex")) return "google";
    if (p.includes("openai")) return "openai";
    if (p.includes("anthropic")) return "anthropic";
    if (p.includes("deepseek")) return "deepseek";
    if (p.includes("groq")) return "groq";
    if (p.includes("mistral")) return "mistral";
    if (p.includes("xai")) return "xai";
    if (p.includes("together")) return "together";
    if (p.includes("cohere")) return "cohere";
    if (p.includes("perplexity")) return "perplexity";
    if (p.includes("fireworks")) return "fireworks";
    if (p.includes("hugging")) return "huggingface";
    if (p.includes("moonshot")) return "moonshot";
    if (p.includes("alibaba")) return "alibaba";
    if (p.includes("deepinfra")) return "deepinfra";
    if (p.includes("cerebras")) return "cerebras";
    if (p.includes("baseten")) return "baseten";
    if (p.includes("ollama")) return "ollama";
    if (p.includes("browser")) return "browser-local";
    if (p.includes("cedzlabs") || p.includes("fcukoff")) return "cedzlabs-hosted";
    return p;
  }
  const lower = raw.toLowerCase();
  if (lower.includes("cedz") || lower.includes("fcukoff")) return "cedzlabs-hosted";
  if (lower.startsWith("gemini") || lower.startsWith("vertex")) return "google";
  if (lower.startsWith("gpt") || lower.startsWith("o1") || lower.startsWith("o3") || lower.startsWith("o4") || lower.startsWith("chatgpt")) return "openai";
  if (lower.startsWith("claude")) return "anthropic";
  if (lower.includes("deepseek")) return "deepseek";
  if (lower.includes("groq") || lower.includes("llama")) return "groq";
  if (lower.includes("mistral") || lower.includes("pixtral")) return "mistral";
  if (lower.includes("grok") || lower.includes("xai")) return "xai";
  if (lower.includes("together")) return "together";
  if (lower.includes("cohere") || lower.includes("command")) return "cohere";
  if (lower.includes("perplexity") || lower.includes("sonar")) return "perplexity";
  if (lower.includes("fireworks")) return "fireworks";
  if (lower.includes("huggingface") || lower.includes("hf")) return "huggingface";
  return "google";
}
