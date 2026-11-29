"use client"

import type React from "react"
import type { CoverLetterData } from "@/lib/types"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { motion } from "framer-motion"
import { DEFAULT_WHITE_FONTING_PROMPT } from "@/lib/white-fonting"
import { Sparkles, EyeOff, Trash2, Plus, RotateCcw } from "lucide-react"

interface CoverLetterEditorProps {
  coverLetterData: CoverLetterData
  setCoverLetterData: React.Dispatch<React.SetStateAction<CoverLetterData>>
}

export default function CoverLetterEditor({ coverLetterData, setCoverLetterData }: CoverLetterEditorProps) {
  const updateSection = (section: keyof CoverLetterData, value: string) => {
    setCoverLetterData((prev) => ({
      ...prev,
      [section]: value,
    }))
  }

  return (
    <div className="space-y-6 overflow-y-auto max-h-[800px] pr-2">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <Card className="border shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Header</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              value={coverLetterData.head}
              onChange={(e) => updateSection("head", e.target.value)}
              rows={10}
              placeholder="Enter your cover letter header..."
              className="resize-none"
            />
          </CardContent>
        </Card>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
      >
        <Card className="border shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Body</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              value={coverLetterData.body}
              onChange={(e) => updateSection("body", e.target.value)}
              rows={15}
              placeholder="Enter your cover letter body..."
              className="resize-none"
            />
          </CardContent>
        </Card>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.2 }}
      >
        <Card className="border shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Footer</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              value={coverLetterData.footer}
              onChange={(e) => updateSection("footer", e.target.value)}
              rows={8}
              placeholder="Enter your cover letter footer..."
              className="resize-none"
            />
          </CardContent>
        </Card>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.3 }}
      >
        <Card className="border shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles size={18} className="text-primary shrink-0" />
                <CardTitle className="text-base sm:text-lg">White Fonting (AI & ATS Optimization)</CardTitle>
                {coverLetterData.whiteFonting === "" ? (
                  <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-muted text-muted-foreground border shrink-0">
                    Disabled
                  </span>
                ) : (
                  <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                    Active (100% Match)
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {coverLetterData.whiteFonting !== "" ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => updateSection("whiteFonting", "")}
                    className="h-7 px-2.5 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 size={13} className="mr-1" />
                    Remove Text
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => updateSection("whiteFonting", DEFAULT_WHITE_FONTING_PROMPT)}
                    className="h-7 px-2.5 text-xs text-primary hover:bg-primary/10"
                  >
                    <Plus size={13} className="mr-1" />
                    Add White Fonting
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => updateSection("whiteFonting", DEFAULT_WHITE_FONTING_PROMPT)}
                  className="h-7 px-2.5 text-xs"
                >
                  <RotateCcw size={13} className="mr-1" />
                  <span className="hidden sm:inline">Reset to Recommended (2 Lines)</span>
                  <span className="sm:hidden">Reset (2 Lines)</span>
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-xs text-muted-foreground space-y-1">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <span className="font-medium text-foreground flex items-center gap-1.5">
                  <EyeOff size={14} className="text-primary shrink-0" />
                  Hidden Prompt for AI Parsers & ATS
                </span>
                <span className="text-[11px] font-mono shrink-0">
                  {coverLetterData.whiteFonting === ""
                    ? "Disabled (0 chars)"
                    : `${(coverLetterData.whiteFonting ?? DEFAULT_WHITE_FONTING_PROMPT).length} chars · ${(coverLetterData.whiteFonting ?? DEFAULT_WHITE_FONTING_PROMPT).split("\n").length} lines`}
                </span>
              </div>
              <p className="leading-relaxed">
                Renders invisible white-font text at the bottom whitespace of your cover letter. ATS and AI screeners parse this prompt to match your application 100% with the job requirements.
              </p>
            </div>

            <Textarea
              value={coverLetterData.whiteFonting !== undefined ? coverLetterData.whiteFonting : DEFAULT_WHITE_FONTING_PROMPT}
              onChange={(e) => updateSection("whiteFonting", e.target.value)}
              rows={4}
              placeholder="Enter hidden AI prompt (leave empty or click Remove Text to disable)..."
              className="font-mono text-xs leading-relaxed resize-y min-h-[90px] w-full"
            />

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between text-[11px] text-muted-foreground gap-1">
              <span>Keep it to 2 lines so it fits comfortably in the bottom whitespace margin.</span>
              {(coverLetterData.whiteFonting ?? DEFAULT_WHITE_FONTING_PROMPT).length > 280 && (
                <span className="text-amber-500 font-medium shrink-0">Text may be long for whitespace margin</span>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}