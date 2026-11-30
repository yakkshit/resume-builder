import { AutoTokenizer, env } from '@xenova/transformers';
import * as ort from 'onnxruntime-node';
import path from 'path';
import fs from 'fs';

// Configure Transformers.js to use local models
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = false; // Disable browser cache for server-side execution

// Resolve the base and model directories
const MODELS_BASE_DIR = path.join(process.cwd(), 'public', 'models');
const MODEL_DIR = path.join(MODELS_BASE_DIR, 'hr-classifier');
const MODEL_FILE_PATH = path.join(MODEL_DIR, 'model.onnx');

env.localModelPath = MODELS_BASE_DIR;

let cachedTokenizer: any = null;
let cachedSession: ort.InferenceSession | null = null;
let customMockRunner: ((jobDescription: string, resumeText: string) => Promise<number>) | null = null;

export class TinyHRClassifier {
  /**
   * Check if the local model files exist
   */
  static isModelInstalled(): boolean {
    try {
      if (!fs.existsSync(MODEL_DIR)) return false;
      return (
        fs.existsSync(MODEL_FILE_PATH) &&
        (fs.existsSync(path.join(MODEL_DIR, 'tokenizer.json')) ||
          fs.existsSync(path.join(MODEL_DIR, 'config.json')))
      );
    } catch {
      return false;
    }
  }

  /**
   * Lazily loads the ONNX inference session and tokenizer.
   */
  static async getEngine() {
    if (!cachedTokenizer || !cachedSession) {
      if (!this.isModelInstalled()) {
        throw new Error(
          `[TinyHRClassifier] Local ONNX model files not found in ${MODEL_DIR}. Please unzip hr_classifier_onnx.zip into public/models/hr-classifier/`
        );
      }

      console.log('[TinyHRClassifier] Loading tokenizer from', MODEL_DIR);
      cachedTokenizer = await AutoTokenizer.from_pretrained('hr-classifier', {
        local_files_only: true,
      });

      console.log('[TinyHRClassifier] Loading ONNX session from', MODEL_FILE_PATH);
      cachedSession = await ort.InferenceSession.create(MODEL_FILE_PATH);
      console.log('[TinyHRClassifier] Model loaded successfully.');
    }

    return { tokenizer: cachedTokenizer, session: cachedSession };
  }

  /**
   * Calculates the match score between a Job Description and a Resume.
   * @returns A number between 0.0 and 1.0
   */
  static async getMatchScore(jobDescription: string, resumeText: string): Promise<number> {
    if (customMockRunner) {
      return customMockRunner(jobDescription, resumeText);
    }

    // Truncate inputs to prevent exceeding the 512 token limit of DistilBERT
    const maxLen = 250;
    const truncatedJD = (jobDescription || '').substring(0, maxLen).trim();
    const truncatedResume = (resumeText || '').substring(0, maxLen).trim();

    const inputText = `${truncatedJD} [SEP] ${truncatedResume}`;

    const { tokenizer, session } = await this.getEngine();

    const encoded = await tokenizer(inputText, {
      padding: true,
      truncation: true,
      max_length: 512,
    });

    const inputIdsData = encoded.input_ids.cpuData || encoded.input_ids.data;
    const attentionMaskData = encoded.attention_mask.cpuData || encoded.attention_mask.data;

    const feeds = {
      input_ids: new ort.Tensor('int64', inputIdsData, encoded.input_ids.dims),
      attention_mask: new ort.Tensor('int64', attentionMaskData, encoded.attention_mask.dims),
    };

    const results = await session.run(feeds);
    const output = results.logits || results[Object.keys(results)[0]];
    const rawScore = Number(output.data[0]);

    // Model outputs regression score (0.0 to 1.0)
    // If output is raw logit (>1 or <0), map with sigmoid; otherwise clamp
    if (rawScore > 1.0 || rawScore < 0.0) {
      return 1 / (1 + Math.exp(-rawScore));
    }
    return Math.max(0, Math.min(1, rawScore));
  }

  /**
   * Extracts top skills from a text (Simple heuristic fallback if we don't have a NER model yet)
   * In the future, this will use a token-classification ONNX model.
   */
  static extractKeywords(text: string): string[] {
    // Placeholder for future NER integration
    return [];
  }

  /**
   * Testing helper to inject a mock pipeline / runner
   */
  static _setPipeline(mock: any) {
    if (mock) {
      customMockRunner = async (jd: string, res: string) => {
        const resList = await mock(`${jd} [SEP] ${res}`);
        return resList[0]?.score ?? 0;
      };
    } else {
      customMockRunner = null;
      cachedTokenizer = null;
      cachedSession = null;
    }
  }
}
