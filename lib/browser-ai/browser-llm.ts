/**
 * Browser-Based Local LLM & Distilled Swarm Orchestrator
 *
 * Runs 100% locally in the browser or against user's local Ollama instance.
 * Zero user resume/vault data is sent to external cloud servers.
 */

import {
  BrowserDistilledSwarm,
  PRIVACY_GUARANTEE_TEXT,
  type SwarmInferenceResult,
} from "./distilled-swarm";

export type LocalLlmBackend = "auto" | "ollama" | "huggingface" | "swarm-instant";

export interface BrowserHfModelOption {
  id: string;
  label: string;
  task: "text-generation" | "text2text-generation";
  sizeLabel: string;
  description: string;
}

export const BROWSER_HF_MODELS: BrowserHfModelOption[] = [
  {
    id: "Xenova/Qwen1.5-0.5B-Chat",
    label: "Qwen 1.5 0.5B Chat (Fastest)",
    task: "text-generation",
    sizeLabel: "~350 MB",
    description: "Fastest in-browser chat & resume/cover-letter generation via WebAssembly.",
  },
  {
    id: "Xenova/TinyLlama-1.1B-Chat-v1.0",
    label: "TinyLlama 1.1B Chat",
    task: "text-generation",
    sizeLabel: "~650 MB",
    description: "Balanced reasoning and structured career writing locally in browser.",
  },
  {
    id: "Xenova/LaMini-Flan-T5-783M",
    label: "LaMini Flan-T5 783M",
    task: "text2text-generation",
    sizeLabel: "~500 MB",
    description: "Instruction-tuned seq2seq model for concise ATS & cover-letter tasks.",
  },
];

export interface HfDownloadProgress {
  status: string;
  file?: string;
  progress?: number; // 0 to 100
  loaded?: number;
  total?: number;
}

export interface BrowserLlmOptions {
  prompt: string;
  resumeData?: any;
  memoryContext?: string;
  backend?: LocalLlmBackend;
  ollamaModel?: string;
  hfModel?: string;
  onPhase?: (phase: string) => void;
  onToken?: (partialText: string) => void;
}

export interface BrowserLlmResponse {
  text: string;
  backendUsed: "ollama" | "huggingface" | "swarm-instant";
  swarmResult: SwarmInferenceResult;
  privacyGuarantee: string;
}

let cachedHfPipeline: any = null;
let cachedHfModelId: string | null = null;

export function getLoadedHfModelId(): string | null {
  return cachedHfModelId;
}

/**
 * Downloads and caches a HuggingFace ONNX/WASM model directly into browser CacheStorage.
 */
export async function downloadHuggingFaceModel(
  hfModelId: string = BROWSER_HF_MODELS[0].id,
  onProgress?: (info: HfDownloadProgress) => void
): Promise<{ success: boolean; modelId: string; error?: string }> {
  if (typeof window === "undefined") {
    return { success: false, modelId: hfModelId, error: "Browser environment required" };
  }

  try {
    const modelMeta = BROWSER_HF_MODELS.find((m) => m.id === hfModelId) || BROWSER_HF_MODELS[0];
    onProgress?.({ status: "initializing", progress: 0, file: modelMeta.id });

    const transformers = await import("@xenova/transformers");
    transformers.env.allowLocalModels = false;
    transformers.env.useBrowserCache = true;

    const pipe = await transformers.pipeline(modelMeta.task, modelMeta.id, {
      progress_callback: (evt: any) => {
        if (!evt) return;
        const pct =
          typeof evt.progress === "number"
            ? Math.min(100, Math.max(0, Math.round(evt.progress)))
            : evt.total > 0 && typeof evt.loaded === "number"
            ? Math.min(100, Math.round((evt.loaded / evt.total) * 100))
            : undefined;
        onProgress?.({
          status: evt.status || "downloading",
          file: evt.file,
          progress: pct,
          loaded: evt.loaded,
          total: evt.total,
        });
      },
    });

    cachedHfPipeline = pipe;
    cachedHfModelId = modelMeta.id;
    onProgress?.({ status: "ready", progress: 100, file: modelMeta.id });
    return { success: true, modelId: modelMeta.id };
  } catch (err: any) {
    return {
      success: false,
      modelId: hfModelId,
      error: err?.message || "Failed to download HuggingFace browser model",
    };
  }
}

async function tryLocalOllama(
  systemPrompt: string,
  userPrompt: string,
  modelName: string = "qwen2.5:3b",
  onToken?: (text: string) => void
): Promise<string | null> {
  if (typeof fetch === "undefined") return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const ping = await fetch("http://localhost:11434/api/tags", {
      method: "GET",
      signal: controller.signal,
    }).catch(() => null);
    clearTimeout(timer);

    if (!ping || !ping.ok) return null;
    const tags = await ping.json().catch(() => ({ models: [] }));
    const available: string[] = Array.isArray(tags?.models)
      ? tags.models.map((m: any) => m.name).filter(Boolean)
      : [];
    const targetModel = available.includes(modelName)
      ? modelName
      : available[0] || modelName;

    const res = await fetch("http://localhost:11434/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: targetModel,
        stream: true,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let acc = "";
    let partial = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const lines = (partial + chunk).split("\n");
      partial = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line);
          const delta = parsed?.message?.content;
          if (delta) {
            acc += delta;
            onToken?.(acc);
          }
        } catch {
          // ignore partial JSON line
        }
      }
    }
    return acc.trim() || null;
  } catch {
    return null;
  }
}

async function tryHuggingFaceBrowser(
  systemPrompt: string,
  userPrompt: string,
  hfModel: string = BROWSER_HF_MODELS[0].id,
  onPhase?: (phase: string) => void
): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    if (!cachedHfPipeline || cachedHfModelId !== hfModel) {
      onPhase?.(`Loading ${hfModel} in browser...`);
      const dl = await downloadHuggingFaceModel(hfModel);
      if (!dl.success || !cachedHfPipeline) return null;
    }

    onPhase?.("Generating locally in browser via HuggingFace...");
    const modelMeta = BROWSER_HF_MODELS.find((m) => m.id === hfModel) || BROWSER_HF_MODELS[0];

    if (modelMeta.task === "text2text-generation") {
      const out = await cachedHfPipeline(`${systemPrompt}\n\nRequest: ${userPrompt}`, {
        max_new_tokens: 380,
      });
      return Array.isArray(out) ? out[0]?.generated_text?.trim() || null : null;
    }

    const promptText = `<|im_start|>system\n${systemPrompt}<|im_end|>\n<|im_start|>user\n${userPrompt}<|im_end|>\n<|im_start|>assistant\n`;
    const out = await cachedHfPipeline(promptText, {
      max_new_tokens: 380,
      temperature: 0.4,
      do_sample: true,
    });
    const generated = Array.isArray(out) ? out[0]?.generated_text : "";
    if (!generated) return null;
    const reply = generated.split("<|im_start|>assistant\n").pop()?.trim() || generated.trim();
    return reply || null;
  } catch {
    return null;
  }
}

function buildSwarmGroundedResponse(
  prompt: string,
  swarm: SwarmInferenceResult,
  resumeData: any,
  memoryContext: string
): string {
  const basic = resumeData?.basicInfo || {};
  const name = basic.name || "Candidate";
  const email = basic.email || "candidate@example.com";
  const location = basic.location || "Remote";
  const headline = basic.headline || "Software & AI Engineer";
  const summary =
    basic.summary ||
    "Results-driven engineer experienced in full-stack systems, cloud architecture, and applied AI.";
  const skills: string[] = Array.isArray(resumeData?.skills)
    ? resumeData.skills.map((s: any) => (typeof s === "string" ? s : s?.name)).filter(Boolean)
    : swarm.matchedSkills.length > 0
    ? swarm.matchedSkills
    : ["TypeScript", "React", "Next.js", "Python", "AI/ML"];

  const experience = Array.isArray(resumeData?.experience) ? resumeData.experience : [];
  const matchPct = Math.round(swarm.matchScore * 100);

  const privacyHeader = `> **Data Protected (100% Local Browser Swarm)** — Intent: \`${swarm.intent}\` (${Math.round(
    swarm.confidence * 100
  )}%) • Tools: ${swarm.recommendedTools.map((t) => `\`${t}\``).join(", ")}\n\n`;

  if (swarm.intent === "create_cover_letter") {
    const topExp = experience[0];
    const expSentence = topExp
      ? `Most recently as ${topExp.position || "Engineer"} at ${topExp.company || "my organization"}, I delivered high-impact production systems.`
      : "Across my engineering career, I have delivered reliable, production-grade software and AI workflows.";

    return `${privacyHeader}### Tailored Cover Letter (Generated Locally)

Dear Hiring Manager,

I am writing to express my strong interest in the opportunity described in your posting. With a background as **${headline}** and hands-on expertise across **${skills.slice(0, 6).join(", ")}**, I am confident I can contribute immediate value to your team.

${expSentence} ${summary}

In reviewing your requirements (${matchPct}% local swarm alignment${
      swarm.matchedSkills.length ? ` across ${swarm.matchedSkills.join(", ")}` : ""
    }), my experience aligns closely with your technical roadmap. I would welcome the chance to discuss how my background can accelerate your team's goals.

Sincerely,  
**${name}**  
${email} • ${location}`;
  }

  if (swarm.intent === "create_resume") {
    const cvPayload = {
      template: "modern",
      basicInfo: {
        name,
        email,
        location,
        headline,
        summary,
      },
      skills: skills.slice(0, 14),
      experience: experience.slice(0, 4),
      education: Array.isArray(resumeData?.education) ? resumeData.education.slice(0, 2) : [],
    };

    return `${privacyHeader}### Tailored Resume Generated Locally (${matchPct}% Fit)

Your resume has been synthesized from your private Memory Vault without sending any data to external servers.

\`\`\`component:cv
${JSON.stringify(cvPayload, null, 2)}
\`\`\``;
  }

  if (swarm.intent === "ats_score") {
    return `${privacyHeader}### Local ATS & Distilled Swarm Match Report

- **Estimated Fit Score:** **${matchPct}%**
- **Matched Skills from Your Vault:** ${
      swarm.matchedSkills.length > 0 ? swarm.matchedSkills.join(", ") : skills.slice(0, 6).join(", ")
    }
- **Missing / Recommended Keywords:** ${
      swarm.missingSkills.length > 0 ? swarm.missingSkills.join(", ") : "None detected for this prompt"
    }
- **Recommended Next Action:** Ask me to *"Create a tailored resume for this role"* or *"Write a cover letter"* to generate documents locally.`;
  }

  return `${privacyHeader}### Local Career Assistant (Browser Swarm)

I analyzed your request using your locally distilled Memory Vault (${skills.slice(0, 5).join(", ")}).

- **Detected Intent:** \`${swarm.intent}\`
- **Recommended Tools:** ${swarm.recommendedTools.join(", ")}
${memoryContext ? `- **Vault Context Grounded:** Yes (${memoryContext.length} chars locally in browser)\n` : ""}
Ask me to:
1. **"Create a tailored resume"** — builds a structured CV from your private vault
2. **"Write a cover letter"** — drafts a personalized cover letter locally
3. **"Score my resume against this JD"** — runs instant zero-token ATS gap analysis

*(Tip: Download a HuggingFace model right in the panel below or start [Ollama](https://ollama.com) on \`localhost:11434\` for open-ended local LLM generation.)*`;
}

export async function runBrowserSwarmAgent(
  options: BrowserLlmOptions
): Promise<BrowserLlmResponse> {
  const {
    prompt,
    resumeData,
    memoryContext = "",
    backend = "auto",
    ollamaModel = "qwen2.5:3b",
    hfModel = BROWSER_HF_MODELS[0].id,
    onPhase,
    onToken,
  } = options;

  // 1. Train/update distilled swarm locally on user's Memory Vault & Resume
  onPhase?.("Distilling tiny classifier swarm on local vault...");
  const swarm = BrowserDistilledSwarm.loadFromBrowser();
  swarm.trainOnUserData(resumeData, memoryContext);

  // 2. Run 4-head tiny classifier swarm
  onPhase?.("Running local classifier swarm & tool router...");
  const swarmResult = swarm.classify(prompt);

  const systemPrompt = [
    "You are CareerAgent Local Swarm AI running privately on the user's device.",
    `Privacy: ${PRIVACY_GUARANTEE_TEXT}`,
    `Detected Intent: ${swarmResult.intent}, Tone: ${swarmResult.tone}, Tools: ${swarmResult.recommendedTools.join(", ")}`,
    resumeData ? `User Resume Data: ${JSON.stringify(resumeData).slice(0, 2000)}` : "",
    memoryContext ? `User Memory Vault: ${memoryContext.slice(0, 1200)}` : "",
    "If creating a resume, include a ```component:cv JSON block. If creating a cover letter, write a polished letter.",
  ]
    .filter(Boolean)
    .join("\n\n");

  // 3. If HuggingFace is explicitly selected OR already loaded in browser during auto mode
  if (backend === "huggingface" || (backend === "auto" && cachedHfPipeline && cachedHfModelId === hfModel)) {
    const hfText = await tryHuggingFaceBrowser(systemPrompt, prompt, hfModel, onPhase);
    if (hfText) {
      onToken?.(hfText);
      return {
        text: hfText,
        backendUsed: "huggingface",
        swarmResult,
        privacyGuarantee: PRIVACY_GUARANTEE_TEXT,
      };
    }
  }

  // 4. Try Local Ollama if auto or ollama
  if (backend === "auto" || backend === "ollama") {
    onPhase?.("Checking local Ollama engine...");
    const ollamaText = await tryLocalOllama(systemPrompt, prompt, ollamaModel, onToken);
    if (ollamaText) {
      return {
        text: ollamaText,
        backendUsed: "ollama",
        swarmResult,
        privacyGuarantee: PRIVACY_GUARANTEE_TEXT,
      };
    }
  }

  // 5. Instant local Swarm-grounded generation (works 100% offline with zero downloads)
  onPhase?.("Generating grounded response locally...");
  const text = buildSwarmGroundedResponse(prompt, swarmResult, resumeData, memoryContext);
  onToken?.(text);

  return {
    text,
    backendUsed: "swarm-instant",
    swarmResult,
    privacyGuarantee: PRIVACY_GUARANTEE_TEXT,
  };
}
