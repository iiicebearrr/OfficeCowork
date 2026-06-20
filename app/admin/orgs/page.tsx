import { revalidatePath } from "next/cache";

import { AppShell } from "@/components/app-shell";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import {
  assignUserToTeam,
  createOrganization,
  createTeam,
  removeTeamMembership,
  upsertUser,
} from "@/src/lib/admin/org-service";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { prisma } from "@/src/lib/prisma";
import { cn, fieldClass, panelClass, selectClass } from "@/src/lib/ui/classes";
import { getUiCopy, getUiLocale, type UiCopy } from "@/src/lib/ui/i18n";

export const dynamic = "force-dynamic";

type OrganizationRow = {
  id: string;
  name: string;
  _count: {
    teams: number;
    documents: number;
  };
};

type TeamRow = {
  id: string;
  name: string;
  organization: {
    name: string;
  };
  _count: {
    memberships: number;
  };
};

type UserRow = {
  id: string;
  name: string;
  email: string;
  memberships: Array<{
    id: string;
    role: string;
    team: {
      name: string;
      organization: {
        name: string;
      };
    };
  }>;
};

export default async function OrganizationsAdminPage({
  searchParams,
}: {
  searchParams?: Promise<{ lang?: string | string[] }>;
}) {
  const params = await searchParams;
  const locale = getUiLocale(Array.isArray(params?.lang) ? params?.lang[0] : params?.lang);
  const copy = getUiCopy(locale);
  const userId = await getDevUserId();
  const [organizations, teams, users] = await Promise.all([
    prisma.organization.findMany({
      include: {
        _count: {
          select: {
            teams: true,
            documents: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.team.findMany({
      include: {
        organization: {
          select: {
            name: true,
          },
        },
        _count: {
          select: {
            memberships: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findMany({
      include: {
        memberships: {
          include: {
            team: {
              select: {
                name: true,
                organization: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const membershipCount = users.reduce((total, user) => total + user.memberships.length, 0);

  return (
    <AppShell
      description={copy.adminUsersTeams.description}
      locale={copy.locale}
      meta={`${copy.common.adminContext}: ${userId}`}
      title={copy.adminUsersTeams.title}
    >
      <section aria-label={copy.adminUsersTeams.overview} className="grid gap-3 md:grid-cols-4">
        <StatBlock label={copy.adminUsersTeams.stats.organizations} value={organizations.length} />
        <StatBlock label={copy.adminUsersTeams.stats.teams} value={teams.length} />
        <StatBlock label={copy.adminUsersTeams.stats.users} value={users.length} />
        <StatBlock label={copy.adminUsersTeams.stats.memberships} value={membershipCount} />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_430px]">
        <aside className="order-2 space-y-5 xl:order-2">
          <section className={cn(panelClass, "p-5")}>
            <div>
              <h2 className="text-base font-semibold text-slate-950">{copy.adminUsersTeams.setupTitle}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{copy.adminUsersTeams.setupBody}</p>
            </div>

            <form action={createOrganizationAction} className="mt-5 border-t border-slate-200/80 pt-5">
              <WorkflowHeading
                label={copy.adminUsersTeams.orgStep}
                step="1"
                title={copy.adminUsersTeams.newOrganization}
              />
              <div className="mt-4">
                <TextField
                  label={copy.adminUsersTeams.organizationName}
                  name="name"
                  placeholder={copy.adminUsersTeams.organizationPlaceholder}
                  required
                />
              </div>
              <PendingSubmitButton
                className="mt-4 w-full"
                label={copy.adminUsersTeams.createOrganization}
                pendingLabel={copy.adminUsersTeams.creatingOrganization}
                variant="primary"
              />
            </form>

            <form action={createTeamAction} className="mt-5 border-t border-slate-200/80 pt-5">
              <WorkflowHeading
                label={copy.adminUsersTeams.teamStep}
                step="2"
                title={copy.adminUsersTeams.newTeam}
              />
              <div className="mt-4 grid gap-3">
                <OrganizationSelect copy={copy} organizations={organizations} />
                <TextField
                  label={copy.adminUsersTeams.teamName}
                  name="name"
                  placeholder={copy.adminUsersTeams.teamPlaceholder}
                  required
                />
              </div>
              {organizations.length === 0 ? (
                <p className="mt-3 text-xs leading-5 text-slate-500">
                  {copy.adminUsersTeams.noOrganizationsForTeam}
                </p>
              ) : null}
              <PendingSubmitButton
                className="mt-4 w-full"
                disabled={organizations.length === 0}
                label={copy.adminUsersTeams.createTeam}
                pendingLabel={copy.adminUsersTeams.creatingTeam}
                variant="primary"
              />
            </form>

            <form action={createUserAction} className="mt-5 border-t border-slate-200/80 pt-5">
              <WorkflowHeading
                label={copy.adminUsersTeams.userStep}
                step="3"
                title={copy.adminUsersTeams.newUser}
              />
              <div className="mt-4 grid gap-3">
                <TextField
                  label={copy.adminUsersTeams.userId}
                  name="id"
                  placeholder={copy.adminUsersTeams.userIdPlaceholder}
                  required
                />
                <TextField
                  autoComplete="email"
                  label={copy.adminUsersTeams.email}
                  name="email"
                  placeholder={copy.adminUsersTeams.emailPlaceholder}
                  required
                  type="email"
                />
                <TextField
                  autoComplete="name"
                  label={copy.adminUsersTeams.name}
                  name="name"
                  placeholder={copy.adminUsersTeams.namePlaceholder}
                  required
                />
                <TeamSelect
                  copy={copy}
                  label={copy.adminUsersTeams.initialTeam}
                  name="teamId"
                  teams={teams}
                />
                <TextField
                  defaultValue="member"
                  label={copy.adminUsersTeams.role}
                  name="role"
                  placeholder={copy.adminUsersTeams.rolePlaceholder}
                />
              </div>
              <PendingSubmitButton
                className="mt-4 w-full"
                label={copy.adminUsersTeams.createUser}
                pendingLabel={copy.adminUsersTeams.creatingUser}
                variant="primary"
              />
            </form>
          </section>
        </aside>

        <section className="order-1 min-w-0 space-y-5 xl:order-1">
          <section className={cn(panelClass, "p-5")}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-950">{copy.adminUsersTeams.assignTitle}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{copy.adminUsersTeams.assignBody}</p>
              </div>
            </div>
            <form action={assignMembershipAction} className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_150px_auto]">
              <UserSelect copy={copy} users={users} />
              <TeamSelect
                copy={copy}
                disabled={teams.length === 0}
                label={copy.adminUsersTeams.team}
                name="teamId"
                required
                teams={teams}
              />
              <TextField
                defaultValue="member"
                label={copy.adminUsersTeams.role}
                name="role"
                placeholder={copy.adminUsersTeams.rolePlaceholder}
              />
              <div className="self-end">
                <PendingSubmitButton
                  disabled={users.length === 0 || teams.length === 0}
                  label={copy.adminUsersTeams.assign}
                  pendingLabel={copy.adminUsersTeams.assigning}
                  variant="accent"
                />
              </div>
            </form>
            {users.length === 0 || teams.length === 0 ? (
              <p className="mt-3 text-xs leading-5 text-slate-500">{copy.adminUsersTeams.noUsersOrTeams}</p>
            ) : null}
          </section>

          <div className="grid gap-5 2xl:grid-cols-2">
            <DataTable
              columns={[
                copy.adminUsersTeams.organization,
                copy.adminUsersTeams.teams,
                copy.adminUsersTeams.documents,
              ]}
              emptyText={copy.adminUsersTeams.emptyOrganizations}
              rows={organizations.map((organization) => [
                organization.name,
                String(organization._count.teams),
                String(organization._count.documents),
              ])}
              title={copy.adminUsersTeams.organizations}
            />

            <DataTable
              columns={[
                copy.adminUsersTeams.team,
                copy.adminUsersTeams.organization,
                copy.adminUsersTeams.members,
              ]}
              emptyText={copy.adminUsersTeams.emptyTeams}
              rows={teams.map((team) => [
                team.name,
                team.organization.name,
                String(team._count.memberships),
              ])}
              title={copy.adminUsersTeams.teams}
            />
          </div>

          <UsersTable copy={copy} users={users} />
        </section>
      </div>
    </AppShell>
  );
}

async function createOrganizationAction(formData: FormData) {
  "use server";

  await createOrganization({
    name: requiredFormValue(formData, "name"),
    actorUserId: await getDevUserId(),
  });
  revalidatePath("/admin/orgs");
}

async function createTeamAction(formData: FormData) {
  "use server";

  await createTeam({
    organizationId: requiredFormValue(formData, "organizationId"),
    name: requiredFormValue(formData, "name"),
    actorUserId: await getDevUserId(),
  });
  revalidatePath("/admin/orgs");
}

async function createUserAction(formData: FormData) {
  "use server";

  const actorUserId = await getDevUserId();
  const user = await upsertUser({
    id: requiredFormValue(formData, "id"),
    email: requiredFormValue(formData, "email"),
    name: requiredFormValue(formData, "name"),
    actorUserId,
  });

  const teamId = formValue(formData, "teamId");
  if (teamId) {
    await assignUserToTeam({
      teamId,
      userId: user.id,
      role: formValue(formData, "role") || "member",
      actorUserId,
    });
  }

  revalidatePath("/admin/orgs");
}

async function assignMembershipAction(formData: FormData) {
  "use server";

  await assignUserToTeam({
    userId: requiredFormValue(formData, "userId"),
    teamId: requiredFormValue(formData, "teamId"),
    role: formValue(formData, "role") || "member",
    actorUserId: await getDevUserId(),
  });
  revalidatePath("/admin/orgs");
}

async function removeMembershipAction(formData: FormData) {
  "use server";

  await removeTeamMembership(requiredFormValue(formData, "membershipId"), {
    actorUserId: await getDevUserId(),
  });
  revalidatePath("/admin/orgs");
}

function StatBlock({ label, value }: { label: string; value: number }) {
  return (
    <div className={cn(panelClass, "px-4 py-3")}>
      <div className="text-2xl font-semibold text-slate-950">{value}</div>
      <div className="mt-1 text-xs font-semibold text-slate-500">{label}</div>
    </div>
  );
}

function WorkflowHeading({
  label,
  step,
  title,
}: {
  label: string;
  step: string;
  title: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-8 place-items-center rounded-lg bg-emerald-50 text-sm font-semibold text-emerald-800">
        {step}
      </span>
      <div>
        <div className="text-xs font-semibold text-slate-500">{label}</div>
        <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
      </div>
    </div>
  );
}

function DataTable({
  columns,
  emptyText,
  rows,
  title,
}: {
  columns: string[];
  emptyText: string;
  rows: string[][];
  title: string;
}) {
  return (
    <div className={cn(panelClass, "overflow-hidden")}>
      <div className="border-b border-slate-200/80 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-950">{title}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              {columns.map((column) => (
                <th className="px-4 py-3 font-semibold" key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80">
            {rows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-slate-500" colSpan={columns.length}>
                  {emptyText}
                </td>
              </tr>
            ) : rows.map((row, rowIndex) => (
              <tr className="transition duration-200 hover:bg-slate-50" key={`${title}-${rowIndex}-${row[0]}`}>
                {row.map((cell, cellIndex) => (
                  <td
                    className={cn("px-4 py-4 text-slate-600", cellIndex === 0 ? "font-semibold text-slate-950" : null)}
                    key={`${columns[cellIndex]}-${cellIndex}`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UsersTable({
  copy,
  users,
}: {
  copy: UiCopy;
  users: UserRow[];
}) {
  return (
    <div className={cn(panelClass, "overflow-hidden")}>
      <div className="border-b border-slate-200/80 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-950">{copy.adminUsersTeams.users}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">{copy.adminUsersTeams.user}</th>
              <th className="px-4 py-3 font-semibold">{copy.adminUsersTeams.email}</th>
              <th className="px-4 py-3 font-semibold">{copy.adminUsersTeams.memberships}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80">
            {users.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-slate-500" colSpan={3}>
                  {copy.adminUsersTeams.emptyUsers}
                </td>
              </tr>
            ) : users.map((user) => (
              <tr className="transition duration-200 hover:bg-slate-50" key={user.id}>
                <td className="px-4 py-4">
                  <div className="font-semibold text-slate-950">{user.name}</div>
                  <div className="mt-1 font-mono text-xs text-slate-500">{user.id}</div>
                </td>
                <td className="px-4 py-4 text-slate-600">{user.email}</td>
                <td className="px-4 py-4 text-slate-600">
                  {user.memberships.length === 0 ? (
                    <span className="text-slate-500">{copy.adminUsersTeams.noMembership}</span>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {user.memberships.map((membership) => (
                        <form
                          action={removeMembershipAction}
                          className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-2 py-1"
                          key={membership.id}
                        >
                          <input name="membershipId" type="hidden" value={membership.id} />
                          <span className="text-xs font-medium text-slate-700">
                            {membership.team.organization.name} · {membership.team.name} · {membership.role}
                          </span>
                          <PendingSubmitButton
                            label={copy.common.remove}
                            pendingLabel={copy.common.removing}
                            size="xs"
                            variant="danger"
                          />
                        </form>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OrganizationSelect({
  copy,
  organizations,
}: {
  copy: UiCopy;
  organizations: OrganizationRow[];
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-semibold text-slate-700">{copy.adminUsersTeams.organization}</span>
      <select
        className={selectClass}
        disabled={organizations.length === 0}
        name="organizationId"
        required
      >
        {organizations.map((organization) => (
          <option key={organization.id} value={organization.id}>
            {organization.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function UserSelect({
  copy,
  users,
}: {
  copy: UiCopy;
  users: UserRow[];
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-semibold text-slate-700">{copy.adminUsersTeams.user}</span>
      <select className={selectClass} disabled={users.length === 0} name="userId" required>
        {users.map((user) => (
          <option key={user.id} value={user.id}>
            {user.name} · {user.email}
          </option>
        ))}
      </select>
    </label>
  );
}

function TeamSelect({
  copy,
  disabled,
  label,
  name,
  required,
  teams,
}: {
  copy: UiCopy;
  disabled?: boolean;
  label: string;
  name: string;
  required?: boolean;
  teams: TeamRow[];
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-semibold text-slate-700">{label}</span>
      <select className={selectClass} disabled={disabled} name={name} required={required}>
        {!required ? <option value="">{copy.adminUsersTeams.noTeam}</option> : null}
        {teams.map((team) => (
          <option key={team.id} value={team.id}>
            {team.organization.name} · {team.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function TextField({
  autoComplete,
  defaultValue,
  label,
  name,
  placeholder,
  required,
  type = "text",
}: {
  autoComplete?: string;
  defaultValue?: string;
  label: string;
  name: string;
  placeholder: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-semibold text-slate-700">{label}</span>
      <input
        autoComplete={autoComplete}
        className={fieldClass}
        defaultValue={defaultValue}
        name={name}
        placeholder={placeholder}
        required={required}
        type={type}
      />
    </label>
  );
}

function requiredFormValue(formData: FormData, key: string) {
  const value = formValue(formData, key);
  if (!value) {
    throw new Error(`${key} is required`);
  }

  return value;
}

function formValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}
