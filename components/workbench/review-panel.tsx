"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import type { ReviewStatus } from "./workbench-shell";

export function ReviewPanel({
  onCreateTag,
  onApproveReview,
  onMergeReview,
  onRefreshTags,
  onRequestReview,
  status,
}: {
  onCreateTag: (tagName: string) => void;
  onApproveReview: () => void;
  onMergeReview: () => void;
  onRefreshTags: () => void;
  onRequestReview: () => void;
  status: ReviewStatus;
}) {
  const [tagName, setTagName] = useState("");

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
          <p className="mt-1 text-xs text-slate-500">Request a review to create the version review record.</p>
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
        className="mt-2 w-full rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={!status.reviewId || status.approveState === "loading"}
        onClick={onApproveReview}
        type="button"
      >
        {status.approveState === "loading" ? "Approving..." : "Approve review"}
      </button>
      <button
        className="mt-2 w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        disabled={!status.reviewId || status.status !== "approved" || status.mergeState === "loading"}
        onClick={onMergeReview}
        type="button"
      >
        {status.mergeState === "loading" ? "Merging..." : "Merge review"}
      </button>
      <label className="mt-2 flex items-center gap-2 rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-500 focus-within:border-blue-300">
        <span className="sr-only">Version tag</span>
        <input
          className="min-w-0 flex-1 outline-none"
          onChange={(event) => setTagName(event.target.value)}
          placeholder="v1.0.0"
          value={tagName}
        />
        <button
          className="rounded-md bg-slate-950 px-2 py-1 font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
          disabled={status.tagState === "loading"}
          onClick={() => onCreateTag(tagName)}
          type="button"
        >
          {status.tagState === "loading" ? "Tagging..." : "Tag"}
        </button>
      </label>
      <button
        className="mt-2 w-full rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={status.tagsState === "loading"}
        onClick={onRefreshTags}
        type="button"
      >
        {status.tagsState === "loading" ? "Refreshing tags..." : "Refresh tags"}
      </button>
      {status.tags.length > 0 ? (
        <div className="mt-3 max-h-24 space-y-2 overflow-auto rounded-md border border-slate-200 bg-white p-2">
          {status.tags.map((tag) => (
            <div className="rounded bg-slate-50 px-2 py-1 text-xs" key={tag.id}>
              <div className="font-medium text-slate-800">
                {tag.tagName} · {tag.commitHash.slice(0, 7)}
              </div>
              <div className="mt-0.5 text-slate-500">{tag.createdBy}</div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        {status.state === "idle" ? <p>Review result: idle</p> : null}
        {status.reviewId ? <p>Review ID: {status.reviewId}</p> : null}
        {status.status ? <p>Review status: {status.status}</p> : null}
        {status.error ? <p className="break-words text-rose-700">Review error: {status.error}</p> : null}
        {status.approveError ? <p className="break-words text-rose-700">Approve error: {status.approveError}</p> : null}
        {status.mergeJobId ? <p>Merge job: {status.mergeJobId}</p> : null}
        {status.mergeError ? <p className="break-words text-rose-700">Merge error: {status.mergeError}</p> : null}
        {status.tagName ? <p>Version tag: {status.tagName}</p> : null}
        {status.tagError ? <p className="break-words text-rose-700">Tag error: {status.tagError}</p> : null}
        {status.tagsError ? <p className="break-words text-rose-700">Tags error: {status.tagsError}</p> : null}
      </div>
    </section>
  );
}
