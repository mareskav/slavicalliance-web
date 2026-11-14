// Helpers for the "existing / new / did you mean" hints next to the pub and league fields.

export const normalizeName = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

export const levenshtein = (a: string, b: string) => {
  if (a === b) return 0
  if (!a) return b.length
  if (!b) return a.length

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)

  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
    }
    previous = current
  }

  return previous[b.length]
}

export type NameMatch =
  | { kind: "empty" }
  | { kind: "exact"; name: string }
  | { kind: "similar"; name: string }
  | { kind: "new" }

// exact   - the typed name is already known (ignoring case, diacritics and punctuation); `name` is the canonical spelling.
// similar - not known, but a known name is a likely typo/variant of it.
// new     - nothing close; saving it creates a new name.
export const matchName = (input: string, known: string[]): NameMatch => {
  const key = normalizeName(input)
  if (!key) return { kind: "empty" }

  const exact = known.find((name) => normalizeName(name) === key)
  if (exact) return { kind: "exact", name: exact }

  let best: { name: string; distance: number } | null = null
  const maxDistance = key.length <= 4 ? 1 : key.length <= 8 ? 2 : 3

  for (const name of known) {
    const candidate = normalizeName(name)
    if (!candidate) continue
    const distance = levenshtein(key, candidate)
    const contains = key.length >= 4 && (candidate.includes(key) || key.includes(candidate))
    if (distance <= maxDistance || contains) {
      const score = contains ? Math.min(distance, maxDistance) : distance
      if (!best || score < best.distance) best = { name, distance: score }
    }
  }

  return best ? { kind: "similar", name: best.name } : { kind: "new" }
}
