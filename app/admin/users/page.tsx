import { redirect } from "next/navigation";
import { getUiLocale, withUiLocale } from "@/src/lib/ui/i18n";

export default async function UsersAdminAliasPage({
  searchParams,
}: {
  searchParams?: Promise<{ lang?: string | string[] }>;
}) {
  const params = await searchParams;
  const locale = getUiLocale(Array.isArray(params?.lang) ? params?.lang[0] : params?.lang);
  redirect(withUiLocale("/admin/orgs", locale));
}
