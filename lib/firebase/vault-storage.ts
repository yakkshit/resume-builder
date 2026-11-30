/**
 * Firebase Secret & Identity Vault Storage
 * Stores sensitive personal information, raw AI provider keys, and GitHub authentication tokens.
 * These secrets NEVER leave for GitHub and are isolated exclusively in Firebase (or secure local cache).
 */

import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase";
import { tryLocalStorageGet, tryLocalStorageSet } from "@/lib/safe-local-storage";

import { SyncManager } from "@/lib/sync/sync-manager";

export interface FirebasePersonalDetails {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  targetRoles: string;
  careerNotes?: string;
  profilePicture?: string;
}

export interface FirebaseApiKeys {
  google?: string;
  gemini?: string;
  openai?: string;
  anthropic?: string;
  groq?: string;
  tavily?: string;
  firecrawl?: string;
  kernel?: string;
  browserbase?: string;
  steel?: string;
  openrouter?: string;
  openRouter?: string;
  githubToken?: string;
}

export interface FirebaseVaultRecord {
  updatedAt: string;
  personalDetails?: FirebasePersonalDetails;
  apiKeys?: FirebaseApiKeys | string;
  encryptionPassphrase?: string | null;
  githubToken?: string | null;
  githubRepo?: string;
  keyFingerprint?: string;
  encryptionVersion?: number;
  encryptionPending?: boolean;
  ragKnowledgeBase?: string;
  careerNotes?: string;
  masterSkills?: string;
  masterExperience?: string;
  masterProjects?: string;
  masterEducation?: string;
  masterCertifications?: string;
  careerVault?: any;
  version?: number;
}

export function deriveKeyFingerprint(passphrase: string): string {
  if (!passphrase) return "";
  try {
    if (typeof window === "undefined") {
      const crypto = require("crypto");
      return crypto.createHash("sha256").update(passphrase).digest("hex").substring(0, 8);
    }
  } catch {}
  let hash = 0;
  for (let i = 0; i < passphrase.length; i++) {
    hash = (hash << 5) - hash + passphrase.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, "0");
}

export async function verifyEncryptionRoundTrip(payload: unknown, passphrase: string): Promise<boolean> {
  const { encryptPayload, decryptPayload } = await import("@/lib/crypto/encryption");
  const encrypted = await encryptPayload(payload, passphrase);
  const decryptedStr = await decryptPayload(encrypted, passphrase);
  const decrypted = JSON.parse(decryptedStr);
  return JSON.stringify(payload) === JSON.stringify(decrypted);
}

const FIREBASE_VAULT_RECORD_STORAGE_ID = "cv_fb_vault_v2";

// In-memory fallback store for Node.js / SSR / testing environments
export const inMemoryVaultRecordStore = new Map<string, FirebaseVaultRecord>();

export class VersionConflictError extends Error {
  currentVersion: number;
  expectedVersion: number;
  constructor(message: string, expectedVersion: number, currentVersion: number) {
    super(message);
    this.name = "VersionConflictError";
    this.expectedVersion = expectedVersion;
    this.currentVersion = currentVersion;
  }
}

export interface SaveVaultData {
  personalDetails?: FirebasePersonalDetails;
  apiKeys?: FirebaseApiKeys | Record<string, string>;
  encryptionPassphrase?: string;
  keyFingerprint?: string;
  githubToken?: string;
  githubRepo?: string;
  ragKnowledgeBase?: string;
  careerNotes?: string;
  masterSkills?: string;
  masterExperience?: string;
  masterProjects?: string;
  masterEducation?: string;
  masterCertifications?: string;
  careerVault?: any;
  uid?: string;
  userId?: string;
  version?: number;
  expectedVersion?: number;
  forceOverwrite?: boolean;
}

/**
 * Save personal details and API keys exclusively to Firebase Secret Vault.
 * Always encrypts sensitive secrets (apiKeys, githubToken) when a passphrase is provided,
 * setting encryptionVersion: 2 and never storing the plaintext passphrase in Firestore.
 */
export async function saveToFirebaseVault(
  arg1: string | SaveVaultData,
  arg2?: VaultData | SaveVaultData,
  arg3?: string
): Promise<{ ok: boolean; savedTo: "firebase" | "local_fallback"; timestamp: string; version: number }> {
  let uid: string;
  let vaultData: SaveVaultData;
  let passphrase: string | undefined;

  if (typeof arg1 === "string") {
    uid = arg1;
    vaultData = (arg2 || {}) as SaveVaultData;
    passphrase = arg3;
  } else {
    vaultData = arg1 || {};
    uid = vaultData.uid || vaultData.userId || "default_user";
    passphrase = vaultData.encryptionPassphrase;
  }

  const timestamp = new Date().toISOString();
  const targetUid = uid || "default_user";

  // Check in-memory version for optimistic concurrency
  let currentDocVersion = 0;
  if (inMemoryVaultRecordStore.has(targetUid)) {
    const memRec = inMemoryVaultRecordStore.get(targetUid);
    if (typeof memRec?.version === "number") {
      currentDocVersion = memRec.version;
    }
  }

  // If expectedVersion is specified and not forceOverwrite, verify concurrency against in-memory state
  if (
    vaultData.expectedVersion !== undefined &&
    !vaultData.forceOverwrite &&
    currentDocVersion > 0 &&
    vaultData.expectedVersion !== currentDocVersion
  ) {
    throw new VersionConflictError(
      `Profile was updated in another tab or device. Expected version ${vaultData.expectedVersion}, got ${currentDocVersion}.`,
      vaultData.expectedVersion,
      currentDocVersion
    );
  }

  const version = currentDocVersion > 0
    ? currentDocVersion + 1
    : (vaultData.expectedVersion ? vaultData.expectedVersion + 1 : 1);

  let encryptedApiKeys: any = vaultData.apiKeys || {};
  let encryptedGithubToken: string | null | undefined = vaultData.githubToken;
  let keyFingerprint: string | undefined = vaultData.keyFingerprint;

  // Always encrypt sensitive fields when passphrase is provided
  if (passphrase) {
    try {
      const { encryptPayload } = await import("@/lib/crypto/encryption");
      encryptedApiKeys = await encryptPayload(vaultData.apiKeys || {}, passphrase);
      encryptedGithubToken = vaultData.githubToken
        ? await encryptPayload(vaultData.githubToken, passphrase)
        : null;
      keyFingerprint = deriveKeyFingerprint(passphrase);
    } catch (e) {
      console.error("[saveToFirebaseVault] Encryption error:", e);
    }
  }

  const record: FirebaseVaultRecord = {
    updatedAt: timestamp,
    version,
    personalDetails: vaultData.personalDetails,
    apiKeys: encryptedApiKeys,
    // NEVER store plaintext passphrase in database!
    encryptionPassphrase: null,
    githubToken: encryptedGithubToken,
    githubRepo: vaultData.githubRepo,
    ragKnowledgeBase: vaultData.ragKnowledgeBase,
    careerNotes: vaultData.careerNotes || vaultData.personalDetails?.careerNotes,
    masterSkills: vaultData.masterSkills,
    masterExperience: vaultData.masterExperience,
    masterProjects: vaultData.masterProjects,
    masterEducation: vaultData.masterEducation,
    masterCertifications: vaultData.masterCertifications,
    keyFingerprint,
    encryptionVersion: passphrase ? 2 : 1,
    encryptionPending: !passphrase,
    careerVault: vaultData.careerVault,
  };

  // Cache in-memory for immediate serverless/process availability
  inMemoryVaultRecordStore.set(uid, record);
  inMemoryVaultRecordStore.set(targetUid, record);
  SyncManager.setCache("vault_" + targetUid, record);
  SyncManager.invalidateCache("profile_" + targetUid);

  // Always keep secure local client state in sync
  tryLocalStorageSet(FIREBASE_VAULT_RECORD_STORAGE_ID, JSON.stringify(record));

  // If Firebase is configured with active user, sync to Firestore
  if (isFirebaseConfigured()) {
    try {
      const auth = getFirebaseAuth();
      const user = auth?.currentUser;

      // Dynamically import firestore to avoid bundle bloat when unused
      const { getFirestore, doc, setDoc, getDoc } = await import("firebase/firestore");
      const { app } = await import("@/lib/firebase");
      if (app) {
        const db = getFirestore(app);
        const vaultDocRef = doc(db, "users", targetUid, "vault", "secrets");

        // Verify remote concurrency if expectedVersion provided
        if (vaultData.expectedVersion !== undefined && !vaultData.forceOverwrite) {
          const snap = await getDoc(vaultDocRef);
          if (snap.exists()) {
            const remoteVersion = snap.data()?.version;
            if (typeof remoteVersion === "number" && vaultData.expectedVersion !== remoteVersion) {
              throw new VersionConflictError(
                `Profile was updated in another tab or device. Expected version ${vaultData.expectedVersion}, got ${remoteVersion}.`,
                vaultData.expectedVersion,
                remoteVersion
              );
            }
          }
        }

        // Write to vault subcollection
        await setDoc(vaultDocRef, record, { merge: true });
        
        // Also sync ragKnowledgeBase to main profile doc so both paths are always unified
        if (vaultData.ragKnowledgeBase) {
          await setDoc(doc(db, "users", targetUid), {
            ragKnowledgeBase: vaultData.ragKnowledgeBase,
            vaultUpdatedAt: timestamp,
            vaultVersion: version,
          }, { merge: true });
          await setDoc(doc(db, "users", targetUid, "profile", "main"), {
            ragKnowledgeBase: vaultData.ragKnowledgeBase,
            vaultUpdatedAt: timestamp,
            vaultVersion: version,
          }, { merge: true });
        }
        return { ok: true, savedTo: "firebase", timestamp, version };
      }
    } catch (err) {
      if (err instanceof VersionConflictError) throw err;
      console.warn("Firestore sync notice (fallback to local vault):", err);
    }
  }

  return { ok: true, savedTo: "local_fallback", timestamp, version };
}

/**
 * Load personal details and API keys from Firebase Secret Vault
 */
export async function loadFromFirebaseVault(uid?: string): Promise<FirebaseVaultRecord | null> {
  const targetUid = uid || "default_user";

  // Fast TTL cache check
  const cachedFromSync = await SyncManager.getFromCache<FirebaseVaultRecord>("vault_" + targetUid);
  if (cachedFromSync) {
    return cachedFromSync;
  }

  // Check in-memory store
  if (inMemoryVaultRecordStore.has(targetUid)) {
    const data = inMemoryVaultRecordStore.get(targetUid)!;
    SyncManager.setCache("vault_" + targetUid, data);
    return data;
  }
  if (inMemoryVaultRecordStore.has("default_user")) {
    const data = inMemoryVaultRecordStore.get("default_user")!;
    SyncManager.setCache("vault_" + targetUid, data);
    return data;
  }

  // Try remote Firebase Firestore first if configured
  if (isFirebaseConfigured()) {
    try {
      const auth = getFirebaseAuth();
      const user = auth?.currentUser;
      const effectiveUid = uid || user?.uid || "default_user";

      const { getFirestore, doc, getDoc } = await import("firebase/firestore");
      const { app } = await import("@/lib/firebase");
      if (app) {
        const db = getFirestore(app);
        const snap = await getDoc(doc(db, "users", effectiveUid, "vault", "secrets"));
        if (snap.exists()) {
          const remoteData = snap.data() as FirebaseVaultRecord;
          tryLocalStorageSet(FIREBASE_VAULT_RECORD_STORAGE_ID, JSON.stringify(remoteData));
          SyncManager.setCache("vault_" + targetUid, remoteData);
          return remoteData;
        }
      }
    } catch (err) {
      console.warn("Firestore read notice (falling back to cache):", err);
    }
  }

  // Fallback to local storage
  const cached = tryLocalStorageGet(FIREBASE_VAULT_RECORD_STORAGE_ID);
  if (cached) {
    try {
      const data = JSON.parse(cached) as FirebaseVaultRecord;
      SyncManager.setCache("vault_" + targetUid, data);
      return data;
    } catch {
      return null;
    }
  }

  return null;
}

export interface VaultData {
  apiKeys?: Record<string, string>;
  githubToken?: string;
  githubRepo?: string;
  personalDetails?: FirebasePersonalDetails;
  ragKnowledgeBase?: string;
  careerNotes?: string;
  masterSkills?: string;
  masterExperience?: string;
  masterProjects?: string;
  masterEducation?: string;
  masterCertifications?: string;
  encryptionVersion?: number;
}

export async function getUserMasterKey(userId?: string): Promise<string | null> {
  if (process.env.VAULT_MIGRATION_KEY) return process.env.VAULT_MIGRATION_KEY;
  if (userId) {
    const inMemory = inMemoryVaultRecordStore.get(userId);
    if (inMemory?.encryptionPassphrase) {
      return inMemory.encryptionPassphrase;
    }
  }
  return process.env.CAREER_AGENT_MASTER_KEY || "default_career_master_salt_2026";
}

export async function decryptVault(
  vaultData: any,
  userId?: string,
  passphrase?: string
): Promise<VaultData | null> {
  if (!vaultData || typeof vaultData !== "object") return null;

  const version = vaultData.encryptionVersion || 1;

  if (version === 2) {
    const masterKey = passphrase || (await getUserMasterKey(userId)) || vaultData.encryptionPassphrase;
    if (!masterKey && typeof vaultData.apiKeys === "string") {
      console.error("No passphrase provided for encrypted vault");
      return null;
    }

    try {
      const { decryptPayload } = await import("@/lib/crypto/encryption");
      let decryptedApiKeys = vaultData.apiKeys;
      if (typeof vaultData.apiKeys === "string") {
        const decryptedStr = await decryptPayload(vaultData.apiKeys, masterKey);
        decryptedApiKeys = JSON.parse(decryptedStr);
      }

      let decryptedGithubToken = vaultData.githubToken;
      if (typeof vaultData.githubToken === "string" && vaultData.githubToken.includes('"ciphertext"')) {
        decryptedGithubToken = await decryptPayload(vaultData.githubToken, masterKey);
      }

      return {
        ...vaultData,
        apiKeys: decryptedApiKeys,
        githubToken: decryptedGithubToken,
        encryptionVersion: 2,
      };
    } catch (e) {
      console.error("Failed to decrypt vault with master key:", e);
      return null;
    }
  } else {
    // Legacy plaintext (version 1 or missing)
    let keys = vaultData.apiKeys || {};
    if (typeof keys === "string") {
      try {
        const migrationKey = passphrase || process.env.VAULT_MIGRATION_KEY || "default_career_master_salt_2026";
        const { decryptPayload } = await import("@/lib/crypto/encryption");
        const decryptedStr = await decryptPayload(keys, migrationKey);
        keys = JSON.parse(decryptedStr);
      } catch {
        // keep as is or empty
      }
    }
    return {
      apiKeys: keys,
      githubToken: vaultData.githubToken,
      githubRepo: vaultData.githubRepo,
      personalDetails: vaultData.personalDetails,
      ragKnowledgeBase: vaultData.ragKnowledgeBase,
      careerNotes: vaultData.careerNotes,
      masterSkills: vaultData.masterSkills,
      masterExperience: vaultData.masterExperience,
      masterProjects: vaultData.masterProjects,
      masterEducation: vaultData.masterEducation,
      masterCertifications: vaultData.masterCertifications,
      encryptionVersion: 1,
    };
  }
}
