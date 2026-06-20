import { describe, expect, it } from "vitest";

import { formatTimestamp } from "@/src/lib/ui/date-format";

describe("formatTimestamp", () => {
  it("formats timestamps without depending on the browser locale or runtime timezone", () => {
    expect(formatTimestamp("2026-06-20T02:30:00.000Z")).toBe("2026-06-20 02:30 UTC");
  });

  it("returns a stable fallback for invalid dates", () => {
    expect(formatTimestamp("not-a-date")).toBe("Invalid date");
  });
});
