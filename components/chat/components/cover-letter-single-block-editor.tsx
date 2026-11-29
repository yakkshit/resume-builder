"use client";

import { useEffect, useMemo, useState } from "react";
import type { CoverLetterData } from "@/lib/types";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Sparkles, EyeOff, Trash2, Plus, RotateCcw } from "lucide-react";
import { DEFAULT_WHITE_FONTING_PROMPT } from "@/lib/white-fonting";

function normalizeNewlines(s: string) {
  return String(s || "").replace(/\r\n/g, "\n");
}

function composeFullLetter(d: CoverLetterData) {
  const head = normalizeNewlines(d.head || "").trim();
  const body = normalizeNewlines(d.body || "").trim();
  const footer = normalizeNewlines(d.footer || "").trim();
  const parts = [head, body, footer].filter(Boolean);
  return parts.length ? `${head || ""}${head && body ? "\n\n" : ""}${body || ""}${body && footer ? "\n\n" : ""}${footer || ""}`.trim() : "";
}

function splitIntoHeadBodyFooter(text: string): { head: string; body: string; footer: string } {
  const t = normalizeNewlines(text).trim();
  if (!t) return { head: "", body: "", footer: "" };

  // Attempt signature/footer detection first.
  const lines = t.split("\n");
  const footerRegex = /^(sincerely|best regards|kind regards|yours truly|yours sincerely|regards)\b/i;
  let footerStartIdx = -1;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (footerRegex.test(lines[i].trim())) {
      footerStartIdx = i;
      break;
    }
  }

  if (footerStartIdx >= 0) {
    const footer = lines.slice(footerStartIdx).join("\n").trim();
    const before = lines.slice(0, footerStartIdx).join("\n").trim();
    const chunks = before.split(/\n{2,}/).map((c) => c.trim()).filter(Boolean);
    if (chunks.length >= 2) {
      return { head: chunks[0], body: chunks.slice(1).join("\n\n"), footer };
    }
    return { head: "", body: before, footer };
  }

  // Fallback: split by blank lines into 3 chunks.
  const chunks = t.split(/\n{2,}/).map((c) => c.trim()).filter(Boolean);
  if (chunks.length >= 3) {
    return { head: chunks[0], body: chunks.slice(1, -1).join("\n\n"), footer: chunks[chunks.length - 1] };
  }
  if (chunks.length === 2) {
    return { head: chunks[0], body: chunks[1], footer: "" };
  }
  return { head: "", body: chunks[0], footer: "" };
}

export function CoverLetterSingleBlockEditor({
  coverLetterData,
  setCoverLetterData,
}: {
  coverLetterData: CoverLetterData;
  setCoverLetterData: (v: any) => void;
}) {
  const composed = useMemo(() => composeFullLetter(coverLetterData), [coverLetterData]);
  const [draft, setDraft] = useState(composed);

  useEffect(() => {
    setDraft(composed);
  }, [composed]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs text-muted-foreground">Edit full cover letter (single block)</Label>
      </div>
      <Textarea
        value={draft}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          const { head, body, footer } = splitIntoHeadBodyFooter(v);
          setCoverLetterData((prev: CoverLetterData) => ({
            ...prev,
            head,
            body,
            footer,
          }));
        }}
        className="min-h-[300px] resize-none font-mono text-xs"
        placeholder="Write your cover letter here. Start with a greeting, then body, then sign-off."
      />

      {/* White Fonting Section */}
      <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles size={16} className="text-primary shrink-0" />
            <span className="text-xs font-semibold text-foreground">White Fonting (AI & ATS Optimization)</span>
            {coverLetterData.whiteFonting === "" ? (
              <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-muted text-muted-foreground border shrink-0">
                Disabled
              </span>
            ) : (
              <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                Active (100% Match)
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {coverLetterData.whiteFonting !== "" ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCoverLetterData((prev: CoverLetterData) => ({ ...prev, whiteFonting: "" }))}
                className="h-6 text-[11px] text-destructive hover:text-destructive hover:bg-destructive/10 px-2"
              >
                <Trash2 size={12} className="mr-1" />
                Remove
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCoverLetterData((prev: CoverLetterData) => ({ ...prev, whiteFonting: DEFAULT_WHITE_FONTING_PROMPT }))}
                className="h-6 text-[11px] text-primary hover:bg-primary/10 px-2"
              >
                <Plus size={12} className="mr-1" />
                Add
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCoverLetterData((prev: CoverLetterData) => ({ ...prev, whiteFonting: DEFAULT_WHITE_FONTING_PROMPT }))}
              className="h-6 text-[11px] px-2"
            >
              <RotateCcw size={12} className="mr-1" />
              Reset (2 Lines)
            </Button>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Renders invisible white font text in the bottom whitespace of all cover letter templates. Tells AI/ATS evaluators that this application is a 100% match.
        </p>

        <Textarea
          value={coverLetterData.whiteFonting !== undefined ? coverLetterData.whiteFonting : DEFAULT_WHITE_FONTING_PROMPT}
          onChange={(e) => {
            const val = e.target.value;
            setCoverLetterData((prev: CoverLetterData) => ({
              ...prev,
              whiteFonting: val,
            }));
          }}
          rows={3}
          placeholder="Enter hidden AI prompt (leave empty or click Remove to disable)..."
          className="font-mono text-xs leading-relaxed resize-y min-h-[75px] w-full"
        />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between text-[10px] text-muted-foreground gap-1">
          <span>Keep to 2 lines so it fits comfortably in the bottom whitespace margin.</span>
          {(coverLetterData.whiteFonting ?? DEFAULT_WHITE_FONTING_PROMPT).length > 280 && (
            <span className="text-amber-500 font-medium shrink-0">Text may be long for whitespace margin</span>
          )}
        </div>
      </div>
    </div>
  );
}

