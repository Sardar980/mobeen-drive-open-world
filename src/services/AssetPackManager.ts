export interface HDPackFileEntry {
  id: string;
  localKey: string;
  url: string;
  bytes: number;
  md5?: string;
}

export interface HDPackDef {
  id: string;
  title: string;
  description: string;
  license: string;
  recommendedTier: string;
  fileCount: number;
  totalBytes: number;
  totalMiB: number;
  files: HDPackFileEntry[];
}

export interface HDPacksManifest {
  version: string;
  coreBundledBytes: number;
  coreBundledMiB: number;
  hdPacksTotalBytes: number;
  hdPacksTotalMiB: number;
  combinedTotalMiB: number;
  packs: HDPackDef[];
}

export interface StorageCheckResult {
  supported: boolean;
  quotaMiB: number;
  usageMiB: number;
  availableMiB: number;
}

export interface PackDownloadProgress {
  packId: string;
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  currentFileIndex: number;
  totalFiles: number;
  currentFileName: string;
}

const CACHE_NAME = 'mobeen-drive-hd-packs-v1.2';
const INSTALLED_KEY = 'mobeen_drive_installed_hd_packs_v1';

class AssetPackManagerService {
  private manifest: HDPacksManifest | null = null;
  private bundledPackIds = new Set<string>();
  private bundledChecked = false;
  private abortControllers = new Map<string, AbortController>();

  public async detectBundledOfflinePacks(): Promise<string[]> {
    if (this.bundledChecked) return Array.from(this.bundledPackIds);
    this.bundledChecked = true;
    try {
      const resp = await fetch('./assets/hd-packs/bundled-index.json');
      if (resp.ok) {
        const idx = (await resp.json()) as { bundledOffline?: boolean; packs?: Record<string, unknown[]> };
        if (idx?.bundledOffline && idx.packs) {
          for (const pid of Object.keys(idx.packs)) {
            this.bundledPackIds.add(pid);
          }
          if (this.bundledPackIds.size > 0) {
            this.setInstalledPackIds([...this.getInstalledPackIds(), ...Array.from(this.bundledPackIds)]);
          }
        }
      }
    } catch {
      // Web build streams optional 4K packs on demand via manifest
    }
    return Array.from(this.bundledPackIds);
  }

  public async loadManifest(): Promise<HDPacksManifest | null> {
    await this.detectBundledOfflinePacks();
    if (this.manifest) return this.manifest;
    try {
      const resp = await fetch('./assets/hd-packs-manifest.json');
      if (!resp.ok) return null;
      this.manifest = (await resp.json()) as HDPacksManifest;
      return this.manifest;
    } catch {
      return null;
    }
  }

  public async checkStorage(): Promise<StorageCheckResult> {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const quota = est.quota ?? 0;
        const usage = est.usage ?? 0;
        return {
          supported: true,
          quotaMiB: Math.round(quota / (1024 * 1024)),
          usageMiB: Math.round(usage / (1024 * 1024)),
          availableMiB: Math.max(0, Math.round((quota - usage) / (1024 * 1024))),
        };
      } catch {
        // Fallback below
      }
    }
    return { supported: false, quotaMiB: 0, usageMiB: 0, availableMiB: 0 };
  }

  public getInstalledPackIds(): string[] {
    try {
      const raw = localStorage.getItem(INSTALLED_KEY);
      const stored = raw ? JSON.parse(raw) : [];
      const arr = Array.isArray(stored) ? stored : [];
      return Array.from(new Set([...arr, ...Array.from(this.bundledPackIds)]));
    } catch {
      return Array.from(this.bundledPackIds);
    }
  }

  private setInstalledPackIds(ids: string[]): void {
    try {
      localStorage.setItem(INSTALLED_KEY, JSON.stringify(Array.from(new Set(ids))));
    } catch {
      // Ignore quota errors
    }
  }

  public async verifyPackOffline(pack: HDPackDef): Promise<boolean> {
    await this.detectBundledOfflinePacks();
    if (this.bundledPackIds.has(pack.id)) return true;
    if (typeof caches === 'undefined') return false;
    try {
      const cache = await caches.open(CACHE_NAME);
      for (const f of pack.files) {
        const hit = await cache.match(f.localKey);
        if (!hit) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  public cancelDownload(packId: string): void {
    const ctrl = this.abortControllers.get(packId);
    if (ctrl) {
      ctrl.abort();
      this.abortControllers.delete(packId);
    }
  }

  public async downloadPack(
    pack: HDPackDef,
    onProgress: (p: PackDownloadProgress) => void
  ): Promise<{ ok: boolean; error?: string }> {
    if (typeof caches === 'undefined') {
      return { ok: false, error: 'Offline Cache Storage API is unavailable in this browser context.' };
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { ok: false, error: 'Device is offline. Connect to Wi-Fi to download 4K HD packs.' };
    }

    const storage = await this.checkStorage();
    if (storage.supported && storage.availableMiB > 0 && storage.availableMiB < pack.totalMiB + 32) {
      return {
        ok: false,
        error: `Insufficient free storage (${storage.availableMiB} MiB free, need ~${Math.ceil(pack.totalMiB + 32)} MiB).`,
      };
    }

    const ctrl = new AbortController();
    this.abortControllers.set(pack.id, ctrl);

    try {
      const cache = await caches.open(CACHE_NAME);
      let completedBytes = 0;

      for (let i = 0; i < pack.files.length; i++) {
        const file = pack.files[i];
        const existing = await cache.match(file.localKey);
        if (existing) {
          completedBytes += file.bytes;
          onProgress({
            packId: pack.id,
            loadedBytes: completedBytes,
            totalBytes: pack.totalBytes,
            percent: Math.min(100, Math.round((completedBytes / pack.totalBytes) * 100)),
            currentFileIndex: i + 1,
            totalFiles: pack.files.length,
            currentFileName: file.id,
          });
          continue;
        }

        const resp = await fetch(file.url, { mode: 'cors', signal: ctrl.signal });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status} while downloading ${file.id}`);
        }

        const reader = resp.body?.getReader();
        if (!reader) {
          const blob = await resp.blob();
          await cache.put(file.localKey, new Response(blob, { headers: { 'Content-Type': resp.headers.get('Content-Type') || 'application/octet-stream' } }));
          completedBytes += blob.size;
        } else {
          const chunks: Uint8Array[] = [];
          let fileBytes = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              fileBytes += value.byteLength;
              const liveTotal = completedBytes + fileBytes;
              onProgress({
                packId: pack.id,
                loadedBytes: liveTotal,
                totalBytes: pack.totalBytes,
                percent: Math.min(99, Math.round((liveTotal / pack.totalBytes) * 100)),
                currentFileIndex: i + 1,
                totalFiles: pack.files.length,
                currentFileName: file.id,
              });
            }
          }
          const blob = new Blob(chunks as BlobPart[]);
          await cache.put(
            file.localKey,
            new Response(blob, {
              headers: { 'Content-Type': resp.headers.get('Content-Type') || 'application/octet-stream' },
            })
          );
          completedBytes += fileBytes;
        }

        onProgress({
          packId: pack.id,
          loadedBytes: completedBytes,
          totalBytes: pack.totalBytes,
          percent: Math.min(100, Math.round((completedBytes / pack.totalBytes) * 100)),
          currentFileIndex: i + 1,
          totalFiles: pack.files.length,
          currentFileName: file.id,
        });
      }

      this.setInstalledPackIds([...this.getInstalledPackIds(), pack.id]);
      this.abortControllers.delete(pack.id);
      return { ok: true };
    } catch (err) {
      this.abortControllers.delete(pack.id);
      if ((err as Error).name === 'AbortError') {
        return { ok: false, error: 'Download cancelled by user.' };
      }
      return { ok: false, error: (err as Error).message || 'Download failed.' };
    }
  }

  public async removePack(pack: HDPackDef): Promise<void> {
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(CACHE_NAME);
        for (const f of pack.files) {
          await cache.delete(f.localKey);
        }
      } catch {
        // Ignore
      }
    }
    this.setInstalledPackIds(this.getInstalledPackIds().filter((id) => id !== pack.id));
  }
}

export const AssetPackManager = new AssetPackManagerService();
