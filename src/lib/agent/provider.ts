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
      replacementMarkdown: `${request.sectionMarkdown.trim()}\n\n> Agent note: ${request.instruction}\n`,
    };
  }
}
