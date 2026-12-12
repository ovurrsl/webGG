import {
  BYOS_SYNC_FILENAME,
  type ISyncProvider,
  parseAndVerifyWorkspaceSyncSnapshot,
  type WebGGWorkspaceSyncSnapshotV1,
} from "./byos-sync.js";

export const GOOGLE_DRIVE_APPDATA_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
export const GOOGLE_DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const GOOGLE_DRIVE_HYBRID_SCOPES =
  `${GOOGLE_DRIVE_APPDATA_SCOPE} ${GOOGLE_DRIVE_FILE_SCOPE}` as const;

export const GOOGLE_DRIVE_GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";
export const GOOGLE_DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
export const GOOGLE_DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";
export const GOOGLE_DRIVE_ROOT_FOLDER_NAME = "webGG";
export const GOOGLE_DRIVE_CLIENT_ID_STORAGE_KEY = "webgg.googleDriveClientId";

export type GoogleDriveMediaFolder = "Moments" | "Media";

export interface GoogleDriveMediaFileRecord {
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly modifiedTime: string;
  readonly webViewLink: string | null;
  readonly folder: GoogleDriveMediaFolder;
}

export interface GoogleDriveUploadMediaInput {
  readonly blob: Blob;
  readonly fileName: string;
  readonly folder: GoogleDriveMediaFolder;
  readonly mimeType?: string | undefined;
}

export interface GoogleDriveUploadResult {
  readonly fileId: string;
  readonly name: string;
  readonly folder: GoogleDriveMediaFolder;
  readonly webViewLink: string | null;
  readonly uploadedAtUtc: string;
}

export interface GoogleOAuthTokenResult {
  readonly accessToken: string;
  readonly expiresInSec: number;
}

export type GoogleOAuthTokenRequester = (
  clientId: string,
  scopes: string,
  prompt: "" | "consent",
) => Promise<GoogleOAuthTokenResult>;

export interface GoogleDriveSyncProviderOptions {
  readonly clientId?: string | undefined;
  readonly fetchFn?: typeof fetch | undefined;
  readonly tokenRequester?: GoogleOAuthTokenRequester | undefined;
  readonly nowMs?: (() => number) | undefined;
}

interface GisTokenResponse {
  readonly access_token?: string | undefined;
  readonly expires_in?: number | undefined;
  readonly error?: string | undefined;
  readonly error_description?: string | undefined;
}

interface GisTokenClient {
  requestAccessToken(config?: { prompt?: string }): void;
}

interface GoogleIdentityGlobal {
  readonly google?: {
    readonly accounts?: {
      readonly oauth2?: {
        initTokenClient(config: {
          readonly client_id: string;
          readonly scope: string;
          readonly callback: (resp: GisTokenResponse) => void;
          readonly error_callback?: (err: {
            readonly type?: string;
            readonly message?: string;
          }) => void;
        }): GisTokenClient;
        revoke?(accessToken: string, done?: () => void): void;
      };
    };
  };
}

let gisScriptPromise: Promise<void> | null = null;

export function isValidGoogleOAuthClientId(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed.length >= 16 && /\.apps\.googleusercontent\.com$/i.test(trimmed);
}

export function readStoredGoogleDriveClientId(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(GOOGLE_DRIVE_CLIENT_ID_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function saveStoredGoogleDriveClientId(clientId: string): void {
  if (typeof window === "undefined") return;
  const trimmed = clientId.trim();
  try {
    if (trimmed.length === 0) {
      window.localStorage.removeItem(GOOGLE_DRIVE_CLIENT_ID_STORAGE_KEY);
    } else {
      window.localStorage.setItem(GOOGLE_DRIVE_CLIENT_ID_STORAGE_KEY, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadGoogleIdentityServicesScript(): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Google Identity Services requires a browser environment."));
  }
  const g = window as unknown as GoogleIdentityGlobal;
  if (g.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisScriptPromise) {
    return gisScriptPromise;
  }

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GOOGLE_DRIVE_GIS_SCRIPT_URL}"]`,
    );
    if (existing) {
      const alreadyLoaded =
        existing.dataset.loaded === "true" ||
        Boolean((window as unknown as GoogleIdentityGlobal).google?.accounts?.oauth2);
      if (alreadyLoaded || existing.getAttribute("data-loaded") === "true") {
        resolve();
        return;
      }
      existing.addEventListener(
        "load",
        () => {
          existing.dataset.loaded = "true";
          resolve();
        },
        { once: true },
      );
      existing.addEventListener(
        "error",
        () => {
          gisScriptPromise = null;
          reject(new Error("Failed to load Google Identity Services script."));
        },
        { once: true },
      );
      queueMicrotask(() => {
        if ((window as unknown as GoogleIdentityGlobal).google?.accounts?.oauth2) {
          existing.dataset.loaded = "true";
          resolve();
        }
      });
      window.setTimeout(() => {
        if ((window as unknown as GoogleIdentityGlobal).google?.accounts?.oauth2) {
          existing.dataset.loaded = "true";
          resolve();
          return;
        }
        if (existing.dataset.loaded === "true") return;
        gisScriptPromise = null;
        reject(new Error("Google Identity Services script did not finish loading."));
      }, 8000);
      return;
    }

    const script = document.createElement("script");
    script.src = GOOGLE_DRIVE_GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error("Failed to load Google Identity Services script."));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

async function defaultBrowserTokenRequester(
  clientId: string,
  scopes: string,
  prompt: "" | "consent",
): Promise<GoogleOAuthTokenResult> {
  await loadGoogleIdentityServicesScript();
  const oauth2 = (window as unknown as GoogleIdentityGlobal).google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error("Google Identity Services OAuth2 client did not initialize.");
  }

  return new Promise<GoogleOAuthTokenResult>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: scopes,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description || resp.error || "Google OAuth authorization was cancelled.",
            ),
          );
          return;
        }
        resolve({
          accessToken: resp.access_token,
          expiresInSec:
            typeof resp.expires_in === "number" && resp.expires_in > 0 ? resp.expires_in : 3500,
        });
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || "Google OAuth popup failed or was blocked."));
      },
    });
    client.requestAccessToken({ prompt });
  });
}

function escapeDriveQueryValue(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("'", "\\'");
}

function sanitizeFileName(raw: string): string {
  const cleaned = raw.trim().replace(/[<>:"/\\|?*]/g, "-");
  return cleaned.length > 0 ? cleaned.slice(0, 128) : `webgg-clip-${Date.now()}.webm`;
}

/**
 * 100% pure-browser, zero-server hybrid Google Drive BYOS sync provider:
 * - Profiles, device shadows, QuickSet loadouts, battery history, and 12 KB
 *   hardware backups -> hidden `drive.appdata` (`appDataFolder`, tamper-proof).
 * - Moments `.webm` clips and user media/images -> visible `webGG/Moments` and
 *   `webGG/Media` folders (`drive.file`, resumable upload).
 * Both scopes are Non-Sensitive in Google OAuth (no annual CASA audit).
 */
export class GoogleDriveSyncProvider implements ISyncProvider {
  readonly kind = "google-drive" as const;
  readonly label = "Google Drive Hybrid BYOS (drive.appdata + drive.file)";

  private clientId: string;
  private readonly fetchFn: typeof fetch;
  private readonly tokenRequester: GoogleOAuthTokenRequester;
  private readonly nowMs: () => number;

  private accessToken: string | null = null;
  private expiresAtMs = 0;
  private lastSyncedAt: string | null = null;
  private cachedAppDataFileId: string | null = null;
  private cachedRootFolderId: string | null = null;
  private readonly cachedSubFolderIds = new Map<GoogleDriveMediaFolder, string>();

  constructor(options: GoogleDriveSyncProviderOptions = {}) {
    this.clientId = options.clientId?.trim() ?? "";
    this.fetchFn = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));
    this.tokenRequester = options.tokenRequester ?? defaultBrowserTokenRequester;
    this.nowMs = options.nowMs ?? (() => Date.now());
  }

  setClientId(clientId: string): void {
    const trimmed = clientId.trim();
    if (trimmed !== this.clientId) {
      this.clientId = trimmed;
      this.disconnect();
    }
  }

  getClientId(): string {
    return this.clientId;
  }

  isSupported(): boolean {
    if (this.tokenRequester !== defaultBrowserTokenRequester) {
      return true;
    }
    return typeof window !== "undefined" && typeof fetch === "function";
  }

  isConnected(): boolean {
    return this.accessToken !== null && this.nowMs() < this.expiresAtMs - 15_000;
  }

  getDirectoryName(): string | null {
    return this.isConnected() ? "Google Drive (appDataFolder + webGG/)" : null;
  }

  getLastSyncedAt(): string | null {
    return this.lastSyncedAt;
  }

  async connect(prompt: "" | "consent" = "consent"): Promise<string> {
    if (!isValidGoogleOAuthClientId(this.clientId)) {
      throw new Error(
        "Valid Google OAuth Web Client ID (*.apps.googleusercontent.com) is required before connecting.",
      );
    }
    const tokenRes = await this.tokenRequester(this.clientId, GOOGLE_DRIVE_HYBRID_SCOPES, prompt);
    this.accessToken = tokenRes.accessToken;
    this.expiresAtMs = this.nowMs() + tokenRes.expiresInSec * 1000;
    return "Google Drive (appDataFolder + webGG/)";
  }

  disconnect(): void {
    const prevToken = this.accessToken;
    this.accessToken = null;
    this.expiresAtMs = 0;
    this.cachedAppDataFileId = null;
    this.cachedRootFolderId = null;
    this.cachedSubFolderIds.clear();
    if (prevToken && typeof window !== "undefined") {
      try {
        (window as unknown as GoogleIdentityGlobal).google?.accounts?.oauth2?.revoke?.(prevToken);
      } catch {
        // ignore revoke failures
      }
    }
  }

  private async ensureAccessToken(): Promise<string> {
    if (this.accessToken && this.nowMs() < this.expiresAtMs - 15_000) {
      return this.accessToken;
    }
    if (!this.accessToken) {
      throw new Error("Google Drive is not connected.");
    }
    await this.connect("");
    if (!this.accessToken) {
      throw new Error("Failed to refresh Google Drive access token.");
    }
    return this.accessToken;
  }

  private async authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.ensureAccessToken();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    const response = await this.fetchFn(url, { ...init, headers });
    if (response.status === 401) {
      this.accessToken = null;
      this.expiresAtMs = 0;
      throw new Error("Google Drive session expired (HTTP 401). Reconnect to continue.");
    }
    return response;
  }

  private async findAppDataSyncFileId(): Promise<string | null> {
    if (this.cachedAppDataFileId) {
      return this.cachedAppDataFileId;
    }
    const q = `name='${escapeDriveQueryValue(BYOS_SYNC_FILENAME)}' and trashed=false`;
    const params = new URLSearchParams({
      spaces: "appDataFolder",
      fields: "files(id,name,modifiedTime)",
      pageSize: "20",
      orderBy: "modifiedTime desc",
      q,
    });
    const res = await this.authedFetch(`${GOOGLE_DRIVE_API_BASE}/files?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`Google Drive appDataFolder lookup failed (HTTP ${res.status}).`);
    }
    const body = (await res.json()) as {
      readonly files?: readonly { readonly id?: string; readonly modifiedTime?: string }[];
    };
    const files = [...(body.files ?? [])].sort((a, b) =>
      (b.modifiedTime ?? "").localeCompare(a.modifiedTime ?? ""),
    );
    const foundId = files[0]?.id ?? null;
    this.cachedAppDataFileId = foundId;
    return foundId;
  }

  async pushSnapshot(snapshot: WebGGWorkspaceSyncSnapshotV1): Promise<string> {
    const jsonPayload = `${JSON.stringify(snapshot, null, 2)}\n`;
    const existingId = await this.findAppDataSyncFileId();

    if (existingId) {
      const patchRes = await this.authedFetch(
        `${GOOGLE_DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingId)}?uploadType=media`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json; charset=UTF-8" },
          body: jsonPayload,
        },
      );
      if (!patchRes.ok) {
        this.cachedAppDataFileId = null;
        throw new Error(`Google Drive profile update failed (HTTP ${patchRes.status}).`);
      }
    } else {
      const boundary = `webgg_byos_${Date.now().toString(36)}`;
      const metadata = JSON.stringify({
        name: BYOS_SYNC_FILENAME,
        parents: ["appDataFolder"],
        mimeType: "application/json",
      });
      const multipartBody = [
        `--${boundary}`,
        "Content-Type: application/json; charset=UTF-8",
        "",
        metadata,
        `--${boundary}`,
        "Content-Type: application/json; charset=UTF-8",
        "",
        jsonPayload,
        `--${boundary}--`,
      ].join("\r\n");

      const createRes = await this.authedFetch(
        `${GOOGLE_DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id`,
        {
          method: "POST",
          headers: {
            "Content-Type": `multipart/related; boundary=${boundary}`,
          },
          body: multipartBody,
        },
      );
      if (!createRes.ok) {
        throw new Error(`Google Drive appDataFolder create failed (HTTP ${createRes.status}).`);
      }
      const created = (await createRes.json()) as { readonly id?: string };
      if (!created.id) {
        throw new Error("Google Drive did not return an appDataFolder file id.");
      }
      this.cachedAppDataFileId = created.id;
    }

    this.lastSyncedAt = snapshot.exportedAtUtc;
    return this.lastSyncedAt;
  }

  async pullSnapshot(): Promise<WebGGWorkspaceSyncSnapshotV1 | null> {
    const fileId = await this.findAppDataSyncFileId();
    if (!fileId) {
      return null;
    }
    const res = await this.authedFetch(
      `${GOOGLE_DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    );
    if (res.status === 404) {
      this.cachedAppDataFileId = null;
      return null;
    }
    if (!res.ok) {
      throw new Error(`Google Drive profile download failed (HTTP ${res.status}).`);
    }
    const raw = await res.text();
    if (raw.trim().length === 0) {
      return null;
    }
    // Verify SHA-256 checksum & schema integrity before returning
    const verified = await parseAndVerifyWorkspaceSyncSnapshot(raw);
    const parsed = JSON.parse(raw) as WebGGWorkspaceSyncSnapshotV1;
    this.lastSyncedAt = verified.exportedAtUtc;
    return parsed;
  }

  private async findOrCreateFolder(name: string, parentId?: string): Promise<string> {
    const parentClause = parentId ? ` and '${escapeDriveQueryValue(parentId)}' in parents` : "";
    const q = `mimeType='application/vnd.google-apps.folder' and name='${escapeDriveQueryValue(name)}' and trashed=false${parentClause}`;
    const params = new URLSearchParams({
      spaces: "drive",
      fields: "files(id,name)",
      pageSize: "5",
      q,
    });
    const listRes = await this.authedFetch(`${GOOGLE_DRIVE_API_BASE}/files?${params.toString()}`);
    if (!listRes.ok) {
      throw new Error(`Google Drive folder lookup failed for "${name}" (HTTP ${listRes.status}).`);
    }
    const listBody = (await listRes.json()) as {
      readonly files?: readonly { readonly id?: string }[];
    };
    const existingId = listBody.files?.[0]?.id;
    if (existingId) {
      return existingId;
    }

    const createRes = await this.authedFetch(`${GOOGLE_DRIVE_API_BASE}/files?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({
        name,
        mimeType: "application/vnd.google-apps.folder",
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    });
    if (!createRes.ok) {
      throw new Error(
        `Google Drive folder creation failed for "${name}" (HTTP ${createRes.status}).`,
      );
    }
    const created = (await createRes.json()) as { readonly id?: string };
    if (!created.id) {
      throw new Error(`Google Drive did not return a folder id for "${name}".`);
    }
    return created.id;
  }

  async ensureMediaFolder(folder: GoogleDriveMediaFolder): Promise<string> {
    const cached = this.cachedSubFolderIds.get(folder);
    if (cached) {
      return cached;
    }
    if (!this.cachedRootFolderId) {
      this.cachedRootFolderId = await this.findOrCreateFolder(GOOGLE_DRIVE_ROOT_FOLDER_NAME);
    }
    const subId = await this.findOrCreateFolder(folder, this.cachedRootFolderId);
    this.cachedSubFolderIds.set(folder, subId);
    return subId;
  }

  /**
   * Uploads a Moments `.webm` clip or image into visible `webGG/Moments` or
   * `webGG/Media` using Drive REST API v3 Resumable Upload (`drive.file` scope).
   */
  async uploadMediaBlob(input: GoogleDriveUploadMediaInput): Promise<GoogleDriveUploadResult> {
    const folderId = await this.ensureMediaFolder(input.folder);
    const safeName = sanitizeFileName(input.fileName);
    const mimeType = input.mimeType || input.blob.type || "application/octet-stream";

    // Step 1: Initiate resumable upload session
    const initRes = await this.authedFetch(
      `${GOOGLE_DRIVE_UPLOAD_BASE}/files?uploadType=resumable&fields=id,name,webViewLink`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": mimeType,
          "X-Upload-Content-Length": String(input.blob.size),
        },
        body: JSON.stringify({
          name: safeName,
          parents: [folderId],
          mimeType,
        }),
      },
    );
    if (!initRes.ok) {
      throw new Error(`Google Drive resumable upload init failed (HTTP ${initRes.status}).`);
    }
    const uploadUrl = initRes.headers.get("Location");
    if (!uploadUrl) {
      throw new Error("Google Drive did not return a resumable upload Location header.");
    }

    // Step 2: Upload binary payload
    const putRes = await this.fetchFn(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": mimeType,
      },
      body: input.blob,
    });
    if (!putRes.ok) {
      throw new Error(`Google Drive media upload failed (HTTP ${putRes.status}).`);
    }
    const created = (await putRes.json()) as {
      readonly id?: string;
      readonly name?: string;
      readonly webViewLink?: string;
    };
    if (!created.id) {
      throw new Error("Google Drive media upload finished without a file id.");
    }
    const uploadedAtUtc = new Date(this.nowMs()).toISOString();
    this.lastSyncedAt = uploadedAtUtc;
    return {
      fileId: created.id,
      name: created.name ?? safeName,
      folder: input.folder,
      webViewLink: created.webViewLink ?? null,
      uploadedAtUtc,
    };
  }

  async listMediaFiles(
    folder: GoogleDriveMediaFolder,
  ): Promise<readonly GoogleDriveMediaFileRecord[]> {
    const folderId = await this.ensureMediaFolder(folder);
    const q = `'${escapeDriveQueryValue(folderId)}' in parents and trashed=false`;
    const collected: GoogleDriveMediaFileRecord[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 40; page++) {
      const params = new URLSearchParams({
        spaces: "drive",
        orderBy: "modifiedTime desc",
        pageSize: "100",
        fields: "nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink)",
        q,
      });
      if (pageToken) params.set("pageToken", pageToken);
      const res = await this.authedFetch(`${GOOGLE_DRIVE_API_BASE}/files?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Google Drive media listing failed (HTTP ${res.status}).`);
      }
      const body = (await res.json()) as {
        readonly nextPageToken?: string;
        readonly files?: readonly {
          readonly id?: string;
          readonly name?: string;
          readonly mimeType?: string;
          readonly size?: string;
          readonly modifiedTime?: string;
          readonly webViewLink?: string;
        }[];
      };
      for (const f of body.files ?? []) {
        collected.push({
          id: f.id ?? "",
          name: f.name ?? "unnamed",
          mimeType: f.mimeType ?? "application/octet-stream",
          sizeBytes: Number.parseInt(f.size ?? "0", 10) || 0,
          modifiedTime: f.modifiedTime ?? "",
          webViewLink: f.webViewLink ?? null,
          folder,
        });
      }
      if (!body.nextPageToken) break;
      pageToken = body.nextPageToken;
    }
    return collected;
  }
}
