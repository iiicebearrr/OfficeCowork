"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Download, FileText, Maximize2, Minimize2, RefreshCw } from "lucide-react";
import { getUiCopy, type UiCopy } from "@/src/lib/ui/i18n";

interface OnlyOfficePreviewConfig {
  documentServerUrl?: string;
  snapshotDownloadUrl?: string;
  documentType: string;
  document: {
    fileType: string;
    key: string;
    title: string;
    url: string;
    permissions: {
      edit: boolean;
      download: boolean;
      print: boolean;
    };
  };
  editorConfig: {
    mode: string;
    coEditing?: {
      mode: string;
      change: boolean;
    };
  };
}

declare global {
  interface Window {
    DocsAPI?: {
      DocEditor: new (elementId: string, config: Omit<OnlyOfficePreviewConfig, "documentServerUrl">) => unknown;
    };
  }
}

export function OfficePreview({
  branchId,
  copy: providedCopy,
  documentId,
  revision,
  title,
}: {
  branchId: string;
  copy?: UiCopy["workbench"];
  documentId: string;
  revision: string;
  title: string;
}) {
  const copy = providedCopy ?? getUiCopy().workbench;
  const editorId = `onlyoffice-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const previewRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [config, setConfig] = useState<OnlyOfficePreviewConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const configUrl = useMemo(() => (
    `/api/documents/${encodeURIComponent(documentId)}/preview-config?branchId=${encodeURIComponent(branchId)}&revision=${encodeURIComponent(revision)}`
  ), [branchId, documentId, revision]);

  useEffect(() => {
    let cancelled = false;

    async function loadConfig() {
      setState("loading");
      setError(null);

      try {
        const response = await fetch(configUrl);
        const payload = await response.json() as OnlyOfficePreviewConfig | { error?: string };

        if (!response.ok) {
          throw new Error("error" in payload && payload.error ? payload.error : `Preview config failed with ${response.status}`);
        }

        if (!cancelled) {
          setConfig(payload as OnlyOfficePreviewConfig);
          setState("ready");
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Preview config failed");
          setState("error");
        }
      }
    }

    void loadConfig();

    return () => {
      cancelled = true;
    };
  }, [configUrl, reloadKey]);

  useEffect(() => {
    const documentServerUrl = config?.documentServerUrl;
    if (!config || !documentServerUrl || state !== "ready") {
      return;
    }

    const readyConfig = config;
    const serverUrl = documentServerUrl.replace(/\/+$/, "");
    const scriptUrl = `${serverUrl}/web-apps/apps/api/documents/api.js`;

    function mountEditor() {
      if (!window.DocsAPI) {
        return;
      }

      const editorConfig: Omit<OnlyOfficePreviewConfig, "documentServerUrl"> = {
        documentType: readyConfig.documentType,
        document: readyConfig.document,
        editorConfig: readyConfig.editorConfig,
      };
      new window.DocsAPI.DocEditor(editorId, editorConfig);
    }

    const existingScript = document.querySelector<HTMLScriptElement>(`script[data-onlyoffice-src="${scriptUrl}"]`);
    if (existingScript) {
      mountEditor();
      return;
    }

    const script = document.createElement("script");
    script.src = scriptUrl;
    script.async = true;
    script.dataset.onlyofficeSrc = scriptUrl;
    script.addEventListener("load", mountEditor, { once: true });
    script.addEventListener("error", () => {
      setError("OnlyOffice DocumentServer script failed to load");
    }, { once: true });
    document.body.appendChild(script);
  }, [config, editorId, state]);

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(document.fullscreenElement === previewRef.current);
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  async function toggleFullscreen() {
    setFullscreenError(null);

    try {
      if (document.fullscreenElement === previewRef.current) {
        await document.exitFullscreen();
      } else if (previewRef.current) {
        await previewRef.current.requestFullscreen();
      }
    } catch (fullscreenFailure) {
      setFullscreenError(fullscreenFailure instanceof Error
        ? fullscreenFailure.message
        : copy.fullscreenFailed);
    }
  }

  const downloadUrl = config?.snapshotDownloadUrl ?? config?.document.url ?? configUrl;

  return (
    <section className="grid h-full min-h-0 min-w-0 grid-rows-[48px_48px_minmax(0,1fr)_36px] bg-[#f1f3f6]">
      <div className="flex items-center justify-between border-b border-[#dde3ea] bg-white px-4">
        <div>
          <h2 className="text-sm font-semibold">{copy.officePreview}</h2>
          <p className="text-xs text-slate-500">{copy.readonlySnapshot} {documentId}</p>
        </div>
        <a
          aria-label={copy.downloadPreviewSnapshot}
          className="grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-50"
          download={`${title}.docx`}
          href={downloadUrl}
          rel="noreferrer"
          title={copy.downloadPreviewSnapshot}
        >
          <Download size={16} />
        </a>
      </div>
      <div className="flex min-w-0 items-center gap-2 overflow-x-auto border-b border-[#dde3ea] bg-white px-3 text-slate-600">
        <button
          aria-label={copy.reloadPreviewConfig}
          className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-slate-100"
          onClick={() => {
            setConfig(null);
            setState("loading");
            setError(null);
            setReloadKey((current) => current + 1);
          }}
          title={copy.reloadPreviewConfig}
          type="button"
        >
          <RefreshCw size={16} />
        </button>
        <FileText size={16} />
        <span className="truncate text-xs text-slate-500">{title}.docx</span>
        <button
          aria-label={isFullscreen ? copy.exitFullscreen : copy.enterFullscreen}
          className="ml-auto grid size-8 shrink-0 place-items-center rounded-md hover:bg-slate-100"
          onClick={toggleFullscreen}
          title={isFullscreen ? copy.exitFullscreen : copy.enterFullscreen}
          type="button"
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      <div className="min-h-0 p-3">
        <div
          className="h-full min-h-0 overflow-hidden rounded-md border border-[#dde3ea] bg-white"
          ref={previewRef}
        >
          <div id={editorId} className="h-full min-h-0">
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="grid size-12 place-items-center rounded-md bg-blue-50 text-blue-700">
                <FileText size={22} />
              </div>
              {state === "loading" ? (
                <p className="text-sm text-slate-600">{copy.loadingPreviewConfig}</p>
              ) : null}
              {state === "ready" ? (
                <>
                  <p className="text-sm font-medium text-slate-800">{copy.onlyOfficeConfigLoaded}</p>
                  {config?.documentServerUrl ? (
                    <p className="text-xs text-slate-500">{copy.waitingForDocumentServer}</p>
                  ) : (
                    <p className="max-w-sm text-xs text-slate-500">
                      {copy.setOnlyOfficePublicUrl}
                    </p>
                  )}
                  <p className="max-w-full break-all rounded bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    {config?.document.url}
                  </p>
                </>
              ) : null}
              {state === "error" ? (
                <p className="text-sm text-rose-700">{error}</p>
              ) : null}
              {fullscreenError ? (
                <p className="text-xs text-rose-700">{fullscreenError}</p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      <footer className="flex items-center justify-between border-t border-[#dde3ea] bg-white px-4 text-xs text-slate-500">
        <span>{copy.generatedDocxSnapshot}</span>
        <span>{revision}</span>
      </footer>
    </section>
  );
}
