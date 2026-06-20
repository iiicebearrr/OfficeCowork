import { revalidatePath } from "next/cache";

import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { runJobById } from "@/src/lib/jobs/manual-runner";
import { listRecentJobs, type JobListItem } from "@/src/lib/jobs/queue";
import { formatTimestamp } from "@/src/lib/ui/date-format";

export const dynamic = "force-dynamic";

export default async function TaskQueuePage() {
  const jobs = await listRecentJobs();

  return (
    <AppShell
      description="Inspect import, preview, merge, comparison, checkpoint, and tag automation jobs."
      title="Task Queue"
    >
      <TaskQueueTable jobs={jobs} />
    </AppShell>
  );
}

function TaskQueueTable({ jobs }: { jobs: JobListItem[] }) {
  if (jobs.length === 0) {
    return (
      <Empty className="min-h-64 border border-dashed border-border bg-card">
        <EmptyHeader>
          <EmptyTitle>No jobs queued</EmptyTitle>
          <EmptyDescription>
            Create a document, save a checkpoint, request review, or upload a DOCX to enqueue work.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead>Job</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Document</TableHead>
            <TableHead>Attempts</TableHead>
            <TableHead>Payload</TableHead>
            <TableHead>Updated</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {jobs.map((job) => (
            <TableRow key={job.id}>
              <TableCell>
                <div className="font-medium text-foreground">{job.type}</div>
                <div className="mt-1 font-mono text-xs text-muted-foreground">{job.id}</div>
              </TableCell>
              <TableCell>
                <Badge variant={statusBadgeVariant(job.status)}>
                  {job.status}
                </Badge>
                {job.error ? (
                  <div className="mt-2 max-w-xs text-xs leading-5 text-destructive">{job.error}</div>
                ) : null}
              </TableCell>
              <TableCell className="text-muted-foreground">{job.documentTitle ?? "-"}</TableCell>
              <TableCell className="text-muted-foreground">{job.attempts}</TableCell>
              <TableCell className="max-w-md">
                <pre className="max-h-24 overflow-auto rounded-md bg-muted p-2 text-xs leading-5 text-muted-foreground">
                  {JSON.stringify(job.payload, null, 2)}
                </pre>
              </TableCell>
              <TableCell className="text-muted-foreground">{formatTimestamp(job.updatedAt)}</TableCell>
              <TableCell>
                {isRunnableStatus(job.status) ? (
                  <form action={runJobAction}>
                    <input name="jobId" type="hidden" value={job.id} />
                    <Button size="sm" type="submit" variant="outline">
                      {job.status === "failed" ? "Retry" : "Run"}
                    </Button>
                  </form>
                ) : (
                  <span className="text-xs text-muted-foreground">-</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

async function runJobAction(formData: FormData) {
  "use server";

  const jobId = formValue(formData, "jobId");
  if (jobId) {
    await runJobById(jobId);
  }

  revalidatePath("/tasks");
  revalidatePath("/admin/tasks");
}

function isRunnableStatus(status: JobListItem["status"]) {
  return status === "queued" || status === "failed";
}

function statusBadgeVariant(status: JobListItem["status"]) {
  if (status === "failed") {
    return "destructive";
  }

  if (status === "succeeded" || status === "running") {
    return "secondary";
  }

  return "outline";
}

function formValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}
