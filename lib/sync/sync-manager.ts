/**
 * In-memory TTL sync cache manager
 * Ensures temporary fast reads without showing stale localStorage data
 */

export class SyncManager {
  private static cache = new Map<string, { data: any; timestamp: number }>();
  private static CACHE_TTL = 5000; // 5 seconds

  static async getFromCache<T>(key: string): Promise<T | null> {
    const cached = this.cache.get(key);
    if (!cached) return null;
    if (Date.now() - cached.timestamp > this.CACHE_TTL) {
      this.cache.delete(key);
      return null;
    }
    return cached.data as T;
  }

  static setCache<T>(key: string, data: T): void {
    this.cache.set(key, { data, timestamp: Date.now() });
  }

  static invalidateCache(key: string): void {
    this.cache.delete(key);
  }

  static clear(): void {
    this.cache.clear();
  }
}
