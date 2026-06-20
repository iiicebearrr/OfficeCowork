export type JsonObject = Record<string, unknown>;

export async function readJsonObject(request: Request): Promise<JsonObject | null> {
  try {
    const value = await request.json() as unknown;

    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }

    return value as JsonObject;
  } catch {
    return null;
  }
}

export function optionalTrimmedString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}
