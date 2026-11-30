/**
 * Zero-Token Job Description Detection & Instant Match Scoring Engine
 * Detects pasted job descriptions in chat in <2ms, triggers local ONNX transformer scoring,
 * and falls back to graph gap analysis for full keyword breakdown with 0 LLM token cost.
 */

import { detectJobDescription, type JdDetectionResult } from "@/lib/classifier/jd-detector";
import { extractJdKeywords, analyzeAtsRelevanceAndGaps } from "@/lib/ats/graph-gap-analyzer";
import type { ResumeData } from "@/lib/types";

export { detectJobDescription, type JdDetectionResult };

export interface InstantMatchResult {
  matchScore: number; // 0 - 100
  tier: "local-onnx" | "heuristic-graph";
  likelihood: "HIGH" | "MEDIUM" | "LOW";
  matchedKeywords: string[];
  missingKeywords: string[];
  totalJdKeywords: number;
}

/**
 * Runs instant zero-token match between JD and candidate resume/vault data
 */
export async function runInstantJdMatch(
  jobDescription: string,
  resumeData?: Partial<ResumeData> | string
): Promise<InstantMatchResult> {
  const resumeText = typeof resumeData === "string"
    ? resumeData
    : (resumeData ? JSON.stringify(resumeData) : "");

  let rawScore = 0.5;
  let tier: "local-onnx" | "heuristic-graph" = "local-onnx";

  try {
    const { TinyHRClassifier } = await import("@/lib/classifier/tiny-hr-classifier");
    if (TinyHRClassifier.isModelInstalled()) {
      rawScore = await TinyHRClassifier.getMatchScore(jobDescription, resumeText);
    } else {
      tier = "heuristic-graph";
      const jdWords = new Set(jobDescription.toLowerCase().split(/\s+/).filter(Boolean));
      const resWords = resumeText.toLowerCase().split(/\s+/).filter(Boolean);
      const matched = resWords.filter((w) => jdWords.has(w)).length;
      rawScore = Math.min(1.0, Math.max(0.15, matched / Math.max(1, jdWords.size * 0.25)));
    }
  } catch (err) {
    console.warn("[runInstantJdMatch] Classifier notice:", err);
    tier = "heuristic-graph";
  }

  const resumeObj: Partial<ResumeData> = typeof resumeData === "object" && resumeData !== null
    ? resumeData
    : {
        skills: typeof resumeData === "string" ? [resumeData] : [],
        experience: [
          {
            company: "",
            position: "",
            startDate: "",
            endDate: "",
            description: "",
            highlights: typeof resumeData === "string" ? [resumeData] : [],
          },
        ],
      };

  const gapAnalysis = analyzeAtsRelevanceAndGaps(resumeObj, jobDescription);
  const matchScore = Math.min(100, Math.max(0, Math.round(rawScore * 100)));

  return {
    matchScore,
    tier,
    likelihood: matchScore >= 75 ? "HIGH" : matchScore >= 50 ? "MEDIUM" : "LOW",
    matchedKeywords: gapAnalysis.matchedKeywords,
    missingKeywords: gapAnalysis.missingKeywords,
    totalJdKeywords: gapAnalysis.matchedKeywords.length + gapAnalysis.missingKeywords.length,
  };
}
