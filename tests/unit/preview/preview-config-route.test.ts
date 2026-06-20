import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/documents/[documentId]/preview-config/route";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/documents/[documentId]/preview-config", () => {
  it("encodes snapshot URL path segments", async () => {
    vi.stubEnv("APP_PUBLIC_URL", "https://office.example");

    const response = await GET(new Request(
      "https://office.example/api/documents/doc%201/preview-config?branchId=feature/import%20%26%20revise&revision=rev/one",
    ), {
      params: Promise.resolve({ documentId: "doc 1" }),
    });

    expect(response.status).toBe(200);
    const config = await response.json();
    expect(config.document.url).toBe(
      "https://office.example/api/snapshots/doc%201/feature%2Fimport%20%26%20revise/rev%2Fone/preview.docx",
    );
    expect(config.snapshotDownloadUrl).toBe(
      "https://office.example/api/snapshots/doc%201/feature%2Fimport%20%26%20revise/rev%2Fone/preview.docx",
    );
  });

  it("uses a container-reachable document URL for OnlyOffice while keeping the browser download URL public", async () => {
    vi.stubEnv("APP_PUBLIC_URL", "http://localhost:3100");
    vi.stubEnv("ONLYOFFICE_PUBLIC_URL", "http://localhost:8080");

    const response = await GET(new Request(
      "http://localhost:3100/api/documents/doc_1/preview-config?branchId=draft&revision=latest",
    ), {
      params: Promise.resolve({ documentId: "doc_1" }),
    });

    expect(response.status).toBe(200);
    const config = await response.json();
    expect(config.document.url).toBe(
      "http://host.docker.internal:3100/api/snapshots/doc_1/draft/latest/preview.docx",
    );
    expect(config.snapshotDownloadUrl).toBe(
      "http://localhost:3100/api/snapshots/doc_1/draft/latest/preview.docx",
    );
    expect(config.documentServerUrl).toBe("http://localhost:8080");
  });

  it.each([
    [{ documentId: "" }, "https://office.example/api/documents/%20/preview-config", "documentId is required"],
    [{ documentId: "doc_1" }, "https://office.example/api/documents/doc_1/preview-config?branchId=", "branchId is required"],
    [{ documentId: "doc_1" }, "https://office.example/api/documents/doc_1/preview-config?revision=%20%20%20", "revision is required"],
  ])("returns 400 for empty path or query values %#", async (params, url, error) => {
    const response = await GET(new Request(url), {
      params: Promise.resolve(params),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error });
  });
});
