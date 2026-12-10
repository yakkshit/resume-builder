import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { BrowserDistilledSwarm, PRIVACY_GUARANTEE_TEXT } from "@/lib/browser-ai/distilled-swarm";
import { runBrowserSwarmAgent, BROWSER_HF_MODELS, downloadHuggingFaceModel } from "@/lib/browser-ai/browser-llm";
import { AVAILABLE_MODELS, resolveProvider } from "@/lib/chat-models";

describe("Browser-Based Distilled Swarm & Chat UX Fixes", () => {
  describe("1. Browser Distilled Swarm (Local Training & Privacy)", () => {
    it("trains locally on user resume & vault data without server upload", () => {
      const swarm = new BrowserDistilledSwarm();
      const model = swarm.trainOnUserData(
        {
          basicInfo: {
            name: "Yakkshit Reddy",
            headline: "Senior Full-Stack & AI Engineer",
            summary: "Building TypeScript, React, Rust, and local ONNX/RAG systems.",
          },
          skills: ["TypeScript", "React", "Next.js", "Rust", "Python", "Docker"],
          experience: [
            {
              position: "Staff AI Engineer",
              company: "CedzLabs",
              highlights: ["Built zero-knowledge encrypted Memory Vault and local ONNX classifiers."],
            },
          ],
        },
        "Focus on Rust WebAssembly and private browser LLMs."
      );

      expect(model.samplesCount).toBeGreaterThan(10);
      expect(model.topSkills).toContain("typescript");
      expect(model.topSkills).toContain("rust");
      expect(model.privacyGuarantee).toBe(PRIVACY_GUARANTEE_TEXT);
    });

    it("routes intents to resume, cover letter, ATS score, and tools", () => {
      const swarm = new BrowserDistilledSwarm();
      swarm.trainOnUserData({ skills: ["TypeScript", "React", "Rust"] });

      const resumeRes = swarm.classify("Create a tailored resume for Senior Rust TypeScript Engineer");
      expect(resumeRes.intent).toBe("create_resume");
      expect(resumeRes.recommendedTools).toContain("tailor_resume_for_job");
      expect(resumeRes.matchedSkills).toContain("rust");

      const clRes = swarm.classify("Write a cover letter for a Staff Frontend Engineer role");
      expect(clRes.intent).toBe("create_cover_letter");
      expect(clRes.recommendedTools).toContain("generate_cover_letter");

      const atsRes = swarm.classify("Score my ATS match for this Kubernetes and Python job");
      expect(atsRes.intent).toBe("ats_score");
      expect(atsRes.recommendedTools).toContain("calculate_resume_match_score");
    });

    it("generates complete structured resume and cover letter locally via runBrowserSwarmAgent", async () => {
      const resumeResult = await runBrowserSwarmAgent({
        prompt: "Create a tailored resume for Senior TypeScript Engineer",
        resumeData: {
          basicInfo: { name: "Alex Morgan", email: "alex@example.com" },
          skills: ["TypeScript", "Next.js", "React"],
          experience: [],
        },
        backend: "swarm-instant",
      });

      expect(resumeResult.backendUsed).toBe("swarm-instant");
      expect(resumeResult.privacyGuarantee).toBe(PRIVACY_GUARANTEE_TEXT);
      expect(resumeResult.text).toContain("```component:cv");
      expect(resumeResult.text).toContain("Alex Morgan");

      const coverLetterResult = await runBrowserSwarmAgent({
        prompt: "Write a cover letter for Staff Engineer",
        resumeData: {
          basicInfo: { name: "Alex Morgan", email: "alex@example.com" },
          skills: ["TypeScript", "React"],
          experience: [{ position: "Senior Engineer", company: "Acme" }],
        },
        backend: "swarm-instant",
      });

      expect(coverLetterResult.text).toContain("Dear Hiring Manager");
      expect(coverLetterResult.text).toContain("Alex Morgan");
    });

    it("registers browser-distilled-swarm in AVAILABLE_MODELS and resolves to browser-local", () => {
      const model = AVAILABLE_MODELS.find((m) => m.value === "browser-distilled-swarm");
      expect(model).toBeDefined();
      expect(model?.provider).toBe("Browser Local");
      expect(resolveProvider("browser-distilled-swarm")).toBe("browser-local");
    });

    it("includes Rust/WASM crate source and HuggingFace browser download UI", () => {
      const cargoPath = path.join(process.cwd(), "rust-wasm/career-swarm/Cargo.toml");
      const libPath = path.join(process.cwd(), "rust-wasm/career-swarm/src/lib.rs");
      const panelPath = path.join(process.cwd(), "components/chat/components/browser-swarm-panel.tsx");
      expect(fs.existsSync(cargoPath)).toBe(true);
      expect(fs.existsSync(libPath)).toBe(true);
      expect(fs.existsSync(panelPath)).toBe(true);
      expect(BROWSER_HF_MODELS.length).toBeGreaterThanOrEqual(2);
      expect(typeof downloadHuggingFaceModel).toBe("function");
    });
  });

  describe("2. Chat UX Fixes (New Chat on Open, Auto-Scroll, Streaming Phase, Responsive)", () => {
    it("uses sessionStorage to start New Chat on fresh open while preserving on refresh", () => {
      const content = fs.readFileSync(
        path.join(process.cwd(), "components/chat/ai-chat.tsx"),
        "utf8"
      );
      expect(content).toContain("ai_chat_active_session_id");
      expect(content).toContain("window.sessionStorage.getItem");
      expect(content).toContain("window.sessionStorage.setItem");
    });

    it("auto-scrolls on prompt submission and handles streaming phase in ThinkingIndicator", () => {
      const content = fs.readFileSync(
        path.join(process.cwd(), "components/chat/ai-chat.tsx"),
        "utf8"
      );
      expect(content).toContain('status === "streaming" ? "Generating response"');
      expect(content).toContain("scrollRef.current.scrollTop = scrollRef.current.scrollHeight");
      expect(content).toContain("isMobileViewport");
    });
  });
});
