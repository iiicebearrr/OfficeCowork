import { getDevUserId } from "@/src/lib/auth/dev-session";

export default async function AgentsAdminPage() {
  const userId = await getDevUserId();

  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Agent Providers</h1>
      <p className="mt-2 text-sm text-slate-600">
        Configure providers, models, prompts, and section patch permissions.
      </p>
      <p className="mt-4 text-sm text-slate-500">
        MVP admin context: dev session user {userId}. Replace this with an admin
        authorization policy when production auth is wired.
      </p>
    </main>
  );
}
