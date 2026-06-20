import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import simpleGit, { type SimpleGit } from "simple-git";

export class DocumentRepo {
  private git?: SimpleGit;

  constructor(private readonly repoPath: string) {}

  async init() {
    await mkdir(this.repoPath, { recursive: true });
    this.git = simpleGit(this.repoPath);
    await this.git.init(["--initial-branch=main"]);
    await this.git.addConfig("user.email", "officecowork@example.local");
    await this.git.addConfig("user.name", "OfficeCowork Worker");
  }

  async writeFile(relativePath: string, content: string | Buffer) {
    const fullPath = this.resolveInsideRepo(relativePath);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content);
  }

  async commit(message: string) {
    const git = this.client();
    await git.add(".");
    const result = await git.commit(message);
    return result.commit;
  }

  async createBranch(branchName: string) {
    await this.client().checkoutLocalBranch(branchName);
    return branchName;
  }

  async checkout(branchName: string) {
    await this.client().checkout(branchName);
  }

  async currentBranch() {
    const status = await this.client().status();
    return status.current;
  }

  async merge(branchName: string) {
    return this.client().merge(["--no-ff", "--no-edit", branchName]);
  }

  async headCommit() {
    return (await this.client().revparse(["HEAD"])).trim();
  }

  async tag(tagName: string, message: string) {
    await this.client().addAnnotatedTag(tagName, message);
  }

  private client() {
    if (!this.git) {
      this.git = simpleGit(this.repoPath);
    }

    return this.git;
  }

  private resolveInsideRepo(relativePath: string) {
    const repoRoot = path.resolve(this.repoPath);
    const target = path.resolve(repoRoot, relativePath);
    const relativeToRepo = path.relative(repoRoot, target);

    if (
      relativeToRepo === "" ||
      relativeToRepo.startsWith("..") ||
      path.isAbsolute(relativeToRepo)
    ) {
      throw new Error("File path resolves outside repository");
    }

    return target;
  }
}
