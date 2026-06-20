import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfficePreview } from "@/components/workbench/office-preview";
import { getUiCopy } from "@/src/lib/ui/i18n";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("OfficePreview", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("loads the OnlyOffice preview config for the current branch revision", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({
      documentServerUrl: "http://onlyoffice.local",
      snapshotDownloadUrl: "http://app.local/api/snapshots/doc_1/branch_1/abc123/preview.docx?download=1",
      documentType: "word",
      document: {
        fileType: "docx",
        key: "doc_1-branch_1-abc123",
        title: "Contract.docx",
        url: "http://app.local/api/snapshots/doc_1/branch_1/abc123/preview.docx",
        permissions: {
          edit: false,
          download: true,
          print: true,
        },
      },
      editorConfig: {
        mode: "view",
      },
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <OfficePreview
        branchId="branch_1"
        copy={getUiCopy("en").workbench}
        documentId="doc_1"
        revision="abc123"
        title="Contract"
      />,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/documents/doc_1/preview-config?branchId=branch_1&revision=abc123",
    ));
    expect(await screen.findByText("OnlyOffice config loaded")).toBeInTheDocument();
    expect(screen.getByText("http://app.local/api/snapshots/doc_1/branch_1/abc123/preview.docx")).toBeInTheDocument();
    const downloadLink = screen.getByRole("link", { name: "Download preview document" });
    expect(downloadLink).toHaveAttribute("href", "http://app.local/api/snapshots/doc_1/branch_1/abc123/preview.docx?download=1");
    expect(downloadLink).toHaveAttribute("download", "Contract.docx");
  });
});
