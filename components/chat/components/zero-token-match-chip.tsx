"use client";

import React, { useState } from "react";
import { Sparkles, Target, CheckCircle2, AlertCircle, ChevronDown, ChevronUp, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ZeroTokenMatchChipProps {
  score: number; // 0 - 100
  tier?: "local-onnx" | "heuristic-graph";
  matchedKeywords?: string[];
  missingKeywords?: string[];
  onTailorResume?: () => void;
  className?: string;
}

export function ZeroTokenMatchChip({
  score,
  tier = "local-onnx",
  matchedKeywords = [],
  missingKeywords = [],
  onTailorResume,
  className,
}: ZeroTokenMatchChipProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const isHigh = score >= 75;
  const isMedium = score >= 50 && score < 75;

  const scoreColor = isHigh
    ? "text-[#aff33e]"
    : isMedium
    ? "text-amber-400"
    : "text-rose-400";

  const borderColor = isHigh
    ? "border-[#aff33e]/30"
    : isMedium
    ? "border-amber-500/30"
    : "border-rose-500/30";

  const bgColor = isHigh
    ? "bg-[#aff33e]/5"
    : isMedium
    ? "bg-amber-500/5"
    : "bg-rose-500/5";

  return (
    <div
      className={cn(
        "rounded-xl border backdrop-blur-md transition-all duration-200 overflow-hidden",
        borderColor,
        bgColor,
        className
      )}
    >
      {/* Header Bar / Collapsed Chip */}
      <div className="flex items-center justify-between p-3 gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center justify-center size-7 rounded-lg bg-black/40 border border-white/10 shrink-0">
            <Target className={cn("size-4", scoreColor)} />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-neutral-200">
              JD Fit Score:
            </span>
            <span className={cn("text-sm font-bold font-mono", scoreColor)}>
              {score}%
            </span>

            <Badge
              variant="outline"
              className="text-[10px] py-0 px-1.5 h-4 border-[#aff33e]/40 text-[#aff33e] bg-[#aff33e]/10 font-mono flex items-center gap-1"
            >
              <Zap className="size-2.5" />
              {tier === "local-onnx" ? "Local ONNX • 0 Tokens" : "Local Graph • Free"}
            </Badge>

            {isHigh && (
              <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="size-3" /> Strong Match
              </span>
            )}
            {isMedium && (
              <span className="text-[11px] text-amber-400 flex items-center gap-1">
                <AlertCircle className="size-3" /> Moderate Gaps
              </span>
            )}
            {!isHigh && !isMedium && (
              <span className="text-[11px] text-rose-400 flex items-center gap-1">
                <AlertCircle className="size-3" /> Gap Identified
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onTailorResume && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onTailorResume}
              className="h-7 text-xs px-2.5 text-[#aff33e] hover:bg-[#aff33e]/10 font-medium"
            >
              <Sparkles className="size-3 mr-1" /> Tailor CV
            </Button>
          )}

          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsExpanded(!isExpanded)}
            className="h-7 size-7 p-0 text-neutral-400 hover:text-neutral-200 hover:bg-white/5"
            aria-label={isExpanded ? "Collapse details" : "Expand details"}
          >
            {isExpanded ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Expanded Breakdown */}
      {isExpanded && (
        <div className="px-3 pb-3 pt-1 border-t border-white/[0.06] space-y-2.5 text-xs text-neutral-300">
          {matchedKeywords.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-neutral-400 mb-1.5 flex items-center gap-1">
                <CheckCircle2 className="size-3 text-emerald-400" />
                Matched Technical Keywords ({matchedKeywords.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {matchedKeywords.map((kw, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] font-mono"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          {missingKeywords.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-neutral-400 mb-1.5 flex items-center gap-1">
                <AlertCircle className="size-3 text-amber-400" />
                Missing / Target Gaps ({missingKeywords.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {missingKeywords.map((kw, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] font-mono"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
