import { describe, expect, it } from "vitest"
import { levenshtein, matchName, normalizeName } from "./name-match"

describe("name-match", () => {
  it("normalizes case, diacritics and punctuation", () => {
    expect(normalizeName("  Hospoda U Čápa! ")).toBe("hospoda u capa")
  })

  it("computes levenshtein distance", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3)
    expect(levenshtein("", "abc")).toBe(3)
  })

  it("matches known names ignoring diacritics and case", () => {
    expect(matchName("u capa", ["U Čápa", "Jiná"])).toEqual({ kind: "exact", name: "U Čápa" })
  })

  it("suggests a similar name for typos", () => {
    expect(matchName("U Capaa", ["U Čápa", "Jiná"])).toEqual({ kind: "similar", name: "U Čápa" })
  })

  it("reports new and empty names", () => {
    expect(matchName("Úplně nový podnik", ["U Čápa"])).toEqual({ kind: "new" })
    expect(matchName("   ", ["U Čápa"])).toEqual({ kind: "empty" })
  })
})
