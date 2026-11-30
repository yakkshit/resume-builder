import { describe, it, expect, vi, beforeEach } from "vitest";
import { detectJobDescription, runInstantJdMatch } from "@/lib/classifier/job-detection";
import { TinyHRClassifier } from "@/lib/classifier/tiny-hr-classifier";

describe("Phase E: Zero-Token Job Description Detection & Instant Match", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("detectJobDescription", () => {
    it("returns false for short, non-JD texts", () => {
      const result = detectJobDescription("Hello, can you help me write a resume?");
      expect(result.isJobDescription).toBe(false);
      expect(result.confidence).toBe(0);
    });

    it("detects JD when typical sections and keywords are present", () => {
      const jdText = `
        Senior Software Engineer (Full-Time, Remote)
        About the Role:
        We are looking for an experienced Senior Engineer to build scalable microservices.
        Requirements:
        - 5+ years of experience with TypeScript, Next.js, and Node.js
        - Proven track record with distributed systems and Docker
        Responsibilities:
        - Design and maintain mission-critical backend APIs
        - Mentor junior engineers and conduct technical design reviews
        Qualifications:
        - Bachelor's degree in Computer Science or equivalent experience
      `;

      const result = detectJobDescription(jdText);
      expect(result.isJobDescription).toBe(true);
      expect(result.confidence).toBeGreaterThan(0.5);
      expect(result.detectedPatterns.length).toBeGreaterThanOrEqual(2);
    });

    it("detects single strong pattern in lengthy role description", () => {
      const lengthyText = "Our company is seeking a Lead Architect. " +
        "Responsibilities include leading infrastructure migrations, overseeing cloud deployments, " +
        "and managing Kubernetes clusters across multi-region environments. ".repeat(4);

      const result = detectJobDescription(lengthyText);
      expect(result.isJobDescription).toBe(true);
    });
  });

  describe("runInstantJdMatch", () => {
    it("calculates match score and extracts gap keywords with zero LLM tokens", async () => {
      // Mock classifier pipeline
      TinyHRClassifier._setPipeline(async () => {
        return [{ label: "LABEL_0", score: 0.85 }];
      });

      const jd = `
        Senior Full-Stack Engineer
        Requirements:
        - Expert in TypeScript, React, Next.js, and Docker
        - Experience with PyTorch and Machine Learning pipelines
      `;

      const resume = {
        skills: ["TypeScript", "React", "Next.js"],
        experience: [
          {
            role: "Full-Stack Engineer",
            company: "Tech Corp",
            highlights: ["Built enterprise Next.js applications in TypeScript"],
          },
        ],
      };

      const result = await runInstantJdMatch(jd, resume);
      expect(result.matchScore).toBe(85);
      expect(result.likelihood).toBe("HIGH");
      expect(result.matchedKeywords).toContain("TypeScript");
      expect(result.matchedKeywords).toContain("Next.js");
      expect(result.missingKeywords).toContain("Docker");
      expect(result.missingKeywords).toContain("PyTorch");

      TinyHRClassifier._setPipeline(null);
    });

    it("handles fallback to graph analyzer when ONNX model is uninstalled", async () => {
      vi.spyOn(TinyHRClassifier, "isModelInstalled").mockReturnValue(false);

      const jd = "Requirements: Python, C++, Docker, Kubernetes";
      const resumeText = "Experienced developer with Python, C++, and Git knowledge.";

      const result = await runInstantJdMatch(jd, resumeText);
      expect(result.tier).toBe("heuristic-graph");
      expect(result.matchScore).toBeGreaterThan(0);
      expect(result.matchedKeywords).toContain("Python");
      expect(result.matchedKeywords).toContain("C++");
    });
  });
});
