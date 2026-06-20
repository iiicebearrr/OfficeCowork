import { beforeEach, describe, expect, it, vi } from "vitest";

const execFileMock = vi.hoisted(() => vi.fn());

vi.mock("node:child_process", () => ({
  default: { execFile: execFileMock },
  execFile: execFileMock,
}));

import { readDocxOutline, verifyOfficeCli } from "@/src/lib/import/officecli";

describe("readDocxOutline", () => {
  beforeEach(() => {
    execFileMock.mockReset();
  });

  it("includes officecli install guidance when the binary is missing", async () => {
    execFileMock.mockImplementation((_command, _args, callback) => {
      const error = Object.assign(new Error("spawn officecli ENOENT"), {
        code: "ENOENT",
        path: "officecli",
        syscall: "spawn officecli",
      });

      callback(error);
    });

    await expect(readDocxOutline("/tmp/source.docx")).rejects.toThrow(
      "curl -fsSL https://d.officecli.ai/install.sh | bash",
    );
  });
});

describe("verifyOfficeCli", () => {
  beforeEach(() => {
    execFileMock.mockReset();
  });

  it("preserves non-missing-binary failures", async () => {
    execFileMock.mockImplementation((_command, _args, callback) => {
      callback(Object.assign(new Error("officecli license expired"), {
        code: "EACCES",
      }));
    });

    await expect(verifyOfficeCli()).rejects.toThrow("officecli license expired");
  });
});
