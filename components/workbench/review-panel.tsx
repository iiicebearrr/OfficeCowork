"use client";

import { MessageCircle } from "lucide-react";
import type { ReviewStatus } from "./workbench-shell";

export function ReviewPanel({
  onMergeReview,
  onRequestReview,
  status,
}: {
  onMergeReview: () => void;
  onRequestReview: () => void;
  status: ReviewStatus;
}) {
  return (
    <section className="min-h-0 overflow-auto border-r border-[#e5eaf0] p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Review</h2>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">
          {status.status ?? "2 open"}
        </span>
      </div>
      <div className="mt-3 space-y-2">
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-xs font-medium text-slate-700">No reviewer comments loaded</p>
          <p className="mt-1 text-xs text-slate-500">Request a review to create the branch review record.</p>
        </div>
      </div>
      <button
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={status.state === "loading"}
        onClick={onRequestReview}
        type="button"
      >
        <MessageCircle size={14} />
        {status.state === "loading" ? "Requesting review..." : "Request review"}
      </button>
      <button
        className="mt-2 w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        disabled={!status.reviewId || status.mergeState === "loading"}
        onClick={onMergeReview}
        type="button"
      >
        {status.mergeState === "loading" ? "Merging..." : "Merge review"}
      </button>
      <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        {status.state === "idle" ? <p>Review result: idle</p> : null}
        {status.reviewId ? <p>Review ID: {status.reviewId}</p> : null}
        {status.status ? <p>Review status: {status.status}</p> : null}
        {status.error ? <p className="break-words text-rose-700">Review error: {status.error}</p> : null}
        {status.mergeJobId ? <p>Merge job: {status.mergeJobId}</p> : null}
        {status.mergeError ? <p className="break-words text-rose-700">Merge error: {status.mergeError}</p> : null}
      </div>
    </section>
  );
}
