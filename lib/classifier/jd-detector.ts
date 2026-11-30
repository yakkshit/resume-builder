/**
 * Pure client-safe regex and heuristic pattern detector for Job Descriptions.
 * Zero external dependencies — safe for browser and edge bundles.
 */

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
