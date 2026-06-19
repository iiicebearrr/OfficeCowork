import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createInitialManifest,
  findSection,
  renameSectionTitle,
} from "@/src/lib/content/manifest";
import {
  contentRoot,
  documentRepoPath,
  manifestPath,
  sectionPath,
} from "@/src/lib/content/paths";

describe("content manifest", () => {
  it("creates stable section filenames from ordered sections", () => {
    const manifest = createInitialManifest({
      documentId: "doc_1",
      title: "Policy",
      sections: [
        { id: "sec_a", title: "Intro", level: 1, markdown: "# Intro\n" },
        { id: "sec_b", title: "Scope", level: 1, markdown: "# Scope\n" },
      ],
    });

    expect(manifest.sections.map((s) => s.filename)).toEqual([
      "0001-intro.md",
      "0002-scope.md",
    ]);
  });

  it("tracks nested title paths in section order", () => {
    const manifest = createInitialManifest({
      documentId: "doc_1",
      title: "Policy",
      sections: [
        { id: "sec_a", title: "Intro", level: 1, markdown: "# Intro\n" },
        { id: "sec_b", title: "Details", level: 2, markdown: "## Details\n" },
        { id: "sec_c", title: "Scope", level: 1, markdown: "# Scope\n" },
      ],
    });

    expect(manifest.sections.map((s) => s.titlePath)).toEqual([
      ["Intro"],
      ["Intro", "Details"],
      ["Scope"],
    ]);
  });

  it("rejects skipped heading levels", () => {
    expect(() =>
      createInitialManifest({
        documentId: "doc_1",
        title: "Policy",
        sections: [
          { id: "sec_a", title: "Intro", level: 1, markdown: "# Intro\n" },
          { id: "sec_b", title: "Details", level: 3, markdown: "### Details\n" },
        ],
      }),
    ).toThrow(/skips heading level/i);
  });

  it("validates generated manifests with the domain schema", () => {
    expect(() =>
      createInitialManifest({
        documentId: "doc_1",
        title: "Policy",
        sections: [
          { id: "sec_a", title: "Intro", level: 7, markdown: "# Intro\n" },
        ],
      }),
    ).toThrow();
  });

  it("keeps section id and filename stable when title changes", () => {
    const manifest = createInitialManifest({
      documentId: "doc_1",
      title: "Policy",
      sections: [{ id: "sec_a", title: "Intro", level: 1, markdown: "# Intro\n" }],
    });

    const renamed = renameSectionTitle(manifest, "sec_a", "Overview");

    expect(renamed.sections[0].id).toBe("sec_a");
    expect(renamed.sections[0].title).toBe("Overview");
    expect(renamed.sections[0].filename).toBe("0001-intro.md");
  });

  it("updates title paths when a section title changes", () => {
    const manifest = createInitialManifest({
      documentId: "doc_1",
      title: "Policy",
      sections: [
        { id: "sec_a", title: "Intro", level: 1, markdown: "# Intro\n" },
        { id: "sec_b", title: "Details", level: 2, markdown: "## Details\n" },
      ],
    });

    const renamed = renameSectionTitle(manifest, "sec_a", "Overview");

    expect(renamed.sections.map((section) => section.titlePath)).toEqual([
      ["Overview"],
      ["Overview", "Details"],
    ]);
    expect(renamed.sections.map((section) => section.filename)).toEqual([
      "0001-intro.md",
      "0002-details.md",
    ]);
  });

  it("finds a section by id", () => {
    const manifest = createInitialManifest({
      documentId: "doc_1",
      title: "Policy",
      sections: [{ id: "sec_a", title: "Intro", level: 1, markdown: "# Intro\n" }],
    });

    expect(findSection(manifest, "sec_a")?.title).toBe("Intro");
    expect(findSection(manifest, "missing")).toBeNull();
  });
});

describe("content paths", () => {
  it("resolves document, manifest, and section paths from the content root", () => {
    const originalContentRoot = process.env.CONTENT_ROOT;
    process.env.CONTENT_ROOT = path.join("tmp", "content");

    try {
      const rootPath = path.resolve("tmp", "content");
      const repoPath = documentRepoPath("doc_1");

      expect(contentRoot()).toBe(rootPath);
      expect(repoPath).toBe(path.join(rootPath, "doc_1"));
      expect(manifestPath(repoPath)).toBe(path.join(repoPath, "document.json"));
      expect(sectionPath(repoPath, "0001-intro.md")).toBe(
        path.join(repoPath, "sections", "0001-intro.md"),
      );
    } finally {
      if (originalContentRoot === undefined) {
        delete process.env.CONTENT_ROOT;
      } else {
        process.env.CONTENT_ROOT = originalContentRoot;
      }
    }
  });

  it("rejects document ids that escape the content root", async () => {
    const originalContentRoot = process.env.CONTENT_ROOT;
    const tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-content-"));
    process.env.CONTENT_ROOT = tempRoot;

    try {
      expect(() => documentRepoPath("../outside")).toThrow(/outside content root/i);
      expect(() => documentRepoPath("../../outside")).toThrow(/outside content root/i);
      expect(() => documentRepoPath(path.join(path.dirname(tempRoot), "outside"))).toThrow(
        /outside content root/i,
      );
    } finally {
      if (originalContentRoot === undefined) {
        delete process.env.CONTENT_ROOT;
      } else {
        process.env.CONTENT_ROOT = originalContentRoot;
      }
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it("rejects section filenames that escape the sections directory", async () => {
    const tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-content-"));
    const repoPath = path.join(tempRoot, "doc_1");

    try {
      expect(() => sectionPath(repoPath, "../outside.md")).toThrow(/outside sections directory/i);
      expect(() => sectionPath(repoPath, "../../outside.md")).toThrow(
        /outside sections directory/i,
      );
      expect(() => sectionPath(repoPath, path.join(tempRoot, "outside.md"))).toThrow(
        /outside sections directory/i,
      );
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });
});
