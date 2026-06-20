import { createHash } from "node:crypto";

export interface OnlyOfficeViewConfigInput {
  documentId: string;
  branchId: string;
  revision: string;
  title: string;
  url: string;
}

export function createOnlyOfficeViewConfig(input: OnlyOfficeViewConfigInput) {
  return {
    documentType: "word",
    document: {
      fileType: "docx",
      key: createRevisionKey(input),
      title: input.title,
      url: input.url,
      permissions: {
        edit: false,
        download: true,
        print: true,
      },
    },
    editorConfig: {
      mode: "view",
      coEditing: {
        mode: "strict",
        change: false,
      },
    },
  };
}

function createRevisionKey(input: OnlyOfficeViewConfigInput) {
  const tuple = [input.documentId, input.branchId, input.revision];
  const hash = createHash("sha256")
    .update(JSON.stringify(tuple))
    .digest("hex")
    .slice(0, 32);
  const readablePrefix = tuple.join("-").replace(/[^A-Za-z0-9._=-]+/g, "_");
  const maxPrefixLength = 128 - hash.length - 1;

  return `${readablePrefix.slice(0, maxPrefixLength)}-${hash}`;
}
