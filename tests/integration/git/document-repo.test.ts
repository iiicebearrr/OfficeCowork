import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import simpleGit from "simple-git";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DocumentRepo } from "@/src/lib/git/document-repo";

let tempRoot: string;

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(os.tmpdir(), "officecowork-git-"));
});

afterEach(async () => {
  await rm(tempRoot, { recursive: true, force: true });
});

describe("DocumentRepo", () => {
  it("initializes main and creates a work branch", async () => {
    const repo = new DocumentRepo(path.join(tempRoot, "doc_1"));
    await repo.init();
    await repo.writeFile("document.json", JSON.stringify({ schemaVersion: 1 }, null, 2));
    await repo.commit("Initial import");

    const branch = await repo.createBranch("user/u1/doc_1/001");

    expect(branch).toBe("user/u1/doc_1/001");
    expect(await repo.currentBranch()).toBe(branch);
  });

  it("writes nested files and checks out existing branches", async () => {
    const repoPath = path.join(tempRoot, "doc_1");
    const repo = new DocumentRepo(repoPath);
    await repo.init();
    await repo.writeFile("sections/0001-intro.md", "# Intro\n");
    await repo.commit("Initial import");
    await repo.createBranch("user/u1/doc_1/001");
    await repo.checkout("main");

    expect(await repo.currentBranch()).toBe("main");
    expect(await readFile(path.join(repoPath, "sections", "0001-intro.md"), "utf8")).toBe(
      "# Intro\n",
    );
  });

  it("rejects file writes outside the document repository", async () => {
    const repoPath = path.join(tempRoot, "doc_1");
    const repo = new DocumentRepo(repoPath);
    await repo.init();

    await expect(repo.writeFile("../outside.md", "# Outside\n")).rejects.toThrow(
      /outside repository/i,
    );
    await expect(
      repo.writeFile(path.join(tempRoot, "outside-absolute.md"), "# Outside\n"),
    ).rejects.toThrow(/outside repository/i);
    await expect(readFile(path.join(tempRoot, "outside.md"), "utf8")).rejects.toThrow();
    await expect(readFile(path.join(tempRoot, "outside-absolute.md"), "utf8")).rejects.toThrow();
  });

  it("merges a branch and creates an annotated tag", async () => {
    const repoPath = path.join(tempRoot, "doc_1");
    const repo = new DocumentRepo(repoPath);
    await repo.init();
    await repo.writeFile("document.json", JSON.stringify({ schemaVersion: 1 }, null, 2));
    await repo.commit("Initial import");
    await repo.createBranch("user/u1/doc_1/001");
    await repo.writeFile("sections/0001-intro.md", "# Intro\n");
    await repo.commit("Add intro");
    await repo.checkout("main");

    await repo.merge("user/u1/doc_1/001");
    await repo.tag("doc_1-v1", "Version 1");

    const git = simpleGit(repoPath);
    const tags = await git.tags();

    expect(await repo.currentBranch()).toBe("main");
    expect(await readFile(path.join(repoPath, "sections", "0001-intro.md"), "utf8")).toBe(
      "# Intro\n",
    );
    expect(tags.all).toContain("doc_1-v1");
    await expect(git.raw(["cat-file", "-t", "doc_1-v1"])).resolves.toBe("tag\n");
  });
});
