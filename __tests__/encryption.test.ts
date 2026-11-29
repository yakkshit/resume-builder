import { describe, it, expect } from 'vitest'
import { encryptPayload, decryptPayload } from '@/lib/crypto/encryption'

describe('Zero-Knowledge AES-256-GCM Encryption', () => {
  const testPassphrase = 'user_super_secure_passphrase_123'
  const sampleData = {
    chatId: 'session-42',
    messages: [
      { role: 'user', content: 'Tailor my resume for Google Staff SWE' },
      { role: 'assistant', content: "Here's your tailored resume draft" },
    ],
    resumeData: {
      basicInfo: { name: 'Alice Developer', email: 'alice@example.com' },
    },
  }

  it('encrypts data into ciphertext envelope and decrypts back successfully', async () => {
    const encrypted = await encryptPayload(sampleData, testPassphrase)
    expect(typeof encrypted).toBe('string')
    expect(encrypted).not.toContain('Alice Developer')

    const decrypted = await decryptPayload(encrypted, testPassphrase)
    const parsed = JSON.parse(decrypted)
    expect(parsed.chatId).toBe('session-42')
    expect(parsed.resumeData.basicInfo.name).toBe('Alice Developer')
  })

  it('fails decryption when provided an invalid passphrase', async () => {
    const encrypted = await encryptPayload('Top secret career notes', testPassphrase)
    await expect(decryptPayload(encrypted, 'wrong_passphrase')).rejects.toThrow()
  })

  it('fails decryption if ciphertext is tampered with', async () => {
    const encrypted = await encryptPayload('Safe data', testPassphrase)
    const envelope = JSON.parse(encrypted)
    envelope.ciphertext = 'AAAA' + envelope.ciphertext.slice(4) // Tamper
    await expect(decryptPayload(JSON.stringify(envelope), testPassphrase)).rejects.toThrow()
  })

  it('should encrypt vault on save when passphrase is provided', async () => {
    const { saveToFirebaseVault, loadFromFirebaseVault } = await import('@/lib/firebase/vault-storage')
    const vaultData = {
      apiKeys: { google: 'test-key-123' },
      githubToken: 'ghp_test123',
    }
    const passphrase = 'test-passphrase'

    await saveToFirebaseVault('test-user', vaultData, passphrase)

    // Read back from vault storage
    const data = await loadFromFirebaseVault('test-user')

    // Should be encrypted
    expect(data?.encryptionVersion).toBe(2)
    expect(data?.apiKeys).not.toEqual(vaultData.apiKeys)
    expect(data?.githubToken).not.toBe(vaultData.githubToken)
    expect(data?.keyFingerprint).toBeDefined()
    expect(data?.encryptionPassphrase).toBeFalsy()
  })

  it('should decrypt vault with correct passphrase', async () => {
    const { saveToFirebaseVault, loadFromFirebaseVault, decryptVault } = await import('@/lib/firebase/vault-storage')
    const vaultData = {
      apiKeys: { google: 'test-key-123' },
      githubToken: 'ghp_test123',
    }
    const passphrase = 'test-passphrase'

    await saveToFirebaseVault('test-user-2', vaultData, passphrase)

    const docData = await loadFromFirebaseVault('test-user-2')
    const decrypted = await decryptVault(docData, 'test-user-2', passphrase)

    expect(decrypted?.apiKeys).toEqual(vaultData.apiKeys)
    expect(decrypted?.githubToken).toBe(vaultData.githubToken)
  })

  it('should fail to decrypt with wrong passphrase', async () => {
    const { saveToFirebaseVault, loadFromFirebaseVault, decryptVault } = await import('@/lib/firebase/vault-storage')
    const vaultData = {
      apiKeys: { google: 'test-key-123' },
    }
    const passphrase = 'correct-passphrase'

    await saveToFirebaseVault('test-user-3', vaultData, passphrase)

    const docData = await loadFromFirebaseVault('test-user-3')
    const decrypted = await decryptVault(docData, 'test-user-3', 'wrong-passphrase')

    expect(decrypted).toBeNull()
  })

  it('should handle round trip verification helper', async () => {
    const { verifyEncryptionRoundTrip } = await import('@/lib/firebase/vault-storage')
    const payload = { key: 'secret-data', count: 42 }
    const ok = await verifyEncryptionRoundTrip(payload, 'sample-key')
    expect(ok).toBe(true)
  })
})
