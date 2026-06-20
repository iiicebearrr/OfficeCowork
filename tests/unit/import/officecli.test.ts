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

  it("maps officecli outline and text JSON to importer nodes", async () => {
    execFileMock
      .mockImplementationOnce((_command, _args, callback) => {
      callback(null, {
        stdout: JSON.stringify({
          success: true,
          data: {
            headings: [
              {
                line: 1,
                text: "Intro",
                level: 1,
                style: "Heading1",
              },
              {
                line: 3,
                text: "Scope",
                level: 2,
                style: "Heading2",
              },
            ],
          },
        }),
      });
      })
      .mockImplementationOnce((_command, _args, callback) => {
        callback(null, {
          stdout: JSON.stringify({
            success: true,
            data: {
              elements: [
                {
                  type: "paragraph",
                  text: "Intro",
                },
                {
                  type: "paragraph",
                  text: "Imported intro.",
                },
                {
                  type: "paragraph",
                  text: "Scope",
                },
              ],
            },
          }),
        });
      });

    await expect(readDocxOutline("/tmp/source.docx")).resolves.toEqual([
      {
        type: "heading",
        text: "Intro",
        level: 1,
        sourceStyle: "Heading1",
      },
      {
        type: "paragraph",
        text: "Imported intro.",
      },
      {
        type: "heading",
        text: "Scope",
        level: 2,
        sourceStyle: "Heading2",
      },
    ]);
    expect(execFileMock).toHaveBeenCalledWith(
      "officecli",
      ["view", "/tmp/source.docx", "outline", "--json"],
      expect.any(Function),
    );
    expect(execFileMock).toHaveBeenCalledWith(
      "officecli",
      ["view", "/tmp/source.docx", "text", "--json"],
      expect.any(Function),
    );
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
