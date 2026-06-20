import { AppShell } from "@/components/app-shell";
import { DocumentManager } from "@/components/documents/document-manager";
import { requireSessionUser } from "@/src/lib/auth/session";
import { listDocumentDirectory } from "@/src/lib/documents/folders";
import { getUiCopy, getUiLocale } from "@/src/lib/ui/i18n";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams?: Promise<{ lang?: string | string[] }>;
}) {
  const params = await searchParams;
  const locale = getUiLocale(Array.isArray(params?.lang) ? params?.lang[0] : params?.lang);
  const copy = getUiCopy(locale);
  const user = await requireSessionUser();
  const directory = await listDocumentDirectory({
    organizationId: process.env.DEV_ORG_ID ?? "dev-org",
  });

  return (
    <AppShell
      description="Work from version-controlled Markdown sections, preview DOCX snapshots, and merge reviewed branches back to main."
      locale={copy.locale}
      title="Documents"
      user={user}
    >
      <DocumentManager directory={directory} locale={copy.locale} />
    </AppShell>
  );
}
