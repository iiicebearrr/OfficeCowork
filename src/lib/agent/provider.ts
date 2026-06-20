import type { SectionPatch } from "@/src/lib/agent/patch";

export interface AgentProviderRequest {
  instruction: string;
  selectedText?: string;
  sectionMarkdown: string;
  materials: Array<{ filename: string; text: string }>;
}

export interface AgentProvider {
  createSectionPatch(request: AgentProviderRequest): Promise<SectionPatch>;
}

export class MockAgentProvider implements AgentProvider {
  async createSectionPatch(request: AgentProviderRequest): Promise<SectionPatch> {
    return {
      type: "replace_section",
      replacementMarkdown:
        `${request.sectionMarkdown}${agentNoteSeparator(request.sectionMarkdown)}> Agent note: ${request.instruction}\n`,
    };
  }
}

function agentNoteSeparator(sectionMarkdown: string) {
  if (sectionMarkdown.endsWith("\n\n")) {
    return "";
  }

  if (sectionMarkdown.endsWith("\n")) {
    return "\n";
  }

  return "\n\n";
}
