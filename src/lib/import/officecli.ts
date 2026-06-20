import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { OfficeOutlineNode } from "@/src/lib/import/docx-importer";

const execFileAsync = promisify(execFile);
const installCommand = "curl -fsSL https://d.officecli.ai/install.sh | bash";

function isMissingOfficeCliError(error: unknown) {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

export async function verifyOfficeCli() {
  try {
    const result = await execFileAsync("officecli", ["--version"]);
    return String(result.stdout).trim();
  } catch (error) {
    if (isMissingOfficeCliError(error)) {
      throw new Error(`officecli is not installed. Install with ${installCommand}`);
    }

    throw error;
  }
}

export async function readDocxOutline(filePath: string): Promise<OfficeOutlineNode[]> {
  try {
    const result = await execFileAsync("officecli", ["view", filePath, "outline", "--json"]);
    return JSON.parse(String(result.stdout)) as OfficeOutlineNode[];
  } catch (error) {
    if (isMissingOfficeCliError(error)) {
      throw new Error(`officecli is not installed. Install with ${installCommand}`);
    }

    throw error;
  }
}
