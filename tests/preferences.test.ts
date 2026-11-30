import { describe, expect, it } from "@jest/globals";

import { DEFAULT_PREFERENCES, isDefaultPreferences, mergePreferences } from "@/lib/preferences";

describe("mergePreferences", () => {
  it("falls back to defaults for missing or malformed data", () => {
    expect(mergePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(mergePreferences("nope")).toEqual(DEFAULT_PREFERENCES);
    expect(mergePreferences({ showLifetime: "no", documentLead: "whenever" })).toEqual(DEFAULT_PREFERENCES);
  });

  it("defaults Add fuel to amount and keeps a valid choice", () => {
    expect(mergePreferences(null).fillEntry).toBe("amount");
    expect(mergePreferences({ fillEntry: "litres" }).fillEntry).toBe("litres");
    expect(mergePreferences({ fillEntry: "gallons" }).fillEntry).toBe("amount");
  });

  it("keeps valid choices and ignores unknown keys", () => {
    expect(mergePreferences({ showLifetime: false, documentLead: "late", extra: 1 })).toEqual({
      ...DEFAULT_PREFERENCES,
      showLifetime: false,
      documentLead: "late",
    });
  });
});

describe("isDefaultPreferences", () => {
  it("tells defaults from changed settings", () => {
    expect(isDefaultPreferences(DEFAULT_PREFERENCES)).toBe(true);
    expect(isDefaultPreferences({ ...DEFAULT_PREFERENCES, showLifetime: false })).toBe(false);
    expect(isDefaultPreferences({ ...DEFAULT_PREFERENCES, documentLead: "early" })).toBe(false);
    expect(isDefaultPreferences({ ...DEFAULT_PREFERENCES, fillEntry: "litres" })).toBe(false);
  });
});
