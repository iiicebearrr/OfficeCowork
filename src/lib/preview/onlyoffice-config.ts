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
      key: `${input.documentId}-${input.branchId}-${input.revision}`.slice(0, 128),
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
