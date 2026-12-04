"use client"

import { markResultsFresh } from "@/lib/results-freshness"
import { FormEvent, useEffect, useState } from "react"
import { matchName } from "./name-match"

type ManualResult = {
  id: string
  teamId: number | null
  teamName: string
  quizDate: string
  orderInQuiz: number | null
  points: number | null
  doplnovacek: number | null
  clenu: number | null
  maxBodyVKole: number | null
  tip56Question: boolean
  pub: string | null
  leagueName: string | null
  supersededByScraped: boolean
  note: string | null
  status: "approved" | "rejected"
  submittedBy: string
  submittedAt: string
  updatedAt: string
}

type TeamOption = {
  teamId: number | null
  name: string
}

const DEFAULT_TEAM_NAME = "Slavic Alliance"

// Sentinel select value for "this team isn't in the list, let me type a name".
const CUSTOM_TEAM_VALUE = "__custom__"
const ALL_TEAMS_VALUE = "__all__"

// The team <select>'s value has to carry both the id and the name together:
// the same team_id can be reused under a different name over time (and vice
// versa), so neither field alone safely identifies a choice.
const encodeTeamOption = (team: TeamOption) => JSON.stringify(team)

const decodeTeamOption = (value: string): TeamOption | null => {
  try {
    const parsed = JSON.parse(value)
    if (typeof parsed === "object" && parsed !== null && typeof parsed.name === "string") {
      return { teamId: typeof parsed.teamId === "number" ? parsed.teamId : null, name: parsed.name }
    }
    return null
  } catch {
    return null
  }
}

// If the team a result is actually stored under isn't (or is no longer) in
// the fetched teams list, inject it as a synthetic option so editing that
// row doesn't silently reassign it to a different team.
const buildEditTeamOptions = (teams: TeamOption[], current: TeamOption): TeamOption[] => {
  const currentEncoded = encodeTeamOption(current)
  const hasCurrent = teams.some((team) => encodeTeamOption(team) === currentEncoded)
  return hasCurrent ? teams : [current, ...teams]
}

type FormState = {
  teamSelection: string
  customTeamName: string
  quizDate: string
  orderInQuiz: string
  points: string
  doplnovacek: string
  clenu: string
  maxBodyVKole: string
  tip56Question: boolean
  pub: string
  leagueName: string
  note: string
}

const buildDefaultForm = (teams: TeamOption[]): FormState => {
  const defaultTeam = teams.find((team) => team.name === DEFAULT_TEAM_NAME)

  return {
    teamSelection: defaultTeam ? encodeTeamOption(defaultTeam) : "",
    customTeamName: "",
    quizDate: "",
    orderInQuiz: "",
    points: "",
    doplnovacek: "",
    clenu: "",
    maxBodyVKole: "",
    tip56Question: false,
    pub: "",
    leagueName: "",
    note: ""
  }
}

// Resolves the team actually selected: either a known team from the list, or
// a freshly typed ad-hoc name (teamId: null) when the custom option is chosen.
const resolveSelectedTeam = (form: FormState): TeamOption | null => {
  if (form.teamSelection === CUSTOM_TEAM_VALUE) {
    const name = form.customTeamName.trim()
    return name ? { teamId: null, name } : null
  }
  return decodeTeamOption(form.teamSelection)
}

// Mobile keyboards in the Czech locale type "46,5"; Number() would turn that into NaN (saved as null).
const parseOptionalNumber = (value: string): number | null => {
  const trimmed = value.trim().replace(",", ".")
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : Number.NaN
}

const formatDate = (iso: string) => {
  try {
    return new Date(iso).toLocaleDateString("cs-CZ")
  } catch {
    return iso
  }
}

// The API returns quizDate as a UTC-midnight ISO string derived from a DB
// date column, so slicing it directly can land on the previous day once
// converted to the browser's local timezone. Read it back through the same
// local-time components formatDate() displays, to keep the edit form in sync.
const toLocalIsoDate = (iso: string) => {
  const date = new Date(iso)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true
}

const PencilIcon = () => (
  <svg {...iconProps}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
)

const TrashIcon = () => (
  <svg {...iconProps}>
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M19 6l-1 14H6L5 6" />
    <path d="M10 11v6M14 11v6" />
  </svg>
)

const CheckIcon = () => (
  <svg {...iconProps}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
)

const CloseIcon = () => (
  <svg {...iconProps}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
)

const SupersededBadge = () => (
  <span
    title="Stejný kvíz už je stažený automaticky, na stránce týmu se zobrazuje jen ten."
    className="mt-1 inline-block rounded border border-amber-300/30 bg-amber-500/10 px-1.5 py-0.5 text-xs text-amber-100"
  >
    už staženo automaticky
  </span>
)

const inputClass =
  "h-10 w-full min-w-0 rounded-md border border-white/14 bg-white px-3 text-slate-950 outline-none ring-sky-300/40 focus:ring-4"

// Shows whether a typed name already exists, is new, or looks like a typo of a known one.
const NameHint = ({
  value,
  known,
  noun,
  onPick
}: {
  value: string
  known: string[]
  noun: string
  onPick: (name: string) => void
}) => {
  const match = matchName(value, known)

  if (match.kind === "empty") return null

  if (match.kind === "exact") {
    return <span className="text-xs text-emerald-200/80">✓ už existuje ({noun})</span>
  }

  if (match.kind === "similar") {
    return (
      <span className="text-xs text-amber-200">
        Myslel jsi{" "}
        <button
          type="button"
          onClick={() => onPick(match.name)}
          className="font-semibold underline"
        >
          {match.name}
        </button>
        ? Jinak se uloží jako nové.
      </span>
    )
  }

  return (
    <span className="text-xs text-sky-200/80">+ nový název ({noun}) — vytvoří se po uložení</span>
  )
}

// One field layout for both the "new result" form and inline editing, so the two stay identical.
// Two columns on mobile (date | order, points | doplňovačky), four from `sm` up.
const ResultFormFields = ({
  form,
  setForm,
  teamOptions,
  pubNames,
  leagueNames
}: {
  form: FormState
  setForm: (updater: (prev: FormState) => FormState) => void
  teamOptions: TeamOption[]
  pubNames: string[]
  leagueNames: string[]
}) => {
  const labelClass = "flex min-w-0 flex-col gap-1 text-sm text-white/72"
  const update = (key: keyof FormState) => (event: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }))

  return (
    <>
      <label className={`${labelClass} col-span-2`}>
        Tým *
        <select
          value={form.teamSelection}
          onChange={update("teamSelection")}
          className={inputClass}
          required
        >
          <option value="" disabled>
            Vyberte tým
          </option>
          {teamOptions.map((team) => (
            <option key={encodeTeamOption(team)} value={encodeTeamOption(team)}>
              {team.name}
            </option>
          ))}
          <option value={CUSTOM_TEAM_VALUE}>Jiný tým (nový název)…</option>
        </select>
      </label>

      {form.teamSelection === CUSTOM_TEAM_VALUE ? (
        <label className={`${labelClass} col-span-2`}>
          Název nového týmu *
          <input
            type="text"
            value={form.customTeamName}
            onChange={update("customTeamName")}
            placeholder="Zadej název týmu"
            className={inputClass}
            required
          />
          <NameHint
            value={form.customTeamName}
            known={teamOptions.map((team) => team.name)}
            noun="tým"
            onPick={(name) => setForm((prev) => ({ ...prev, customTeamName: name }))}
          />
        </label>
      ) : null}

      <label className={labelClass}>
        Datum kvízu *
        <input
          type="date"
          value={form.quizDate}
          onChange={update("quizDate")}
          className={inputClass}
          required
        />
      </label>

      <label className={labelClass}>
        Pořadí
        <input
          type="text"
          inputMode="numeric"
          placeholder="např. 2"
          value={form.orderInQuiz}
          onChange={update("orderInQuiz")}
          className={inputClass}
        />
      </label>

      <label className={labelClass}>
        Body
        <input
          type="text"
          inputMode="decimal"
          value={form.points}
          onChange={update("points")}
          className={inputClass}
        />
      </label>

      <label className={labelClass}>
        Doplňovačky
        <input
          type="text"
          inputMode="decimal"
          value={form.doplnovacek}
          onChange={update("doplnovacek")}
          className={inputClass}
        />
      </label>

      <label className={labelClass}>
        Max v kole
        <input
          type="text"
          inputMode="decimal"
          value={form.maxBodyVKole}
          onChange={update("maxBodyVKole")}
          className={inputClass}
        />
      </label>

      <label className={labelClass}>
        Členů v týmu
        <input
          type="text"
          inputMode="numeric"
          value={form.clenu}
          onChange={update("clenu")}
          className={inputClass}
        />
      </label>

      <label className="col-span-2 flex h-10 items-center gap-2 self-end text-sm text-white/72 sm:col-span-1">
        <input
          type="checkbox"
          checked={form.tip56Question}
          onChange={(event) =>
            setForm((prev) => ({ ...prev, tip56Question: event.target.checked }))
          }
          className="h-5 w-5 accent-sky-300"
        />
        56. otázka
      </label>

      <label className={`${labelClass} col-span-2 sm:col-span-2`}>
        Hospoda
        <input
          type="text"
          list="pub-names-list"
          value={form.pub}
          onChange={update("pub")}
          className={inputClass}
        />
        <NameHint
          value={form.pub}
          known={pubNames}
          noun="hospoda"
          onPick={(name) => setForm((prev) => ({ ...prev, pub: name }))}
        />
      </label>

      <label className={`${labelClass} col-span-2 sm:col-span-2`}>
        Liga / speciál
        <input
          type="text"
          list="league-names-list"
          value={form.leagueName}
          onChange={update("leagueName")}
          placeholder="např. Hospodský kvíz, vlastní speciál…"
          maxLength={120}
          className={inputClass}
        />
        <NameHint
          value={form.leagueName}
          known={leagueNames}
          noun="liga / speciál"
          onPick={(name) => setForm((prev) => ({ ...prev, leagueName: name }))}
        />
      </label>

      <label className={`${labelClass} col-span-2 sm:col-span-4`}>
        Poznámka
        <textarea
          value={form.note}
          onChange={update("note")}
          rows={2}
          className="w-full rounded-md border border-white/14 bg-white px-3 py-2 text-slate-950 outline-none ring-sky-300/40 focus:ring-4"
        />
      </label>
    </>
  )
}

const ManualResultsPanel = () => {
  const [results, setResults] = useState<ManualResult[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<FormState>(buildDefaultForm([]))
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [pubNames, setPubNames] = useState<string[]>([])
  const [leagueNames, setLeagueNames] = useState<string[]>([])
  const [notice, setNotice] = useState("")
  const [teams, setTeams] = useState<TeamOption[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<FormState>(buildDefaultForm([]))
  const [savingEdit, setSavingEdit] = useState(false)
  const [teamFilter, setTeamFilter] = useState(DEFAULT_TEAM_NAME)

  const loadResults = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/manual-results", { cache: "no-store" })

      if (!response.ok) {
        const payload = await response.json().catch(() => null)
        throw new Error(payload?.error || "Výsledky se nepodařilo načíst.")
      }

      const payload = await response.json()
      setResults(payload.results ?? [])
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : "Výsledky se nepodařilo načíst.")
    } finally {
      setLoading(false)
    }
  }

  const loadPubNames = async () => {
    try {
      const response = await fetch("/api/admin/pub-names", { cache: "no-store" })
      if (!response.ok) return
      const payload = await response.json()
      setPubNames(payload.pubNames ?? [])
    } catch {
      // Non-critical: the datalist just stays empty and the field still accepts free text.
    }
  }

  const loadLeagueNames = async () => {
    try {
      const response = await fetch("/api/admin/league-names", { cache: "no-store" })
      if (!response.ok) return
      const payload = await response.json()
      setLeagueNames(payload.leagueNames ?? [])
    } catch {
      // Non-critical: the field still accepts free text.
    }
  }

  const loadTeams = async () => {
    try {
      const response = await fetch("/api/admin/teams", { cache: "no-store" })
      if (!response.ok) return
      const payload = await response.json()
      const loadedTeams: TeamOption[] = payload.teams ?? []
      setTeams(loadedTeams)
      setForm((prev) => (prev.teamSelection ? prev : buildDefaultForm(loadedTeams)))
    } catch {
      // Non-critical: the select just stays empty (plus whatever default form already had).
    }
  }

  useEffect(() => {
    // One load on mount; the loaders are also reused by the buttons.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadResults()
    loadPubNames()
    loadLeagueNames()
    loadTeams()
  }, [])

  const savedNotice = (saved: ManualResult | undefined) =>
    saved?.supersededByScraped
      ? "Uloženo. Tenhle kvíz už je ale stažený automaticky, takže se na stránce týmu zobrazí jen automatický záznam."
      : "Uloženo."

  // New pub / league names become suggestions immediately, without refetching from Neon.
  const rememberNames = (pub: string, leagueName: string) => {
    const add = (list: string[], value: string) => {
      const trimmed = value.trim().replace(/\s+/g, " ")
      return trimmed && !list.includes(trimmed)
        ? [...list, trimmed].sort((a, b) => a.localeCompare(b, "cs"))
        : list
    }
    setPubNames((prev) => add(prev, pub))
    setLeagueNames((prev) => add(prev, leagueName))
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError("")
    setNotice("")

    const selectedTeam = resolveSelectedTeam(form)
    if (!selectedTeam) {
      setError(form.teamSelection === CUSTOM_TEAM_VALUE ? "Zadejte název týmu." : "Vyberte tým.")
      return
    }

    if (
      [form.orderInQuiz, form.points, form.doplnovacek, form.clenu, form.maxBodyVKole].some(
        (value) => Number.isNaN(parseOptionalNumber(value))
      )
    ) {
      setError("Pořadí, body, doplňovačky, max a počet členů musí být číslo.")
      return
    }

    setSubmitting(true)

    try {
      const response = await fetch("/api/admin/manual-results", {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamName: selectedTeam.name,
          teamId: selectedTeam.teamId,
          quizDate: form.quizDate,
          orderInQuiz: parseOptionalNumber(form.orderInQuiz),
          points: parseOptionalNumber(form.points),
          doplnovacek: parseOptionalNumber(form.doplnovacek),
          clenu: parseOptionalNumber(form.clenu),
          maxBodyVKole: parseOptionalNumber(form.maxBodyVKole),
          tip56Question: form.tip56Question,
          pub: form.pub.trim() ? form.pub.trim() : null,
          leagueName: form.leagueName.trim() ? form.leagueName.trim() : null,
          note: form.note.trim() ? form.note.trim() : null
        })
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => null)
        throw new Error(payload?.error || `Uložení se nezdařilo (HTTP ${response.status}).`)
      }

      markResultsFresh()

      const payload = await response.json().catch(() => null)
      setNotice(savedNotice(payload?.result))
      rememberNames(form.pub, form.leagueName)

      setForm(buildDefaultForm(teams))
      await loadResults()
    } catch (submitError: unknown) {
      setError(submitError instanceof Error ? submitError.message : "Uložení se nezdařilo.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleReject = async (id: string, teamName: string) => {
    const confirmed = window.confirm(
      `Opravdu chceš smazat výsledek týmu „${teamName}“? Tuto akci nelze v administraci vrátit zpět.`
    )
    if (!confirmed) return

    setError("")
    setRejectingId(id)

    try {
      const response = await fetch("/api/admin/manual-results", {
        method: "PATCH",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "reject" })
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => null)
        throw new Error(payload?.error || `Zrušení se nezdařilo (HTTP ${response.status}).`)
      }

      markResultsFresh()

      await loadResults()
    } catch (rejectError: unknown) {
      setError(rejectError instanceof Error ? rejectError.message : "Zrušení se nezdařilo.")
    } finally {
      setRejectingId(null)
    }
  }

  const startEdit = (result: ManualResult) => {
    if (editingId !== null && editingId !== result.id) {
      const confirmed = window.confirm(
        "Rozpracovaná úprava jiného řádku ještě není uložená. Opravdu ji chceš zahodit a upravit tento řádek?"
      )
      if (!confirmed) return
    }

    setError("")
    setEditingId(result.id)
    setEditForm({
      teamSelection: encodeTeamOption({ teamId: result.teamId, name: result.teamName }),
      customTeamName: "",
      quizDate: toLocalIsoDate(result.quizDate),
      orderInQuiz: result.orderInQuiz !== null ? String(result.orderInQuiz) : "",
      points: result.points !== null ? String(result.points) : "",
      doplnovacek: result.doplnovacek !== null ? String(result.doplnovacek) : "",
      clenu: result.clenu !== null ? String(result.clenu) : "",
      maxBodyVKole: result.maxBodyVKole !== null ? String(result.maxBodyVKole) : "",
      tip56Question: result.tip56Question,
      pub: result.pub ?? "",
      leagueName: result.leagueName ?? "",
      note: result.note ?? ""
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditForm(buildDefaultForm(teams))
  }

  const handleSaveEdit = async (id: string) => {
    setError("")

    const selectedTeam = resolveSelectedTeam(editForm)
    if (!selectedTeam) {
      setError(
        editForm.teamSelection === CUSTOM_TEAM_VALUE ? "Zadejte název týmu." : "Vyberte tým."
      )
      return
    }

    if (
      [
        editForm.orderInQuiz,
        editForm.points,
        editForm.doplnovacek,
        editForm.clenu,
        editForm.maxBodyVKole
      ].some((value) => Number.isNaN(parseOptionalNumber(value)))
    ) {
      setError("Pořadí, body a doplňovačky musí být číslo.")
      return
    }

    setSavingEdit(true)

    try {
      const response = await fetch("/api/admin/manual-results", {
        method: "PATCH",
        signal: AbortSignal.timeout(30000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          teamName: selectedTeam.name,
          teamId: selectedTeam.teamId,
          quizDate: editForm.quizDate,
          orderInQuiz: parseOptionalNumber(editForm.orderInQuiz),
          points: parseOptionalNumber(editForm.points),
          doplnovacek: parseOptionalNumber(editForm.doplnovacek),
          clenu: parseOptionalNumber(editForm.clenu),
          maxBodyVKole: parseOptionalNumber(editForm.maxBodyVKole),
          tip56Question: editForm.tip56Question,
          pub: editForm.pub.trim() ? editForm.pub.trim() : null,
          leagueName: editForm.leagueName.trim() ? editForm.leagueName.trim() : null,
          note: editForm.note.trim() ? editForm.note.trim() : null
        })
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => null)
        throw new Error(payload?.error || `Uložení se nezdařilo (HTTP ${response.status}).`)
      }

      markResultsFresh()

      // Show the saved row right away from the PATCH response; the (slow, Neon-backed)
      // list reload runs in the background so the button doesn't hang on "Ukládám...".
      const payload = await response.json().catch(() => null)
      if (payload?.result) {
        setResults((prev) => prev.map((row) => (row.id === id ? payload.result : row)))
        setNotice(savedNotice(payload.result))
      }
      rememberNames(editForm.pub, editForm.leagueName)

      cancelEdit()
      setSavingEdit(false)
      void loadResults()
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "Uložení se nezdařilo.")
    } finally {
      setSavingEdit(false)
    }
  }

  const activeResults = results.filter((result) => result.status !== "rejected")
  const filterTeamNames = Array.from(
    new Set([DEFAULT_TEAM_NAME, ...activeResults.map((result) => result.teamName)])
  ).sort((a, b) =>
    a === DEFAULT_TEAM_NAME ? -1 : b === DEFAULT_TEAM_NAME ? 1 : a.localeCompare(b, "cs")
  )
  const showTeamColumn = teamFilter === ALL_TEAMS_VALUE
  const visibleResults = showTeamColumn
    ? activeResults
    : activeResults.filter((result) => result.teamName === teamFilter)

  const handleTeamFilterChange = (value: string) => {
    setTeamFilter(value)
    // Keep the "new result" form on the team being browsed, so adding rows for it needs no extra clicks.
    const team = teams.find((option) => option.name === value)
    if (team && !editingId) setForm((prev) => ({ ...prev, teamSelection: encodeTeamOption(team) }))
  }

  const renderEditFields = (result: ManualResult) => (
    <ResultFormFields
      form={editForm}
      setForm={setEditForm}
      teamOptions={buildEditTeamOptions(teams, { teamId: result.teamId, name: result.teamName })}
      pubNames={pubNames}
      leagueNames={leagueNames}
    />
  )

  const renderEditActions = (result: ManualResult) => (
    <div className="col-span-full flex gap-2 sm:justify-end">
      <button
        type="button"
        onClick={() => handleSaveEdit(result.id)}
        disabled={savingEdit}
        aria-label="Uložit"
        title="Uložit"
        className="flex h-10 flex-1 items-center justify-center gap-2 rounded-md border border-sky-300/24 px-4 text-sm font-semibold text-sky-200 hover:bg-sky-500/10 disabled:cursor-wait disabled:opacity-70 sm:flex-none"
      >
        <CheckIcon />
        {savingEdit ? "Ukládám..." : "Uložit"}
      </button>
      <button
        type="button"
        onClick={cancelEdit}
        disabled={savingEdit}
        aria-label="Zrušit úpravy"
        title="Zrušit úpravy"
        className="flex h-10 w-12 items-center justify-center rounded-md border border-white/24 text-white/72 hover:bg-white/10 disabled:cursor-wait disabled:opacity-70"
      >
        <CloseIcon />
      </button>
    </div>
  )

  const renderRowButtons = (result: ManualResult) => (
    <>
      <button
        type="button"
        onClick={() => startEdit(result)}
        aria-label={`Upravit výsledek ${result.teamName}`}
        title="Upravit"
        className="flex h-8 w-8 items-center justify-center rounded-md sm:h-10 sm:w-10 border border-white/24 text-white/72 hover:bg-white/10"
      >
        <PencilIcon />
      </button>
      <button
        type="button"
        onClick={() => handleReject(result.id, result.teamName)}
        disabled={rejectingId === result.id}
        aria-label={`Vymazat výsledek ${result.teamName}`}
        title="Vymazat"
        className="flex h-8 w-8 items-center justify-center rounded-md sm:h-10 sm:w-10 border border-red-300/24 text-red-200 hover:bg-red-500/10 disabled:cursor-wait disabled:opacity-70"
      >
        {rejectingId === result.id ? "…" : <TrashIcon />}
      </button>
    </>
  )

  return (
    <section className="mt-4 flex flex-col gap-5">
      {error ? (
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 rounded-md border border-red-300/30 bg-red-950/95 px-3 py-2 text-sm text-red-200 shadow-lg">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Zavřít"
            className="shrink-0 rounded-md px-1 text-red-200/70 hover:text-red-100"
          >
            ✕
          </button>
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-start justify-between gap-3 rounded-md border border-emerald-300/30 bg-emerald-950/80 px-3 py-2 text-sm text-emerald-100">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Zavřít"
            className="shrink-0 px-1 text-emerald-100/70 hover:text-emerald-50"
          >
            ✕
          </button>
        </div>
      ) : null}

      <p className="rounded-md border border-amber-300/24 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
        Ručně zadaný výsledek se hned zobrazí na stránce Slavic Alliance (či zvoleného týmu) s
        ostatními výsledky. Do žebříčků lig (Praha finále, dlouhodobé i speciální ligy) se ale ZATÍM
        nezapočítává — historicky zatím neumíme dopočítat, do které ligy a kola by patřil, proto je
        vidět jen u konkrétního týmu. Pokud se stejný kvíz později stáhne automaticky, zobrazí se
        jen automatický záznam (ručně zadaný zůstane uložený, jen skrytý).
      </p>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-2 gap-3 rounded-md border border-white/12 bg-white/[0.04] p-4 sm:grid-cols-4"
      >
        <h2 className="col-span-full text-base font-semibold text-white">Nový výsledek</h2>

        <ResultFormFields
          form={form}
          setForm={setForm}
          teamOptions={teams}
          pubNames={pubNames}
          leagueNames={leagueNames}
        />

        <datalist id="pub-names-list">
          {pubNames.map((pubName) => (
            <option key={pubName} value={pubName} />
          ))}
        </datalist>
        <datalist id="league-names-list">
          {leagueNames.map((leagueName) => (
            <option key={leagueName} value={leagueName} />
          ))}
        </datalist>

        <button
          type="submit"
          disabled={submitting}
          className="col-span-full h-10 rounded-md bg-sky-200 px-5 text-sm font-semibold text-slate-950 hover:bg-white disabled:cursor-wait disabled:opacity-70 sm:justify-self-start"
        >
          {submitting ? "Ukládám..." : "Přidat výsledek"}
        </button>
      </form>

      <div className="rounded-md border border-white/12 bg-[#05070c]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 p-4">
          <h2 className="text-base font-semibold text-white">Zadané výsledky</h2>
          <label className="flex items-center gap-2 text-sm text-white/72">
            Tým
            <select
              value={teamFilter}
              onChange={(event) => handleTeamFilterChange(event.target.value)}
              className="h-9 min-w-0 rounded-md border border-white/14 bg-white px-2 text-slate-950 outline-none ring-sky-300/40 focus:ring-4"
            >
              {filterTeamNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              <option value={ALL_TEAMS_VALUE}>Všechny týmy</option>
            </select>
          </label>
        </div>

        {loading && results.length === 0 ? (
          <p className="p-4 text-sm text-white/58">Načítání...</p>
        ) : visibleResults.length === 0 ? (
          <p className="p-4 text-sm text-white/58">
            Pro tento tým zatím nejsou žádné ručně zadané výsledky.
          </p>
        ) : (
          <>
            {/* Card layout avoids sideways-scrolling a wide table on narrow screens. */}
            <div className="flex flex-col gap-3 p-3 sm:hidden">
              {visibleResults.map((result) =>
                editingId === result.id ? (
                  <div
                    key={result.id}
                    className="grid grid-cols-2 gap-3 rounded-md border border-white/14 bg-white/[0.04] p-3"
                  >
                    {renderEditFields(result)}
                    {renderEditActions(result)}
                  </div>
                ) : (
                  <div
                    key={result.id}
                    className="rounded-md border border-white/12 bg-white/[0.02]"
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-white/8 px-3 py-2.5">
                      <div className="min-w-0">
                        {showTeamColumn ? (
                          <div className="truncate text-sm font-semibold text-white/72">
                            {result.teamName}
                          </div>
                        ) : null}
                        <div className="text-lg font-bold leading-6 text-white">
                          {formatDate(result.quizDate)}
                        </div>
                        <div className="truncate text-sm text-white/58">{result.pub ?? "-"}</div>
                        {result.leagueName ? (
                          <div className="truncate text-sm text-sky-200/80">
                            {result.leagueName}
                          </div>
                        ) : null}
                        {result.supersededByScraped ? <SupersededBadge /> : null}
                      </div>
                      <div className="flex shrink-0 gap-2">{renderRowButtons(result)}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-x-3 gap-y-3 px-3 py-3">
                      <div>
                        <div className="text-xs text-white/45">Pořadí</div>
                        <div className="text-base font-semibold text-white">
                          {result.orderInQuiz !== null ? `${result.orderInQuiz}.` : "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-white/45">Body</div>
                        <div className="text-base font-semibold text-white">
                          {result.points ?? "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-white/45">Doplňovačky</div>
                        <div className="text-base font-semibold text-white">
                          {result.doplnovacek ?? "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-white/45">Max v kole</div>
                        <div className="text-base font-semibold text-white">
                          {result.maxBodyVKole ?? "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-white/45">Členů</div>
                        <div className="text-base font-semibold text-white">
                          {result.clenu ?? "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-white/45">56. otázka</div>
                        <div className="text-base font-semibold text-white">
                          {result.tip56Question ? <span className="text-amber-200">★</span> : "-"}
                        </div>
                      </div>
                    </div>
                    {result.note ? (
                      <div className="border-t border-white/8 px-3 py-2 text-sm text-white/58">
                        {result.note}
                      </div>
                    ) : null}
                  </div>
                )
              )}
            </div>

            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-150 text-left text-sm">
                <thead className="border-b border-white/12 text-xs uppercase text-white/45">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Datum</th>
                    {showTeamColumn ? <th className="px-3 py-2 font-semibold">Tým</th> : null}
                    <th className="px-3 py-2 text-right font-semibold">Pořadí</th>
                    <th className="px-3 py-2 text-right font-semibold">Body</th>
                    <th className="px-3 py-2 text-right font-semibold">Doplňovačky</th>
                    <th className="px-3 py-2 text-right font-semibold">Max</th>
                    <th className="px-3 py-2 text-right font-semibold">Členů</th>
                    <th className="px-3 py-2 text-center font-semibold">56.</th>
                    <th className="px-3 py-2 font-semibold">Hospoda</th>
                    <th className="px-3 py-2 font-semibold">Liga / speciál</th>
                    <th className="px-3 py-2 font-semibold">Poznámka</th>
                    <th className="px-3 py-2 font-semibold" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {visibleResults.map((result) =>
                    editingId === result.id ? (
                      <tr key={result.id} className="bg-white/[0.03]">
                        <td colSpan={showTeamColumn ? 12 : 11} className="px-3 py-3">
                          <div className="grid grid-cols-4 gap-3">
                            {renderEditFields(result)}
                            {renderEditActions(result)}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      <tr key={result.id}>
                        <td className="whitespace-nowrap px-3 py-2 text-white">
                          {formatDate(result.quizDate)}
                        </td>
                        {showTeamColumn ? (
                          <td className="px-3 py-2 text-white">{result.teamName}</td>
                        ) : null}
                        <td className="px-3 py-2 text-right text-white">
                          {result.orderInQuiz !== null ? `${result.orderInQuiz}.` : "-"}
                        </td>
                        <td className="px-3 py-2 text-right text-white">{result.points ?? "-"}</td>
                        <td className="px-3 py-2 text-right text-white">
                          {result.doplnovacek ?? "-"}
                        </td>
                        <td className="px-3 py-2 text-right text-white">
                          {result.maxBodyVKole ?? "-"}
                        </td>
                        <td className="px-3 py-2 text-right text-white">{result.clenu ?? "-"}</td>
                        <td className="px-3 py-2 text-center text-amber-200">
                          {result.tip56Question ? "★" : ""}
                        </td>
                        <td className="px-3 py-2 text-white/78">
                          {result.pub ?? "-"}
                          {result.supersededByScraped ? <SupersededBadge /> : null}
                        </td>
                        <td className="px-3 py-2 text-white/78">{result.leagueName ?? "-"}</td>
                        <td className="px-3 py-2 text-white/58">{result.note ?? "-"}</td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <div className="flex justify-end gap-1">{renderRowButtons(result)}</div>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

export default ManualResultsPanel
