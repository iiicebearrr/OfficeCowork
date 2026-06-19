import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { OfficeOutlineNode } from "@/src/lib/import/docx-importer";

const execFileAsync = promisify(execFile);
const installCommand = "curl -fsSL https://d.officecli.ai/install.sh | bash";

export async function verifyOfficeCli() {
  try {
    const result = await execFileAsync("officecli", ["--version"]);
    return String(result.stdout).trim();
  } catch {
    throw new Error(`officecli is not installed. Install with ${installCommand}`);
  }
}

export async function readDocxOutline(filePath: string): Promise<OfficeOutlineNode[]> {
  const result = await execFileAsync("officecli", ["view", filePath, "outline", "--json"]);
  return JSON.parse(String(result.stdout)) as OfficeOutlineNode[];
}
