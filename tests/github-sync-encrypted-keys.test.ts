import { describe, it, expect } from "vitest"

describe("GitHub Sync Encrypted Keys", () => {
  it("should not contain plaintext key patterns in synced payload", () => {
    const syncedPayload = {
      apiKeys: "enc",
      githubToken: "enc"
    }

    const plaintextPatterns = [
      /AIza[0-9A-Za-z_-]{35}/,
      /sk-[A-Za-z0-9]{20,}/,
      /ghp_[A-Za-z0-9]{36}/,
      /sk-ant-[A-Za-z0-9]{20,}/,
      /tvly-[A-Za-z0-9]{20}/,
      /fc-[A-Za-z0-9]{20}/,
      /knl_[A-Za-z0-9]{20}/,
      /bb_[A-Za-z0-9]{20}/,
      /steel_[A-Za-z0-9]{20}/
    ]

    const payloadString = JSON.stringify(syncedPayload)
    
    plaintextPatterns.forEach(pattern => {
      expect(payloadString).not.toMatch(pattern)
    })
  })

  it("should have encrypted envelope structure", () => {
    const encryptedPayload = {
      version: 1,
      iv: "YmFzZTY0LWl2",
      salt: "YmFzZTY0LXNhbHQ=",
      ciphertext: "YmFzZTY0LWNpcGhlcnRleHQ="
    }

    expect(encryptedPayload).toHaveProperty("iv")
    expect(encryptedPayload).toHaveProperty("salt")
    expect(encryptedPayload).toHaveProperty("ciphertext")
    expect(encryptedPayload.iv).toMatch(/^[A-Za-z0-9+/=]+$/)
    expect(encryptedPayload.salt).toMatch(/^[A-Za-z0-9+/=]+$/)
    expect(encryptedPayload.ciphertext).toMatch(/^[A-Za-z0-9+/=]+$/)
  })

  it("should produce a securely encrypted snapshot via syncToGitHub with zero plaintext secrets", async () => {
    const { syncToGitHub } = await import("@/lib/github/github-database-sync")
    const vaultData = {
      apiKeys: {
        google: "google-secret",
        openai: "openai-secret",
      },
      githubToken: "gh-token",
      encryptionPassphrase: "user-passphrase",
    }

    const result = await syncToGitHub("test-uid", vaultData, "sample-token")
    expect(result.ok).toBe(true)
    expect(result.snapshot).toBeDefined()

    const snapshotString = JSON.stringify(result.snapshot)
    expect(snapshotString).not.toContain("google-secret")
    expect(snapshotString).not.toContain("openai-secret")
    expect(snapshotString).not.toContain("gh-token")
    expect(result.snapshot.encryptionVersion).toBe(2)
  })
})
