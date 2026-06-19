import { z } from "zod";

export const sectionManifestEntrySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  level: z.number().int().min(1).max(6),
  filename: z.string().min(1),
  titlePath: z.array(z.string().min(1)),
  sourceStyle: z.string().optional(),
});

export const documentManifestSchema = z.object({
  schemaVersion: z.literal(1),
  documentId: z.string().min(1),
  title: z.string().min(1),
  sections: z.array(sectionManifestEntrySchema),
  assets: z.array(z.object({
    id: z.string().min(1),
    path: z.string().min(1),
    mimeType: z.string().min(1),
    sourcePath: z.string().optional(),
  })),
  preview: z.object({
    revision: z.string().min(1),
    filename: z.string().min(1),
    generatedAt: z.string().datetime(),
  }).optional(),
});
