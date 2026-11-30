/**
 * Zero-Token Job Description Detection & Instant Match Scoring Engine
 * Detects pasted job descriptions in chat in <2ms, triggers local ONNX transformer scoring,
 * and falls back to graph gap analysis for full keyword breakdown with 0 LLM token cost.
 */

import { TinyHRClassifier } from "@/lib/classifier/tiny-hr-classifier";
import { extractJdKeywords, analyzeAtsRelevanceAndGaps } from "@/lib/ats/graph-gap-analyzer";
import type { ResumeData } from "@/lib/types";

const JD_INDICATOR_PATTERNS = [
  /\b(?:requirements|responsibilities|qualifications|about the role|about this role|about the job)\b/i,
  /\b(?:what you(?:'ll| will) do|we are looking for|looking for a|ideal candidate)\b/i,
  /\b(?:key skills|must have|nice to have|minimum qualifications|preferred qualifications)\b/i,
  /\b(?:years of experience|full-time|part-time|remote|hybrid|on-site|salary range)\b/i,
  /\b(?:bachelor's|master's|phd|degree in computer science|equivalent experience)\b/i,
  /\b(?:job description|position summary|who you are|role overview)\b/i,
];

export interface JdDetectionResult {
  isJobDescription: boolean;
  confidence: number; // 0 to 1
  detectedPatterns: string[];
}

/**
 * Fast synchronous check whether an input text looks like a Job Description
 */
export function detectJobDescription(text: string): JdDetectionResult {
  if (!text || typeof text !== "string") {
    return { isJobDescription: false, confidence: 0, detectedPatterns: [] };
  }

  const trimmed = text.trim();
  if (trimmed.length < 100) {
    return { isJobDescription: false, confidence: 0, detectedPatterns: [] };
  }

  const detected: string[] = [];
  for (const regex of JD_INDICATOR_PATTERNS) {
    const match = regex.exec(trimmed);
    if (match) {
      detected.push(match[0].toLowerCase());
    }
  }

  // If 2 or more patterns match, or 1 strong pattern with substantial length (>250 chars)
  const isJd = detected.length >= 2 || (detected.length >= 1 && trimmed.length > 300);
  const confidence = Math.min(1, (detected.length * 0.3) + (trimmed.length > 500 ? 0.3 : 0.15));

  return {
    isJobDescription: isJd,
    confidence: isJd ? confidence : 0,
    detectedPatterns: detected,
  };
}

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
    : { skills: typeof resumeData === "string" ? [resumeData] : [], experience: [{ role: "", company: "", highlights: typeof resumeData === "string" ? [resumeData] : [] }] };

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
