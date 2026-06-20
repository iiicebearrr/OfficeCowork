"use client";

import { useMemo, useState } from "react";
import { GitCommit, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import type { DocumentBranchListItem } from "@/src/lib/documents/branches";
import type { WorkbenchShellSection } from "./workbench-shell";

export function BranchWorkspaceView({
  branches,
  currentBranchId,
  sections,
}: {
  branches: DocumentBranchListItem[];
  currentBranchId: string;
  sections: WorkbenchShellSection[];
}) {
  const [selectedBranchId, setSelectedBranchId] = useState(currentBranchId || branches[0]?.id || "");
  const selectedBranch = useMemo(() => (
    branches.find((branch) => branch.id === selectedBranchId) ?? branches[0] ?? null
  ), [branches, selectedBranchId]);

  if (!selectedBranch) {
    return (
      <main className="grid min-h-0 place-items-center bg-background p-8 text-sm text-muted-foreground">
        No branches found for this document.
      </main>
    );
  }

  return (
    <main className="grid min-h-0 overflow-hidden bg-background lg:grid-cols-[340px_minmax(0,1fr)]">
      <section className="min-h-0 border-r border-border bg-card">
        <div className="flex h-12 items-center justify-between border-b border-border px-4">
          <h2 className="text-sm font-semibold">分支列表</h2>
          <Badge variant="outline">{branches.length}</Badge>
        </div>
        <ScrollArea className="h-[calc(100vh-110px)]">
          <div className="space-y-2 p-3">
            {branches.map((branch) => {
              const current = branch.id === currentBranchId;
              const selected = branch.id === selectedBranch.id;

              return (
                <button
                  aria-current={selected ? "true" : undefined}
                  className={`w-full rounded-md border p-3 text-left transition ${
                    selected
                      ? "border-primary bg-primary/5 text-foreground"
                      : "border-border bg-background hover:bg-muted"
                  }`}
                  key={branch.id}
                  onClick={() => setSelectedBranchId(branch.id)}
                  type="button"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm font-semibold">{branch.name}</span>
                    {current ? <Badge>当前分支</Badge> : <Badge variant="secondary">{branch.status}</Badge>}
                  </div>
                  <div className="mt-2 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    <UserRound className="size-3.5" />
                    <span className="truncate">{branch.owner.name || branch.owner.email}</span>
                  </div>
                  <div className="mt-2 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    <GitCommit className="size-3.5" />
                    <span className="truncate">{branch.headCommit ?? "No head commit"}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      </section>

      <section className="min-h-0 overflow-auto bg-background">
        <div className="border-b border-border bg-card px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{selectedBranch.name}</h2>
            {selectedBranch.id === currentBranchId ? <Badge>当前分支</Badge> : null}
            <Badge variant="outline">{selectedBranch.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {selectedBranch.owner.name} · {selectedBranch.owner.email}
          </p>
        </div>

        <div className="grid gap-5 p-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="rounded-md border border-border bg-card">
            <div className="border-b border-border px-4 py-3">
              <h3 className="text-sm font-semibold">Branch preview</h3>
              <p className="text-xs text-muted-foreground">Section titles from the current document snapshot.</p>
            </div>
            <ol className="divide-y divide-border">
              {sections.map((section) => (
                <li className="px-4 py-3" key={section.id}>
                  <div className="text-sm font-medium">{section.title}</div>
                  <div className="text-xs text-muted-foreground">
                    Level {section.level} · {section.titlePath.join(" / ")}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <aside className="rounded-md border border-border bg-card p-4">
            <h3 className="text-sm font-semibold">Metadata</h3>
            <Separator className="my-3" />
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Head commit</dt>
                <dd className="mt-1 break-all font-mono">{selectedBranch.headCommit ?? "none"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Base commit</dt>
                <dd className="mt-1 break-all font-mono">{selectedBranch.baseCommit}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Updated</dt>
                <dd className="mt-1">{formatDate(selectedBranch.updatedAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Created</dt>
                <dd className="mt-1">{formatDate(selectedBranch.createdAt)}</dd>
              </div>
            </dl>
          </aside>
        </div>
      </section>
    </main>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
