"use client";

import { DocumentOutline } from "./document-outline";
import { MarkdownEditor } from "./markdown-editor";
import { OfficePreview } from "./office-preview";
import type { SaveStatus, WorkbenchShellSection } from "./workbench-shell";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import type { UiCopy } from "@/src/lib/ui/i18n";

export function DocumentWorkspaceView({
  branchId,
  branchName,
  copy,
  documentId,
  markdown,
  onChangeMarkdown,
  onSaveMarkdown,
  onSelectSection,
  saveStatus,
  sectionTitle,
  sections,
  selectedSectionId,
  title,
}: {
  branchId: string;
  branchName: string;
  copy: UiCopy["workbench"];
  documentId: string;
  markdown: string;
  onChangeMarkdown: (value: string) => void;
  onSaveMarkdown: () => void;
  onSelectSection: (sectionId: string) => void;
  saveStatus: SaveStatus;
  sectionTitle: string;
  sections: WorkbenchShellSection[];
  selectedSectionId: string;
  title: string;
}) {
  return (
    <main className="min-h-0 overflow-hidden">
      <ResizablePanelGroup orientation="horizontal" className="min-h-0">
        <ResizablePanel defaultSize={22} minSize={16}>
          <DocumentOutline
            copy={copy}
            onSelectSection={onSelectSection}
            sections={sections}
            selectedSectionId={selectedSectionId}
          />
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={40} minSize={30}>
          <MarkdownEditor
            branchId={branchName}
            copy={copy}
            documentId={documentId}
            markdown={markdown}
            onChange={onChangeMarkdown}
            onSave={onSaveMarkdown}
            saveStatus={saveStatus}
            sectionTitle={sectionTitle}
          />
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={38} minSize={28}>
          <OfficePreview
            branchId={branchId}
            copy={copy}
            documentId={documentId}
            revision={saveStatus.checkpointCommit ?? "latest"}
            title={sectionTitle || title}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
    </main>
  );
}
