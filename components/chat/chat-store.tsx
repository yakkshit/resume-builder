"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { tryLocalStorageGet, tryLocalStorageSet } from "@/lib/safe-local-storage";
import { sortChats, groupChatsByDate } from "@/lib/sorting";
import {
  AVAILABLE_MODELS,
  DEFAULT_CHAT_MODEL,
  getDefaultModel,
  PROVIDER_CONFIG,
  type AvailableModel,
} from "@/lib/chat-models";

export {
  AVAILABLE_MODELS,
  DEFAULT_CHAT_MODEL,
  getDefaultModel,
  PROVIDER_CONFIG,
  type AvailableModel,
};

// ── Types ──────────────────────────────────────────────────────────────────

export interface AttachedFile {
  name: string;
  size: number;
  type: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  componentType?: string;
  componentData?: Record<string, unknown>;
  timestamp: number;
  attachedFiles?: AttachedFile[];
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface ChatSettings {
  apiKey: string;
  model: string;
  contextWindow: string; // context text/instructions passed with each request
  /** When true, assistant replies that include resume JSON are merged into stored resumeData */
  autoMergeAssistantResume: boolean;
  /** Base URL for OpenAI-compatible provider (e.g. https://api.openai.com/v1 or proxy root) */
  openAiCompatBaseUrl: string;
  /** Model id sent to the OpenAI-compatible /v1/chat/completions endpoint */
  openAiCompatModel: string;
  /** Optional Hugging Face Hub model id override (legacy HF + HF AI SDK curated picks) */
  huggingFaceCustomModel: string;
  /** Optional override for “model docs” link in Integrations (else .env NEXT_PUBLIC_MULTI_MODEL_*) */
  integrationsDocsUrlOverride: string;
  /**
   * Vercel OIDC / PAT for Sandbox “test” from the sidebar — session only, never persisted.
   * Prefer `vercel env pull` → VERCEL_OIDC_TOKEN on the server.
   */
  vercelOidcToken: string;
  /** Optional OpenAI key for server-side clip transcription (Whisper); session only, never persisted. */
  openaiTranscriptionApiKey: string;
  /** Default language for AI generation and translation UI. */
  defaultLanguage: string;
}

// ── Constants ──────────────────────────────────────────────────────────────

const SESSIONS_STORAGE_ID = "ai-chat-sessions";
const SETTINGS_STORAGE_ID = "ai-chat-settings";

const DEFAULT_SETTINGS: ChatSettings = {
  apiKey: "",
  model: DEFAULT_CHAT_MODEL,
  contextWindow: "",
  autoMergeAssistantResume: true,
  openAiCompatBaseUrl: "",
  openAiCompatModel: "gpt-4o-mini",
  huggingFaceCustomModel: "",
  integrationsDocsUrlOverride: "",
  vercelOidcToken: "",
  openaiTranscriptionApiKey: "",
  defaultLanguage: "en",
};

// ── Helpers ────────────────────────────────────────────────────────────────

function generateId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = tryLocalStorageGet(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveToStorage<T>(key: string, value: T) {
  tryLocalStorageSet(key, JSON.stringify(value));
}

// ── Hooks ──────────────────────────────────────────────────────────────────

/** Manages all chat sessions (persistence + CRUD). */
export function useChatSessions() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentId, setCurrentId] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const createSession = useCallback((): ChatSession => {
    return {
      id: generateId(),
      title: "New Chat",
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }, []);

  // Hydrate from storage
  useEffect(() => {
    const stored = loadFromStorage<ChatSession[]>(SESSIONS_STORAGE_ID, []);
    if (stored.length > 0) {
      const sorted = sortChats(stored);
      setSessions(sorted);
      setCurrentId(sorted[0].id);
    } else {
      const fresh = createSession();
      setSessions([fresh]);
      setCurrentId(fresh.id);
    }
    setIsLoading(false);
  }, [createSession]);

  // Persist on change
  useEffect(() => {
    if (sessions.length > 0) saveToStorage(SESSIONS_STORAGE_ID, sessions);
  }, [sessions]);

  const currentSession = sessions.find((s) => s.id === currentId) ?? null;

  const sortedSessions = useMemo(() => sortChats(sessions), [sessions]);
  const groupedSessions = useMemo(() => groupChatsByDate(sessions), [sessions]);

  const addSession = useCallback(() => {
    const s = {
      id: generateId(),
      title: "New Chat",
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setSessions((prev) => [s, ...prev]);
    setCurrentId(s.id);
    return s;
  }, []);

  const deleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        if (id === currentId && next.length > 0) setCurrentId(next[0].id);
        else if (next.length === 0) {
          const fresh = {
            id: generateId(),
            title: "New Chat",
            messages: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          setCurrentId(fresh.id);
          return [fresh];
        }
        return next;
      });
    },
    [currentId]
  );

  const appendMessage = useCallback(
    (sessionId: string, msg: ChatMessage) => {
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sessionId) return s;
          const messages = [...s.messages, msg];
          return {
            ...s,
            messages,
            title: messages.find((m) => m.role === "user")?.content.slice(0, 60) ?? s.title,
            updatedAt: Date.now(),
          };
        })
      );
    },
    []
  );

  const exportSession = useCallback(
    (id: string): string => {
      const s = sessions.find((sess) => sess.id === id);
      return JSON.stringify(s ?? {}, null, 2);
    },
    [sessions]
  );

  const importSession = useCallback((json: string) => {
    const s = JSON.parse(json) as ChatSession;
    s.id = generateId(); // avoid collision
    setSessions((prev) => [s, ...prev]);
    setCurrentId(s.id);
  }, []);

  return {
    sessions,
    sortedSessions,
    groupedSessions,
    isLoading,
    currentId,
    setCurrentId,
    currentSession,
    addSession,
    deleteSession,
    appendMessage,
    exportSession,
    importSession,
  };
}

/** Manages API settings (model, key, context window). */
export function useChatSettings() {
  const [settings, setSettings] = useState<ChatSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const stored = loadFromStorage<Partial<ChatSettings>>(SETTINGS_STORAGE_ID, {});
    // Secrets must NOT persist in browser storage; merge so new keys get defaults.
    const effectiveModel =
      stored.model && stored.model !== "cedz-hr-qwen" && AVAILABLE_MODELS.some((m) => m.value === stored.model)
        ? stored.model
        : DEFAULT_CHAT_MODEL;

    setSettings({
      ...DEFAULT_SETTINGS,
      ...stored,
      model: effectiveModel,
      apiKey: "",
      vercelOidcToken: "",
      openaiTranscriptionApiKey: "",
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<ChatSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      const {
        apiKey: _apiKey,
        vercelOidcToken: _vercel,
        openaiTranscriptionApiKey: _openaiTx,
        ...persistable
      } = next;
      saveToStorage(SETTINGS_STORAGE_ID, persistable as ChatSettings);
      return next;
    });
  }, []);

  return { settings, updateSettings };
}
