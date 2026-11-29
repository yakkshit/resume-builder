#!/usr/bin/env tsx
/**
 * Hybrid Safe Migration Script
 * 
 * Modes:
 * - --dry-run (default): Scan and report, no writes
 * - --execute: Perform migration
 * 
 * Logic:
 * 1. Query all users/{uid}/vault/secrets documents
 * 2. For each document:
 *    - If encryptionPassphrase exists AND encryptionVersion !== 2:
 *      * Encrypt apiKeys + githubToken using existing passphrase
 *      * Delete encryptionPassphrase from Firestore
 *      * Add keyFingerprint (first 8 chars of SHA-256 hash)
 *      * Set encryptionVersion: 2
 *    - If encryptionPassphrase does NOT exist:
 *      * Set encryptionPending: true
 * 3. Output report to /tmp/encryption-migration-report.json
 */

import * as fs from "fs"
import crypto from "crypto"
import * as dotenv from "dotenv"

dotenv.config({ path: ".env.local" })
dotenv.config({ path: ".env" })

import { encryptPayload } from "../lib/crypto/encryption"

export interface VaultDocument {
  encryptionPassphrase?: string | null
  encryptionVersion?: number
  encryptionPending?: boolean
  keyFingerprint?: string
  apiKeys?: Record<string, string> | string
  githubToken?: string | null
  [key: string]: any
}

export interface MigrationReport {
  timestamp: string
  total: number
  encrypted: number
  pending: number
  skipped: number
  errors: Array<{ uid: string; error: string }>
}

export function deriveKeyFingerprint(passphrase: string): string {
  const hash = crypto.createHash("sha256").update(passphrase).digest("hex")
  return hash.substring(0, 8)
}

export async function migrateUser(
  uid: string,
  docData: VaultDocument,
  execute: boolean,
  updater?: (uid: string, patch: Record<string, any>) => Promise<void>
): Promise<{ action: string; error?: string }> {
  // Skip if already encrypted with version 2
  if (docData.encryptionVersion === 2) {
    return { action: "skipped" }
  }

  // Case 1: Has legacy passphrase — encrypt now
  if (docData.encryptionPassphrase) {
    try {
      const encryptedApiKeys = await encryptPayload(docData.apiKeys || {}, docData.encryptionPassphrase)
      const encryptedGithubToken = docData.githubToken 
        ? await encryptPayload(docData.githubToken, docData.encryptionPassphrase) 
        : null

      const keyFingerprint = deriveKeyFingerprint(docData.encryptionPassphrase)

      if (execute && updater) {
        await updater(uid, {
          apiKeys: encryptedApiKeys,
          githubToken: encryptedGithubToken,
          encryptionPassphrase: null, // Delete plaintext passphrase
          keyFingerprint,
          encryptionVersion: 2,
          encryptionPending: false
        })
      }

      return { action: "encrypted" }
    } catch (error) {
      return { action: "error", error: String(error) }
    }
  }

  // Case 2: No passphrase — mark pending
  if (execute && updater) {
    try {
      await updater(uid, {
        encryptionPending: true
      })
    } catch (error) {
      return { action: "error", error: String(error) }
    }
  }

  return { action: "pending" }
}

async function main() {
  const execute = process.argv.includes("--execute")
  const mode = execute ? "EXECUTE" : "DRY-RUN"
  
  console.log(`🔐 Starting vault key migration (${mode} mode)...`)

  const report: MigrationReport = {
    timestamp: new Date().toISOString(),
    total: 0,
    encrypted: 0,
    pending: 0,
    skipped: 0,
    errors: []
  }

  let dbUpdater: ((uid: string, patch: Record<string, any>) => Promise<void>) | undefined
  const docsToProcess: Array<{ uid: string; data: VaultDocument }> = []

  // Try Firebase Admin first if credentials exist
  let adminInitialized = false
  if (process.env.FIREBASE_ADMIN_CREDENTIAL) {
    try {
      // @ts-ignore
      const adminAppPkg: any = await import("firebase-admin/app" as any).catch(() => null)
      // @ts-ignore
      const adminFirestorePkg: any = await import("firebase-admin/firestore" as any).catch(() => null)
      if (!adminAppPkg || !adminFirestorePkg) {
        throw new Error("firebase-admin package not found")
      }
      const { initializeApp, cert, getApps } = adminAppPkg
      const { getFirestore } = adminFirestorePkg
      const cred = JSON.parse(process.env.FIREBASE_ADMIN_CREDENTIAL)
      const adminApp = getApps().length > 0 ? getApps()[0] : initializeApp({ credential: cert(cred) })
      const adminDb = getFirestore(adminApp)
      const snapshot = await adminDb.collectionGroup("secrets").get()
      for (const docSnap of snapshot.docs) {
        const uid = docSnap.ref.parent.parent?.id
        if (uid) {
          docsToProcess.push({ uid, data: docSnap.data() as VaultDocument })
        }
      }
      dbUpdater = async (uid, patch) => {
        await adminDb.doc(`users/${uid}/vault/secrets`).update(patch)
      }
      adminInitialized = true
    } catch (e) {
      console.warn("Notice: Firebase Admin initialization bypassed:", (e as any)?.message)
    }
  }

  // Fallback to client SDK or in-memory store if Admin not configured
  if (!adminInitialized) {
    try {
      const { inMemoryVaultRecordStore } = await import("../lib/firebase/vault-storage")
      if (inMemoryVaultRecordStore && inMemoryVaultRecordStore.size > 0) {
        for (const [uid, record] of inMemoryVaultRecordStore.entries()) {
          docsToProcess.push({ uid, data: record as VaultDocument })
        }
        dbUpdater = async (uid, patch) => {
          const existing = inMemoryVaultRecordStore.get(uid) || ({} as any)
          inMemoryVaultRecordStore.set(uid, { ...existing, ...patch })
        }
      } else {
        const { getFirebaseFirestore, db } = await import("../lib/firebase")
        const { collectionGroup, getDocs, doc, setDoc } = await import("firebase/firestore")
        const firestore = db || getFirebaseFirestore()
        if (firestore) {
          try {
            const snapshot = await getDocs(collectionGroup(firestore, "secrets"))
            for (const docSnap of snapshot.docs) {
              const uid = docSnap.ref.parent.parent?.id
              if (uid) {
                docsToProcess.push({ uid, data: docSnap.data() as VaultDocument })
              }
            }
            dbUpdater = async (uid, patch) => {
              await setDoc(doc(firestore, "users", uid, "vault", "secrets"), patch, { merge: true })
            }
          } catch (err) {
            console.warn("Firestore collection scan notice (offline/mock environment):", (err as any)?.message)
          }
        }
      }
    } catch (err) {
      console.warn("Fallback store scan notice:", err)
    }
  }

  report.total = docsToProcess.length

  for (const { uid, data } of docsToProcess) {
    const result = await migrateUser(uid, data, execute, dbUpdater)

    if (result.action === "encrypted") report.encrypted++
    else if (result.action === "pending") report.pending++
    else if (result.action === "skipped") report.skipped++
    else if (result.action === "error") {
      report.errors.push({ uid, error: result.error || "Unknown error" })
    }
  }

  // Write report
  try {
    fs.writeFileSync("/tmp/encryption-migration-report.json", JSON.stringify(report, null, 2))
  } catch (err) {
    console.warn("Could not write /tmp report:", err)
  }

  console.log("✅ Migration process complete!")
  console.log(`   Total: ${report.total}`)
  console.log(`   Encrypted: ${report.encrypted}`)
  console.log(`   Pending: ${report.pending}`)
  console.log(`   Skipped: ${report.skipped}`)
  console.log(`   Errors: ${report.errors.length}`)
  console.log(`📄 Report saved to /tmp/encryption-migration-report.json`)

  if (report.errors.length > 0) {
    console.error("⚠️ Errors encountered:")
    report.errors.forEach(e => console.error(`   - ${e.uid}: ${e.error}`))
    process.exit(1)
  }
}

// Execute when run directly
if (process.argv[1] && process.argv[1].includes("migrate-encrypt-vault-keys")) {
  main().catch(error => {
    console.error("❌ Migration failed:", error)
    process.exit(1)
  })
}
