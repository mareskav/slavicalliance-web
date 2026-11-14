import { describe, expect, it } from "vitest"
import { pubKeySql, scrapedTwinExistsSql } from "./manual-dedup"

describe("manual-dedup SQL", () => {
  it("strips the weekday suffix and lowercases the pub", () => {
    const sql = pubKeySql("m.pub")
    expect(sql).toContain("regexp_replace(trim(m.pub)")
    expect(sql).toContain("PO|ÚT|ST|ČT|PÁ|SO|NE")
    expect(sql).toContain("lower(")
  })

  it("matches a scraped twin on team, date and pub, and only reads quiz_results", () => {
    const sql = scrapedTwinExistsSql("m")
    expect(sql).toContain("from public.quiz_results scraped")
    expect(sql).toContain("scraped.team_name = m.team_name")
    expect(sql).toContain("scraped.team_id is not distinct from m.team_id")
    expect(sql).toContain("scraped.quiz_date::date = m.quiz_date::date")
    expect(sql).toContain("m.pub is null")
    expect(sql).not.toMatch(/\b(insert|update|delete)\b/i)
  })
})
