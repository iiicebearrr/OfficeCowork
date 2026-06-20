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
    const [outlineResult, textResult] = await Promise.all([
      execFileAsync("officecli", ["view", filePath, "outline", "--json"]),
      execFileAsync("officecli", ["view", filePath, "text", "--json"]),
    ]);

    return parseOfficeCliOutline(
      JSON.parse(String(outlineResult.stdout)),
      JSON.parse(String(textResult.stdout)),
    );
  } catch (error) {
    if (isMissingOfficeCliError(error)) {
      throw new Error(`officecli is not installed. Install with ${installCommand}`);
    }

    throw error;
  }
}

function parseOfficeCliOutline(outlineValue: unknown, textValue: unknown): OfficeOutlineNode[] {
  if (Array.isArray(outlineValue)) {
    return outlineValue as OfficeOutlineNode[];
  }

  if (!isRecord(outlineValue)) {
    throw new Error("officecli outline JSON is not an object");
  }

  const outlineData = outlineValue.data;
  if (!isRecord(outlineData) || !Array.isArray(outlineData.headings)) {
    throw new Error("officecli outline JSON does not include data.headings");
  }

  const headingByLine = new Map<number, OfficeOutlineNode>();
  const fallbackHeadingNodes = outlineData.headings.flatMap((heading): OfficeOutlineNode[] => {
    if (!isRecord(heading)) {
      return [];
    }

    const text = typeof heading.text === "string" ? heading.text.trim() : "";
    const level = typeof heading.level === "number" ? heading.level : 1;
    const sourceStyle = typeof heading.style === "string" ? heading.style : undefined;
    const line = typeof heading.line === "number" ? Math.trunc(heading.line) : null;

    if (!text) {
      return [];
    }

    const node: OfficeOutlineNode = {
      type: "heading",
      text,
      level: Math.min(Math.max(Math.trunc(level), 1), 6),
      ...(sourceStyle ? { sourceStyle } : {}),
    };

    if (line !== null && line > 0) {
      headingByLine.set(line, node);
    }

    return [node];
  });

  const textNodes = parseOfficeCliTextNodes(textValue, headingByLine);
  return textNodes.length > 0 ? textNodes : fallbackHeadingNodes;
}

function parseOfficeCliTextNodes(
  value: unknown,
  headingByLine: Map<number, OfficeOutlineNode>,
): OfficeOutlineNode[] {
  if (!isRecord(value)) {
    return [];
  }

  const data = value.data;
  if (!isRecord(data) || !Array.isArray(data.elements)) {
    return [];
  }

  return data.elements.flatMap((element, index): OfficeOutlineNode[] => {
    if (!isRecord(element)) {
      return [];
    }

    const text = typeof element.text === "string" ? element.text.trim() : "";
    if (!text) {
      return [];
    }

    const heading = headingByLine.get(index + 1);
    if (heading) {
      return [heading];
    }

    return [{
      type: "paragraph",
      text,
    }];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
