import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import type { PermissionAction, PermissionScope } from "@/src/lib/domain/types";
import {
  createDocumentPermissionGrant,
  loadDocumentPermissionAdminData,
  PermissionAdminError,
  revokePermissionGrant,
} from "@/src/lib/permissions/admin";

export const dynamic = "force-dynamic";

const actions: PermissionAction[] = ["view", "comment", "edit", "review", "merge", "admin"];
const scopes: PermissionScope[] = ["document", "branch", "section"];

export default async function DocumentPermissionsPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  const data = await loadPermissionsOrNotFound(documentId);
  const principalLabels = new Map<string, string>();

  for (const user of data.users) {
    principalLabels.set(`user:${user.id}`, `${user.name} · ${user.email}`);
  }

  for (const team of data.teams) {
    principalLabels.set(`team:${team.id}`, `Team · ${team.name}`);
  }

  return (
    <AppShell
      description={`Manage document, version, and section-level grants for ${data.document.title}.`}
      title="Document Permissions"
    >
        <form action={createGrantAction} className="mt-6 border border-slate-200 bg-white p-5">
          <input name="documentId" type="hidden" value={data.document.id} />
          <h2 className="text-sm font-semibold">New Grant</h2>
          <div className="mt-4 grid gap-3 lg:grid-cols-[1.2fr_140px_140px_1fr_auto]">
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-slate-700">Principal</span>
              <select className="rounded-md border border-slate-200 px-3 py-2 text-sm" name="principal" required>
                {data.users.map((user) => (
                  <option key={user.id} value={`user:${user.id}`}>
                    {user.name} · {user.email}
                  </option>
                ))}
                {data.teams.map((team) => (
                  <option key={team.id} value={`team:${team.id}`}>
                    Team · {team.name}
                  </option>
                ))}
              </select>
            </label>
            <SelectField label="Action" name="action" options={actions} />
            <SelectField label="Scope" name="scope" options={scopes} />
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-slate-700">Target</span>
              <select className="rounded-md border border-slate-200 px-3 py-2 text-sm" name="target">
                <option value="document">Whole document</option>
                {data.document.branches.map((branch) => (
                  <option key={branch.id} value={`branch:${branch.id}`}>
                    Version · {branch.name}
                  </option>
                ))}
                {data.document.sections.map((section) => (
                  <option key={section.sectionId} value={`section:${section.sectionId}`}>
                    Section · {section.title}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="self-end rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              type="submit"
            >
              Create grant
            </button>
          </div>
        </form>

        <div className="mt-6 overflow-hidden border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Principal</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Scope</th>
                <th className="px-4 py-3 font-medium">Scope ID</th>
                <th className="px-4 py-3 font-medium">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.grants.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={5}>
                    No permission grants configured for this document.
                  </td>
                </tr>
              ) : data.grants.map((grant) => (
                <tr key={grant.id}>
                  <td className="px-4 py-4 font-medium">
                    {principalLabels.get(`${grant.principalType}:${grant.principalId}`)
                      ?? `${grant.principalType}:${grant.principalId}`}
                  </td>
                  <td className="px-4 py-4 text-slate-600">{grant.action}</td>
                  <td className="px-4 py-4 text-slate-600">{grant.scope}</td>
                  <td className="px-4 py-4 font-mono text-xs text-slate-600">{grant.scopeId}</td>
                  <td className="px-4 py-4">
                    <form action={revokeGrantAction}>
                      <input name="documentId" type="hidden" value={data.document.id} />
                      <input name="grantId" type="hidden" value={grant.id} />
                      <button
                        className="rounded-md px-2 py-1 text-sm font-medium text-rose-700 hover:bg-rose-50"
                        type="submit"
                      >
                        Revoke
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
    </AppShell>
  );
}

async function createGrantAction(formData: FormData) {
  "use server";

  const documentId = requiredFormValue(formData, "documentId");
  const [principalType, principalId] = requiredFormValue(formData, "principal").split(":");
  const target = requiredFormValue(formData, "target");
  const [targetType, targetId] = target.includes(":")
    ? target.split(":")
    : ["document", documentId];
  const scope = targetType === "branch" || targetType === "section"
    ? targetType
    : requiredFormValue(formData, "scope") as PermissionScope;

  await createDocumentPermissionGrant({
    documentId,
    principalType: principalType === "team" ? "team" : "user",
    principalId: principalId ?? "",
    action: requiredFormValue(formData, "action") as PermissionAction,
    scope,
    branchId: targetType === "branch" ? targetId : null,
    sectionId: targetType === "section" ? targetId : null,
    actorUserId: await getDevUserId(),
  });
  revalidatePath(`/admin/documents/${encodeURIComponent(documentId)}/permissions`);
}

async function revokeGrantAction(formData: FormData) {
  "use server";

  const documentId = requiredFormValue(formData, "documentId");
  await revokePermissionGrant(requiredFormValue(formData, "grantId"), {
    actorUserId: await getDevUserId(),
  });
  revalidatePath(`/admin/documents/${encodeURIComponent(documentId)}/permissions`);
}

async function loadPermissionsOrNotFound(documentId: string) {
  try {
    return await loadDocumentPermissionAdminData(documentId);
  } catch (error) {
    if (error instanceof PermissionAdminError && error.status === 404) {
      notFound();
    }

    throw error;
  }
}

function SelectField({
  label,
  name,
  options,
}: {
  label: string;
  name: string;
  options: string[];
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      <select className="rounded-md border border-slate-200 px-3 py-2 text-sm" name={name}>
        {options.map((option) => (
          <option key={option} value={option}>{formatScopeLabel(option)}</option>
        ))}
      </select>
    </label>
  );
}

function formatScopeLabel(scope: string) {
  return scope === "branch" ? "version" : scope;
}

function requiredFormValue(formData: FormData, key: string) {
  const value = formData.get(key);
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${key} is required`);
  }

  return value.trim();
}
