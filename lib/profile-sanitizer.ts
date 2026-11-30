/**
 * Profile Sanitizer & Public Data Redaction Engine
 * 
 * Strict whitelist-based privacy hardening to ensure zero sensitive fields
 * (apiKeys, personal instructions, raw memory vault notes, phone, secrets)
 * leak into public profiles, API responses, or unauthenticated tool contexts.
 */

export interface PublicProfilePayload {
  name: string;
  avatarUrl?: string;
  targetRoles: string[];
  links: string[];
  publicBio: string;
  handle?: string;
}

const SENSITIVE_KEY_PATTERNS = [
  /key/i,
  /secret/i,
  /token/i,
  /passphrase/i,
  /password/i,
  /fingerprint/i,
  /vault/i,
  /instruction/i,
  /credential/i,
  /phone/i,
  /notes/i,
  /rag/i,
];

/**
 * Whitelist-based sanitizer for public profile pages (e.g. career.ai/@handle)
 * Guarantees that only safe public metadata is exposed.
 */
export function sanitizeForPublicProfile(user: any): PublicProfilePayload {
  if (!user || typeof user !== "object") {
    return {
      name: "",
      targetRoles: [],
      links: [],
      publicBio: "",
    };
  }

  // Safe name resolution
  const rawName = typeof user.name === "string" ? user.name.trim() : "";
  const name = rawName && rawName !== "Guest" && rawName !== "Career Professional" ? rawName : "Anonymous Builder";

  // Target roles resolution
  let targetRoles: string[] = [];
  if (Array.isArray(user.targetRoles)) {
    targetRoles = user.targetRoles.filter((r: any) => typeof r === "string" && r.trim().length > 0);
  } else if (typeof user.targetRole === "string" && user.targetRole.trim()) {
    targetRoles = [user.targetRole.trim()];
  } else if (user.preferences?.targetRoles && Array.isArray(user.preferences.targetRoles)) {
    targetRoles = user.preferences.targetRoles.filter((r: any) => typeof r === "string" && r.trim().length > 0);
  }

  // Safe public links
  let links: string[] = [];
  if (Array.isArray(user.links)) {
    links = user.links.filter((l: any) => typeof l === "string" && /^https?:\/\//i.test(l.trim()));
  }

  // Public bio
  const publicBio = typeof user.publicBio === "string" 
    ? user.publicBio.trim() 
    : typeof user.bio === "string" 
    ? user.bio.trim() 
    : "";

  // Handle
  const handle = typeof user.handle === "string" ? user.handle.trim().toLowerCase() : undefined;

  const result: PublicProfilePayload = {
    name,
    targetRoles,
    links,
    publicBio,
  };

  if (typeof user.avatarUrl === "string" && user.avatarUrl.trim()) {
    result.avatarUrl = user.avatarUrl.trim();
  }
  if (handle) {
    result.handle = handle;
  }

  return result;
}

/**
 * Deep redaction sanitizer that scans any object and removes sensitive keys
 */
export function redactSensitiveData<T extends Record<string, any>>(obj: T): Partial<T> {
  if (!obj || typeof obj !== "object") return {};
  
  const clean: Record<string, any> = {};

  for (const [k, v] of Object.entries(obj)) {
    // Check if key matches sensitive patterns
    const isSensitiveKey = SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(k));
    if (isSensitiveKey) {
      continue;
    }

    if (v && typeof v === "object" && !Array.isArray(v)) {
      clean[k] = redactSensitiveData(v);
    } else {
      clean[k] = v;
    }
  }

  return clean as Partial<T>;
}
