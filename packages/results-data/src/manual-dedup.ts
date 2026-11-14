// A manual result is a stop-gap for a quiz the scraper has not (yet) downloaded.
// When the scraper later downloads the same quiz, the scraped row wins and the
// manual one is hidden - never deleted, never merged - so a result is not counted
// twice and the scraper-owned table is never touched.
//
// "Same quiz" = same team (id and name), same date, and either side has no pub
// or the pubs match once the weekday suffix the scraper appends ("Pub ČT") is
// stripped. Kept as SQL strings so the read queries, the admin list and the
// write responses all use one definition.

export const pubKeySql = (column: string) =>
  `lower(trim(regexp_replace(trim(${column}), '[[:space:]]+(PO|ÚT|ST|ČT|PÁ|SO|NE)$', '')))`

// `manual` is the SQL name of the manual row (alias or qualified table name).
export const scrapedTwinExistsSql = (manual: string) => `
  exists (
    select 1
    from public.quiz_results scraped
    where scraped.team_name = ${manual}.team_name
      and scraped.team_id is not distinct from ${manual}.team_id
      and scraped.quiz_date::date = ${manual}.quiz_date::date
      and (
        ${manual}.pub is null
        or scraped.pub is null
        or ${pubKeySql("scraped.pub")} = ${pubKeySql(`${manual}.pub`)}
      )
  )`
