import { describe, expect, it, vi } from "vitest";
import { createWorkspaceSyncSnapshot } from "../storage/byos-sync.js";
import {
  GOOGLE_DRIVE_APPDATA_SCOPE,
  GOOGLE_DRIVE_FILE_SCOPE,
  GOOGLE_DRIVE_HYBRID_SCOPES,
  GoogleDriveSyncProvider,
  isValidGoogleOAuthClientId,
} from "../storage/google-drive-sync.js";

const VALID_CLIENT_ID = "1234567890-webggclientid.apps.googleusercontent.com";

describe("GoogleDriveSyncProvider (hybrid drive.appdata + drive.file)", () => {
  it("validates Google OAuth Web Client ID format and requests both Non-Sensitive scopes", async () => {
    expect(isValidGoogleOAuthClientId(VALID_CLIENT_ID)).toBe(true);
    expect(isValidGoogleOAuthClientId("not-a-valid-id")).toBe(false);
    expect(GOOGLE_DRIVE_HYBRID_SCOPES).toContain(GOOGLE_DRIVE_APPDATA_SCOPE);
    expect(GOOGLE_DRIVE_HYBRID_SCOPES).toContain(GOOGLE_DRIVE_FILE_SCOPE);

    const tokenRequester = vi.fn(async () => ({
      accessToken: "mock-access-token",
      expiresInSec: 3600,
    }));
    const provider = new GoogleDriveSyncProvider({
      clientId: VALID_CLIENT_ID,
      tokenRequester,
    });

    await provider.connect();
    expect(provider.isConnected()).toBe(true);
    expect(tokenRequester).toHaveBeenCalledWith(
      VALID_CLIENT_ID,
      GOOGLE_DRIVE_HYBRID_SCOPES,
      "consent",
    );
    provider.disconnect();
    expect(provider.isConnected()).toBe(false);
  });

  it("creates and updates webgg-workspace-sync.json inside hidden appDataFolder and verifies SHA-256 on pull", async () => {
    let storedJson = "";
    const calls: string[] = [];

    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      calls.push(`${method} ${url}`);

      if (method === "GET" && url.includes("spaces=appDataFolder")) {
        return new Response(
          JSON.stringify({
            files: storedJson ? [{ id: "appdata-file-1", name: "webgg-workspace-sync.json" }] : [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (method === "POST" && url.includes("uploadType=multipart")) {
        const body = String(init?.body ?? "");
        expect(body).toContain('"parents":["appDataFolder"]');
        const parts = body.split("\r\n\r\n");
        const jsonPart = parts[2]?.split("\r\n--")[0] ?? "";
        storedJson = jsonPart.trim();
        return new Response(JSON.stringify({ id: "appdata-file-1" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (method === "PATCH" && url.includes("/files/appdata-file-1?uploadType=media")) {
        storedJson = String(init?.body ?? "");
        return new Response(JSON.stringify({ id: "appdata-file-1" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (method === "GET" && url.includes("/files/appdata-file-1?alt=media")) {
        return new Response(storedJson, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const provider = new GoogleDriveSyncProvider({
      clientId: VALID_CLIENT_ID,
      fetchFn: mockFetch,
      tokenRequester: async () => ({ accessToken: "tok-1", expiresInSec: 3600 }),
    });
    await provider.connect();

    const snapshot = await createWorkspaceSyncSnapshot({
      deviceShadows: [],
      quicksetLoadouts: [],
      batteryHistory: [
        {
          logicalId: "mouse-aerox3-gen2",
          displayName: "Aerox 3 Wireless Gen 2",
          timestampUtc: "2026-12-12T20:00:00.000Z",
          batteryPercent: 88,
          isCharging: false,
          dockBatteryPercent: null,
          mode: "wireless",
        },
      ],
      profileBackups: [],
    });

    await provider.pushSnapshot(snapshot);
    expect(calls.some((c) => c.includes("POST") && c.includes("uploadType=multipart"))).toBe(true);

    // Second push updates the cached file via PATCH uploadType=media
    await provider.pushSnapshot(snapshot);
    expect(calls.some((c) => c.includes("PATCH") && c.includes("appdata-file-1"))).toBe(true);

    const pulled = await provider.pullSnapshot();
    expect(pulled?.sha256Hex).toBe(snapshot.sha256Hex);
    expect(pulled?.payload.batteryHistory).toHaveLength(1);

    // Tampering with remote payload must fail SHA-256 verification
    storedJson = storedJson.replace('"batteryPercent": 88', '"batteryPercent": 12');
    await expect(provider.pullSnapshot()).rejects.toThrow(/SHA-256/i);
  });

  it("uploads Moments .webm clips and Media images into visible webGG/Moments & webGG/Media via resumable upload (drive.file)", async () => {
    const foldersCreated: string[] = [];
    let uploadedBytes = 0;

    const mockFetch: typeof fetch = vi.fn(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (method === "GET" && url.includes("mimeType%3D%27application%2Fvnd.google-apps.folder")) {
        return new Response(JSON.stringify({ files: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (method === "POST" && url.endsWith("/files?fields=id")) {
        const meta = JSON.parse(String(init?.body ?? "{}")) as { name: string };
        foldersCreated.push(meta.name);
        return new Response(JSON.stringify({ id: `folder-${meta.name}` }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (method === "POST" && url.includes("uploadType=resumable")) {
        const meta = JSON.parse(String(init?.body ?? "{}")) as {
          parents?: string[];
          name?: string;
        };
        expect(meta.parents).toEqual(["folder-Moments"]);
        return new Response(null, {
          status: 200,
          headers: { Location: "https://www.googleapis.com/upload/session/clip-1" },
        });
      }
      if (method === "PUT" && url === "https://www.googleapis.com/upload/session/clip-1") {
        const blob = init?.body as Blob;
        uploadedBytes = blob.size;
        return new Response(
          JSON.stringify({
            id: "clip-file-1",
            name: "cs2-clutch.webm",
            webViewLink: "https://drive.google.com/file/d/clip-file-1/view",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (method === "GET" && url.includes("folder-Moments")) {
        return new Response(
          JSON.stringify({
            files: [
              {
                id: "clip-file-1",
                name: "cs2-clutch.webm",
                mimeType: "video/webm",
                size: "1024",
                modifiedTime: "2026-12-12T20:10:00.000Z",
                webViewLink: "https://drive.google.com/file/d/clip-file-1/view",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const provider = new GoogleDriveSyncProvider({
      clientId: VALID_CLIENT_ID,
      fetchFn: mockFetch,
      tokenRequester: async () => ({ accessToken: "tok-media", expiresInSec: 3600 }),
    });
    await provider.connect();

    const clipBlob = new Blob([new Uint8Array(1024).fill(0x55)], { type: "video/webm" });
    const uploaded = await provider.uploadMediaBlob({
      blob: clipBlob,
      fileName: "cs2-clutch.webm",
      folder: "Moments",
    });

    expect(foldersCreated).toEqual(["webGG", "Moments"]);
    expect(uploadedBytes).toBe(1024);
    expect(uploaded.fileId).toBe("clip-file-1");
    expect(uploaded.webViewLink).toContain("drive.google.com");

    const listed = await provider.listMediaFiles("Moments");
    expect(listed).toHaveLength(1);
    expect(listed[0]?.name).toBe("cs2-clutch.webm");
    expect(listed[0]?.sizeBytes).toBe(1024);
  });
});
