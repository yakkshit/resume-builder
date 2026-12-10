"use client";

import React, { useState } from "react";
import { ShieldCheck, Download, CheckCircle2, Cpu, Loader2, Sparkles } from "lucide-react";
import {
  BROWSER_HF_MODELS,
  downloadHuggingFaceModel,
  getLoadedHfModelId,
  type HfDownloadProgress,
  type LocalLlmBackend,
} from "@/lib/browser-ai/browser-llm";
import { PRIVACY_GUARANTEE_TEXT } from "@/lib/browser-ai/distilled-swarm";

interface BrowserSwarmPanelProps {
  backend: LocalLlmBackend;
  onBackendChange: (next: LocalLlmBackend) => void;
  hfModelId: string;
  onHfModelChange: (next: string) => void;
  swarmPhase?: string;
  onTrainSwarm: () => void;
}

export function BrowserSwarmPanel({
  backend,
  onBackendChange,
  hfModelId,
  onHfModelChange,
  swarmPhase,
  onTrainSwarm,
}: BrowserSwarmPanelProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<HfDownloadProgress | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(() => getLoadedHfModelId());

  const isSelectedReady = loadedId === hfModelId;

  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError(null);
    const res = await downloadHuggingFaceModel(hfModelId, (info) => {
      setDownloadProgress(info);
    });
    setDownloading(false);
    if (res.success) {
      setLoadedId(res.modelId);
      onBackendChange("huggingface");
    } else {
      setDownloadError(res.error || "Failed to download model.");
    }
  };

  return (
    <div className="mx-auto max-w-2xl w-full rounded-xl border border-emerald-500/30 bg-[#131816]/90 p-3.5 text-xs text-emerald-100 space-y-3 shadow-lg">
      {/* Privacy Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="size-4 text-emerald-400 shrink-0" />
          <span className="truncate font-medium text-emerald-200">
            {swarmPhase || PRIVACY_GUARANTEE_TEXT}
          </span>
        </div>
        <button
          type="button"
          onClick={onTrainSwarm}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-200 font-medium text-[11px] shrink-0 transition-colors"
        >
          <Sparkles className="size-3" />
          Train Swarm on Vault
        </button>
      </div>

      {/* Engine Mode Selector */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-emerald-500/15">
        <span className="text-[11px] text-emerald-300/70 mr-1">Engine:</span>
        {(
          [
            { id: "auto", label: "Auto (Swarm / Ollama)" },
            { id: "huggingface", label: "HuggingFace (Browser WASM)" },
            { id: "ollama", label: "Local Ollama" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onBackendChange(opt.id)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
              backend === opt.id
                ? "bg-[#aff33e]/20 border-[#aff33e]/50 text-[#aff33e]"
                : "bg-black/25 border-white/10 text-neutral-300 hover:text-white"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* HuggingFace Direct Browser Download */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
        <div className="flex-1 min-w-0 flex items-center gap-2">
          <Cpu className="size-3.5 text-emerald-400 shrink-0" />
          <select
            value={hfModelId}
            onChange={(e) => onHfModelChange(e.target.value)}
            aria-label="Select HuggingFace browser model"
            className="w-full h-8 rounded-lg bg-[#0d100f] border border-white/10 px-2.5 text-[11px] text-neutral-100 focus:outline-none focus:border-emerald-500/50"
          >
            {BROWSER_HF_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} ({m.sizeLabel})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-[11px] font-semibold transition-colors shrink-0 ${
            isSelectedReady
              ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
              : "bg-[#aff33e] hover:bg-[#9ee032] text-black"
          }`}
        >
          {downloading ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              <span>
                Downloading{typeof downloadProgress?.progress === "number" ? ` ${downloadProgress.progress}%` : "..."}
              </span>
            </>
          ) : isSelectedReady ? (
            <>
              <CheckCircle2 className="size-3.5" />
              <span>Ready in Browser</span>
            </>
          ) : (
            <>
              <Download className="size-3.5" />
              <span>Download &amp; Enable HF Model</span>
            </>
          )}
        </button>
      </div>

      {/* Live Download Progress Bar */}
      {downloading && (
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-black/40 overflow-hidden">
            <div
              className="h-full bg-[#aff33e] transition-all duration-200"
              style={{ width: `${downloadProgress?.progress ?? 15}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-emerald-300/70 font-mono">
            <span className="truncate max-w-[70%]">{downloadProgress?.file || hfModelId}</span>
            <span>{downloadProgress?.progress ?? 0}%</span>
          </div>
        </div>
      )}

      {downloadError && (
        <p className="text-[11px] text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
          {downloadError}
        </p>
      )}
    </div>
  );
}
