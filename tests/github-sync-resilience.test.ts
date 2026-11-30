import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  fetchWithExponentialBackoff,
  syncToGitHub,
  SyncStatus,
  getSyncStatus,
  subscribeSyncStatus,
} from "@/lib/github/github-database-sync";

describe("GitHub Sync Resilience & Background Queue", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("retries on 500 server errors with exponential backoff and succeeds on 3rd attempt", async () => {
    let callCount = 0;

    global.fetch = vi.fn(async () => {
      callCount++;
      if (callCount < 3) {
        return new Response(JSON.stringify({ message: "Internal Server Error" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: true, data: "success" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const res = await fetchWithExponentialBackoff(
      "https://api.github.com/test-endpoint",
      {},
      { maxRetries: 3, initialDelayMs: 10, backoffFactor: 2 }
    );

    expect(callCount).toBe(3);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.data).toBe("success");
  });

  it("handles 403 Rate Limit with X-RateLimit-Reset header and schedules retry", async () => {
    let callCount = 0;
    const nowEpochSec = Math.floor(Date.now() / 1000);

    global.fetch = vi.fn(async () => {
      callCount++;
      if (callCount === 1) {
        return new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
          status: 403,
          headers: {
            "Content-Type": "application/json",
            "x-ratelimit-reset": (nowEpochSec + 1).toString(),
          },
        });
      }
      return new Response(JSON.stringify({ login: "octocat" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const res = await fetchWithExponentialBackoff(
      "https://api.github.com/user",
      {},
      { maxRetries: 3, initialDelayMs: 10 }
    );

    expect(callCount).toBe(2);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.login).toBe("octocat");
  });

  it("does not retry 404 Not Found errors", async () => {
    let callCount = 0;

    global.fetch = vi.fn(async () => {
      callCount++;
      return new Response(JSON.stringify({ message: "Not Found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    });

    const res = await fetchWithExponentialBackoff(
      "https://api.github.com/repos/owner/missing",
      {},
      { maxRetries: 3, initialDelayMs: 10 }
    );

    expect(callCount).toBe(1);
    expect(res.status).toBe(404);
  });

  it("asserts syncToGitHub returns immediately and does not block the caller", async () => {
    let networkFetchCompleted = false;
    // Mock slow background network fetch
    global.fetch = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      networkFetchCompleted = true;
      return new Response(JSON.stringify({ login: "octocat" }), { status: 200 });
    });

    const vaultData = {
      apiKeys: { google: "key-123" },
      githubToken: "tok-456",
    };

    const result = await syncToGitHub("test-user-id", vaultData, "gh_token_123");

    // Must return immediately before the background network fetch completes
    expect(networkFetchCompleted).toBe(false);
    expect(result.ok).toBe(true);
    expect(result.snapshot).toBeDefined();
    expect(result.snapshot.encryptionVersion).toBe(2);
  });

  it("publishes reactive SyncStatus changes through subscribeSyncStatus", async () => {
    const statuses: SyncStatus[] = [];
    const unsubscribe = subscribeSyncStatus((status) => {
      statuses.push(status);
    });

    expect(statuses.length).toBeGreaterThan(0);
    unsubscribe();
  });
});
