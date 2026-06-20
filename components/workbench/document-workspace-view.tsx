"use client";

import { DocumentOutline } from "./document-outline";
import { MarkdownEditor } from "./markdown-editor";
import { OfficePreview } from "./office-preview";
import type { EditorFocusTarget, SaveStatus, WorkbenchShellSection } from "./workbench-shell";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import type { UiCopy } from "@/src/lib/ui/i18n";

export function DocumentWorkspaceView({
  autoSaveEnabled,
  autoSaveLabel,
  branchId,
  branchName,
  copy,
  documentId,
  editorFocusTarget,
  markdown,
  onChangeMarkdown,
  onSaveMarkdown,
  onSelectSection,
  onToggleAutoSave,
  saveStatus,
  sectionTitle,
  sections,
  selectedSectionId,
  title,
}: {
  autoSaveEnabled: boolean;
  autoSaveLabel: string;
  branchId: string;
  branchName: string;
  copy: UiCopy["workbench"];
  documentId: string;
  editorFocusTarget: EditorFocusTarget | null;
  markdown: string;
  onChangeMarkdown: (value: string) => void;
  onSaveMarkdown: () => void;
  onSelectSection: (sectionId: string, line?: number) => void;
  onToggleAutoSave: () => void;
  saveStatus: SaveStatus;
  sectionTitle: string;
  sections: WorkbenchShellSection[];
  selectedSectionId: string;
  title: string;
}) {
  return (
    <main className="h-full min-h-0 overflow-hidden">
      <ResizablePanelGroup orientation="horizontal" className="h-full min-h-0">
        <ResizablePanel className="min-h-0" defaultSize={22} minSize={16}>
          <DocumentOutline
            copy={copy}
            onSelectSection={onSelectSection}
            sections={sections}
            selectedSectionId={selectedSectionId}
          />
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel className="min-h-0" defaultSize={40} minSize={30}>
          <MarkdownEditor
            autoSaveEnabled={autoSaveEnabled}
            autoSaveLabel={autoSaveLabel}
            branchId={branchName}
            copy={copy}
            documentId={documentId}
            editorFocusTarget={editorFocusTarget}
            markdown={markdown}
            onChange={onChangeMarkdown}
            onSave={onSaveMarkdown}
            onToggleAutoSave={onToggleAutoSave}
            saveStatus={saveStatus}
            sectionTitle={sectionTitle}
          />
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel className="min-h-0" defaultSize={38} minSize={28}>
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
