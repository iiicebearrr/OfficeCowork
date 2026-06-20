import { revalidatePath } from "next/cache";

import {
  createAgent,
  createAgentProvider,
  DEFAULT_AGENT_SYSTEM_PROMPT,
  listAgentConfiguration,
} from "@/src/lib/agent/config-service";
import { getDevUserId } from "@/src/lib/auth/dev-session";

export const dynamic = "force-dynamic";

const organizationId = process.env.DEV_ORG_ID ?? "dev-org";

export default async function AgentsAdminPage() {
  const userId = await getDevUserId();
  const { providers, agents } = await listAgentConfiguration(organizationId);

  return (
    <main className="min-h-screen bg-[#f4f6f8] p-8 text-slate-950">
      <section className="mx-auto max-w-6xl">
        <div className="border-b border-slate-200 pb-6">
          <h1 className="text-2xl font-semibold">Agent Providers</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Configure real OpenAI-compatible providers and attach enabled agents to document editing workflows.
          </p>
          <p className="mt-3 text-xs text-slate-500">Admin context: {userId}</p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
          <form
            action={createProviderAction}
            className="border border-slate-200 bg-white p-5"
          >
            <h2 className="text-sm font-semibold">New Provider</h2>
            <div className="mt-4 grid gap-3">
              <TextField label="Name" name="name" placeholder="Primary LLM" required />
              <TextField
                defaultValue="https://api.openai.com/v1"
                label="Base URL"
                name="baseUrl"
                placeholder="https://api.openai.com/v1"
                required
              />
              <TextField label="Model" name="model" placeholder="gpt-4.1" required />
              <TextField
                defaultValue="OPENAI_API_KEY"
                label="Secret env var"
                name="secretRef"
                placeholder="OPENAI_API_KEY"
                required
              />
              <input name="type" type="hidden" value="openai_compatible" />
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  className="size-4 rounded border-slate-300"
                  defaultChecked
                  name="enabled"
                  type="checkbox"
                  value="true"
                />
                Enabled
              </label>
            </div>
            <button
              className="mt-4 rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              type="submit"
            >
              Create provider
            </button>
          </form>

          <form
            action={createAgentAction}
            className="border border-slate-200 bg-white p-5"
          >
            <h2 className="text-sm font-semibold">New Agent</h2>
            <div className="mt-4 grid gap-3">
              <label className="grid gap-1 text-sm">
                <span className="font-medium text-slate-700">Provider</span>
                <select
                  className="rounded-md border border-slate-200 px-3 py-2 text-sm"
                  disabled={providers.length === 0}
                  name="providerId"
                  required
                >
                  {providers.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.name} · {provider.model}
                    </option>
                  ))}
                </select>
              </label>
              <TextField label="Name" name="name" placeholder="Policy Editor" required />
              <TextField
                label="Purpose"
                name="purpose"
                placeholder="Section edit suggestions"
                required
              />
              <label className="grid gap-1 text-sm">
                <span className="font-medium text-slate-700">System Prompt</span>
                <textarea
                  className="min-h-28 rounded-md border border-slate-200 px-3 py-2 text-sm"
                  defaultValue={DEFAULT_AGENT_SYSTEM_PROMPT}
                  name="systemPrompt"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  className="size-4 rounded border-slate-300"
                  defaultChecked
                  name="enabled"
                  type="checkbox"
                  value="true"
                />
                Enabled
              </label>
            </div>
            <button
              className="mt-4 rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={providers.length === 0}
              type="submit"
            >
              Create agent
            </button>
          </form>
        </div>

        <div className="mt-6 overflow-hidden border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Provider</th>
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 font-medium">Secret</th>
                <th className="px-4 py-3 font-medium">Agents</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {providers.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={5}>
                    No providers configured. Add an OpenAI-compatible provider to enable Agent editing.
                  </td>
                </tr>
              ) : providers.map((provider) => (
                <tr key={provider.id}>
                  <td className="px-4 py-4 font-medium">{provider.name}</td>
                  <td className="px-4 py-4 text-slate-600">{provider.model}</td>
                  <td className="px-4 py-4 text-slate-600">{provider.secretRef}</td>
                  <td className="px-4 py-4 text-slate-600">{provider.agents.length}</td>
                  <td className="px-4 py-4 text-slate-600">
                    {provider.enabled ? "Enabled" : "Disabled"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 overflow-hidden border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Agent</th>
                <th className="px-4 py-3 font-medium">Purpose</th>
                <th className="px-4 py-3 font-medium">Provider</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {agents.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-slate-500" colSpan={4}>
                    No agents configured. Create an agent after adding a provider.
                  </td>
                </tr>
              ) : agents.map((agent) => (
                <tr key={agent.id}>
                  <td className="px-4 py-4 font-medium">{agent.name}</td>
                  <td className="px-4 py-4 text-slate-600">{agent.purpose}</td>
                  <td className="px-4 py-4 text-slate-600">
                    {agent.provider.name} · {agent.provider.model}
                  </td>
                  <td className="px-4 py-4 text-slate-600">
                    {agent.enabled && agent.provider.enabled ? "Enabled" : "Disabled"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

async function createProviderAction(formData: FormData) {
  "use server";

  await createAgentProvider({
    organizationId,
    name: requiredFormValue(formData, "name"),
    type: requiredFormValue(formData, "type"),
    baseUrl: requiredFormValue(formData, "baseUrl"),
    model: requiredFormValue(formData, "model"),
    secretRef: requiredFormValue(formData, "secretRef"),
    enabled: formData.get("enabled") === "true",
  });
  revalidatePath("/admin/agents");
}

async function createAgentAction(formData: FormData) {
  "use server";

  await createAgent({
    organizationId,
    providerId: requiredFormValue(formData, "providerId"),
    name: requiredFormValue(formData, "name"),
    purpose: requiredFormValue(formData, "purpose"),
    systemPrompt: formValue(formData, "systemPrompt"),
    enabled: formData.get("enabled") === "true",
  });
  revalidatePath("/admin/agents");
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
