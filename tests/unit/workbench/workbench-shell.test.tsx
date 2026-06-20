import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { WorkbenchShell } from "@/components/workbench/workbench-shell";

describe("WorkbenchShell", () => {
  it("renders the primary workbench regions and status", () => {
    render(<WorkbenchShell documentId="demo" />);

    expect(screen.getByText("Document Outline")).toBeInTheDocument();
    expect(screen.getByLabelText("Markdown section editor")).toBeInTheDocument();
    expect(screen.getByText("OnlyOffice Preview")).toBeInTheDocument();
    expect(screen.getByText("Agent")).toBeInTheDocument();
    expect(screen.getByText("Review")).toBeInTheDocument();
    expect(screen.getByText("Import Compare")).toBeInTheDocument();
    expect(screen.getAllByText("Branch: draft").length).toBeGreaterThan(0);
    expect(screen.getByText("Save: current")).toBeInTheDocument();
    expect(screen.getByText("Lock: active")).toBeInTheDocument();
  });
});
