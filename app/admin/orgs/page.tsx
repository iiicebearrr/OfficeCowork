import { revalidatePath } from "next/cache";

import {
  assignUserToTeam,
  removeTeamMembership,
} from "@/src/lib/admin/org-service";
import { getDevUserId } from "@/src/lib/auth/dev-session";
import { prisma } from "@/src/lib/prisma";

export const dynamic = "force-dynamic";

export default async function OrganizationsAdminPage() {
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

  return (
    <main className="min-h-screen bg-[#f4f6f8] p-8 text-slate-950">
      <section className="mx-auto max-w-6xl">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-semibold">Organizations</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Manage real organizations, teams, users, and team memberships used by document permissions.
          </p>
          <p className="mt-3 text-xs text-slate-500">Admin context: {userId}</p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <form action={createOrganizationAction} className="border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold">New Organization</h2>
            <div className="mt-4">
              <TextField label="Name" name="name" placeholder="Organization name" required />
            </div>
            <SubmitButton>Create organization</SubmitButton>
          </form>

          <form action={createTeamAction} className="border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold">New Team</h2>
            <div className="mt-4 grid gap-3">
              <OrganizationSelect organizations={organizations} />
              <TextField label="Team name" name="name" placeholder="Team name" required />
            </div>
            <SubmitButton disabled={organizations.length === 0}>Create team</SubmitButton>
          </form>

          <form action={createUserAction} className="border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold">New User</h2>
            <div className="mt-4 grid gap-3">
              <TextField label="User ID" name="id" placeholder="user-id" required />
              <TextField label="Email" name="email" placeholder="user@example.com" required />
              <TextField label="Name" name="name" placeholder="Display name" required />
              <label className="grid gap-1 text-sm">
                <span className="font-medium text-slate-700">Initial team</span>
                <select className="rounded-md border border-slate-200 px-3 py-2 text-sm" name="teamId">
                  <option value="">No team</option>
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.organization.name} · {team.name}
                    </option>
                  ))}
                </select>
              </label>
              <TextField defaultValue="member" label="Role" name="role" placeholder="member" />
            </div>
            <SubmitButton>Create user</SubmitButton>
          </form>
        </div>

        <form action={assignMembershipAction} className="mt-6 border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold">Assign Existing User</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_160px_auto]">
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-slate-700">User</span>
              <select
                className="rounded-md border border-slate-200 px-3 py-2 text-sm"
                disabled={users.length === 0}
                name="userId"
                required
              >
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} · {user.email}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-slate-700">Team</span>
              <select
                className="rounded-md border border-slate-200 px-3 py-2 text-sm"
                disabled={teams.length === 0}
                name="teamId"
                required
              >
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.organization.name} · {team.name}
                  </option>
                ))}
              </select>
            </label>
            <TextField defaultValue="member" label="Role" name="role" placeholder="member" />
            <div className="self-end">
              <SubmitButton disabled={users.length === 0 || teams.length === 0}>
                Assign
              </SubmitButton>
            </div>
          </div>
        </form>

        <DataTable
          columns={["Organization", "Teams", "Documents"]}
          emptyText="No organizations created."
          rows={organizations.map((organization) => [
            organization.name,
            String(organization._count.teams),
            String(organization._count.documents),
          ])}
          title="Organizations"
        />

        <DataTable
          columns={["Team", "Organization", "Members"]}
          emptyText="No teams created."
          rows={teams.map((team) => [
            team.name,
            team.organization.name,
            String(team._count.memberships),
          ])}
          title="Teams"
        />

        <UsersTable users={users} />
      </section>
    </main>
  );
}

async function createOrganizationAction(formData: FormData) {
  "use server";

  await prisma.organization.create({
    data: {
      name: requiredFormValue(formData, "name"),
    },
  });
  revalidatePath("/admin/orgs");
}

async function createTeamAction(formData: FormData) {
  "use server";

  await prisma.team.create({
    data: {
      organizationId: requiredFormValue(formData, "organizationId"),
      name: requiredFormValue(formData, "name"),
    },
  });
  revalidatePath("/admin/orgs");
}

async function createUserAction(formData: FormData) {
  "use server";

  const user = await prisma.user.upsert({
    where: { id: requiredFormValue(formData, "id") },
    update: {
      email: requiredFormValue(formData, "email"),
      name: requiredFormValue(formData, "name"),
    },
    create: {
      id: requiredFormValue(formData, "id"),
      email: requiredFormValue(formData, "email"),
      name: requiredFormValue(formData, "name"),
    },
  });

  const teamId = formValue(formData, "teamId");
  if (teamId) {
    await prisma.teamMembership.upsert({
      where: {
        teamId_userId: {
          teamId,
          userId: user.id,
        },
      },
      update: {
        role: formValue(formData, "role") || "member",
      },
      create: {
        teamId,
        userId: user.id,
        role: formValue(formData, "role") || "member",
      },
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
  });
  revalidatePath("/admin/orgs");
}

async function removeMembershipAction(formData: FormData) {
  "use server";

  await removeTeamMembership(requiredFormValue(formData, "membershipId"));
  revalidatePath("/admin/orgs");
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
    <div className="mt-6 overflow-hidden border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
      </div>
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            {columns.map((column) => (
              <th className="px-4 py-3 font-medium" key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.length === 0 ? (
            <tr>
              <td className="px-4 py-6 text-slate-500" colSpan={columns.length}>
                {emptyText}
              </td>
            </tr>
          ) : rows.map((row, rowIndex) => (
            <tr key={`${title}-${rowIndex}-${row[0]}`}>
              {row.map((cell, cellIndex) => (
                <td className="px-4 py-4 text-slate-600" key={`${columns[cellIndex]}-${cellIndex}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UsersTable({
  users,
}: {
  users: Array<{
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
  }>;
}) {
  return (
    <div className="mt-6 overflow-hidden border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold">Users</h2>
      </div>
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-4 py-3 font-medium">User</th>
            <th className="px-4 py-3 font-medium">Email</th>
            <th className="px-4 py-3 font-medium">Memberships</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {users.length === 0 ? (
            <tr>
              <td className="px-4 py-6 text-slate-500" colSpan={3}>
                No users created.
              </td>
            </tr>
          ) : users.map((user) => (
            <tr key={user.email}>
              <td className="px-4 py-4 text-slate-600">{user.name}</td>
              <td className="px-4 py-4 text-slate-600">{user.email}</td>
              <td className="px-4 py-4 text-slate-600">
                {user.memberships.length === 0 ? (
                  "No team"
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {user.memberships.map((membership) => (
                      <form
                        action={removeMembershipAction}
                        className="inline-flex items-center gap-2 rounded-md bg-slate-100 px-2 py-1"
                        key={membership.id}
                      >
                        <input name="membershipId" type="hidden" value={membership.id} />
                        <span>
                          {membership.team.organization.name} · {membership.team.name} · {membership.role}
                        </span>
                        <button
                          className="rounded px-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          type="submit"
                        >
                          Remove
                        </button>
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
  );
}

function OrganizationSelect({
  organizations,
}: {
  organizations: Array<{ id: string; name: string }>;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-slate-700">Organization</span>
      <select
        className="rounded-md border border-slate-200 px-3 py-2 text-sm"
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

function SubmitButton({
  children,
  disabled,
}: {
  children: string;
  disabled?: boolean;
}) {
  return (
    <button
      className="mt-4 rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
      disabled={disabled}
      type="submit"
    >
      {children}
    </button>
  );
}

function TextField({
  defaultValue,
  label,
  name,
  placeholder,
  required,
}: {
  defaultValue?: string;
  label: string;
  name: string;
  placeholder: string;
  required?: boolean;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      <input
        className="rounded-md border border-slate-200 px-3 py-2 text-sm"
        defaultValue={defaultValue}
        name={name}
        placeholder={placeholder}
        required={required}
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
