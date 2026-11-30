/**
 * Handle Validation and Slug Sanitization Engine
 */

export const RESERVED_HANDLES = new Set([
  "admin",
  "api",
  "support",
  "system",
  "root",
  "careeragent",
  "cedzlabs",
  "localhost",
  "null",
  "undefined",
]);

export const HANDLE_REGEX = /^[a-z0-9_]{3,20}$/;

export interface HandleValidationResult {
  valid: boolean;
  error?: string;
  sanitized: string;
}

/**
 * Transforms any raw user string into a valid slug format (lowercase, underscores for spaces, max 20 chars)
 */
export function sanitizeHandle(raw: string): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);
}

/**
 * Validates a handle against length, characters, and reserved blocklist
 */
export function validateHandle(raw: string): HandleValidationResult {
  const sanitized = sanitizeHandle(raw);

  if (sanitized.length === 0) {
    return {
      valid: false,
      error: "Handle cannot be empty",
      sanitized,
    };
  }

  if (sanitized.length < 3) {
    return {
      valid: false,
      error: "Handle must be at least 3 characters",
      sanitized,
    };
  }

  if (sanitized.length > 20) {
    return {
      valid: false,
      error: "Handle cannot exceed 20 characters",
      sanitized,
    };
  }

  if (RESERVED_HANDLES.has(sanitized)) {
    return {
      valid: false,
      error: `'${sanitized}' is a reserved handle and cannot be claimed`,
      sanitized,
    };
  }

  if (!HANDLE_REGEX.test(sanitized)) {
    return {
      valid: false,
      error: "Handle must be 3-20 characters, lowercase letters, numbers, underscores only",
      sanitized,
    };
  }

  return {
    valid: true,
    sanitized,
  };
}
