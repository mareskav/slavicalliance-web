import {
  getManualResult,
  insertManualResult,
  listManualResults,
  rejectManualResult,
  updateManualResult,
  type ManualResultInput
} from "../../../../../packages/results-data/src/manual-results"
import {
  applyDbEnv,
  getSession,
  isOriginAllowed,
  json,
  refreshSnapshotsInBackground,
  type ResultsEnv
} from "../../_shared/results-db"

interface Context {
  env: ResultsEnv
  request: Request
  waitUntil?: (promise: Promise<unknown>) => void
}

const isFiniteNonNegativeNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0

// Points are scored in half-point increments; doplňovačky are whole points.
// The float comparison uses an epsilon since e.g. 0.1 + 0.2 !== 0.3 in JS.
const isHalfPointNumber = (value: number) => Math.abs(value * 2 - Math.round(value * 2)) < 1e-9

type ManualResultRequestBody = {
  teamId?: unknown
  teamName?: unknown
  quizDate?: unknown
  orderInQuiz?: unknown
  points?: unknown
  doplnovacek?: unknown
  clenu?: unknown
  maxBodyVKole?: unknown
  tip56Question?: unknown
  pub?: unknown
  leagueName?: unknown
  note?: unknown
}

type ValidationResult = { ok: true; value: ManualResultInput } | { ok: false; error: string }

const todayIsoDate = () => new Date().toISOString().slice(0, 10)

const validateManualResultInput = (body: ManualResultRequestBody): ValidationResult => {
  const teamName = typeof body.teamName === "string" ? body.teamName.trim() : ""

  if (!teamName) {
    return { ok: false, error: "Team name is required." }
  }

  let teamId: number | null = null
  if (body.teamId !== undefined && body.teamId !== null && body.teamId !== "") {
    const parsed = Number(body.teamId)
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return { ok: false, error: "Team id must be a positive integer." }
    }
    teamId = parsed
  }

  if (typeof body.quizDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.quizDate)) {
    return { ok: false, error: "Quiz date must be a YYYY-MM-DD date." }
  }

  if (body.quizDate > todayIsoDate()) {
    return { ok: false, error: "Quiz date cannot be in the future." }
  }

  let orderInQuiz: number | null = null
  if (body.orderInQuiz !== undefined && body.orderInQuiz !== null && body.orderInQuiz !== "") {
    const parsed = Number(body.orderInQuiz)
    if (!Number.isInteger(parsed) || parsed < 1) {
      return { ok: false, error: "Order must be a positive whole number." }
    }
    orderInQuiz = parsed
  }

  let points: number | null = null
  if (body.points !== undefined && body.points !== null && body.points !== "") {
    const parsed = Number(body.points)
    if (!isFiniteNonNegativeNumber(parsed) || !isHalfPointNumber(parsed)) {
      return { ok: false, error: "Points must be a non-negative number in half-point increments." }
    }
    points = parsed
  }

  let doplnovacek: number | null = null
  if (body.doplnovacek !== undefined && body.doplnovacek !== null && body.doplnovacek !== "") {
    const parsed = Number(body.doplnovacek)
    if (!isFiniteNonNegativeNumber(parsed) || !Number.isInteger(parsed)) {
      return { ok: false, error: "Doplňovačky must be a non-negative whole number." }
    }
    doplnovacek = parsed
  }

  let clenu: number | null = null
  if (body.clenu !== undefined && body.clenu !== null && body.clenu !== "") {
    const parsed = Number(body.clenu)
    if (!Number.isInteger(parsed) || parsed < 1) {
      return { ok: false, error: "Team size must be a positive whole number." }
    }
    clenu = parsed
  }

  let maxBodyVKole: number | null = null
  if (body.maxBodyVKole !== undefined && body.maxBodyVKole !== null && body.maxBodyVKole !== "") {
    const parsed = Number(body.maxBodyVKole)
    if (!isFiniteNonNegativeNumber(parsed) || !isHalfPointNumber(parsed)) {
      return {
        ok: false,
        error: "Max points must be a non-negative number in half-point increments."
      }
    }
    maxBodyVKole = parsed
  }

  const tip56Question = body.tip56Question === true

  const pub = typeof body.pub === "string" && body.pub.trim() ? body.pub.trim() : null
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null

  const leagueName =
    typeof body.leagueName === "string" && body.leagueName.trim()
      ? body.leagueName.trim().replace(/\s+/g, " ")
      : null
  if (leagueName && leagueName.length > 120) {
    return { ok: false, error: "League name is too long." }
  }

  return {
    ok: true,
    value: {
      teamId,
      teamName,
      quizDate: body.quizDate,
      orderInQuiz,
      points,
      doplnovacek,
      clenu,
      maxBodyVKole,
      tip56Question,
      pub,
      leagueName,
      note
    }
  }
}

const isUniqueViolation = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code?: unknown }).code === "23505"

export const onRequestGet = async ({ env, request }: Context) => {
  try {
    const session = await getSession(request, env)

    if (!session) {
      return json({ error: "Unauthorized" }, { status: 401 })
    }

    applyDbEnv(env)
    const results = await listManualResults()
    return json({ results })
  } catch (error) {
    console.error("manual-results GET route error:", error)
    return json({ error: "Failed to load manual results." }, { status: 500 })
  }
}

export const onRequestPost = async ({ env, request, waitUntil }: Context) => {
  try {
    const session = await getSession(request, env)

    if (!session) {
      return json({ error: "Unauthorized" }, { status: 401 })
    }

    if (!isOriginAllowed(request)) {
      return json({ error: "Invalid origin." }, { status: 403 })
    }

    const body = (await request.json()) as ManualResultRequestBody
    const validation = validateManualResultInput(body)

    if (!validation.ok) {
      return json({ error: validation.error }, { status: 400 })
    }

    applyDbEnv(env)
    const result = await insertManualResult(validation.value, session.role)
    refreshSnapshotsInBackground(env, [result], waitUntil)
    return json({ result }, { status: 201 })
  } catch (error) {
    if (isUniqueViolation(error)) {
      return json(
        { error: "A result for this team, date and pub already exists." },
        { status: 409 }
      )
    }

    console.error("manual-results POST route error:", error)
    return json({ error: "Failed to save manual result." }, { status: 500 })
  }
}

type ManualResultPatchBody = ManualResultRequestBody & {
  id?: unknown
  action?: unknown
}

export const onRequestPatch = async ({ env, request, waitUntil }: Context) => {
  try {
    const session = await getSession(request, env)

    if (!session) {
      return json({ error: "Unauthorized" }, { status: 401 })
    }

    if (!isOriginAllowed(request)) {
      return json({ error: "Invalid origin." }, { status: 403 })
    }

    const body = (await request.json()) as ManualResultPatchBody

    if (typeof body.id !== "string" || !body.id) {
      return json({ error: "Missing id." }, { status: 400 })
    }

    applyDbEnv(env)

    if (body.action === "reject") {
      const result = await rejectManualResult(body.id)

      if (!result) {
        return json({ error: "Not found." }, { status: 404 })
      }

      refreshSnapshotsInBackground(env, [result], waitUntil)
      return json({ result })
    }

    const partial: ManualResultRequestBody = {
      teamId: body.teamId,
      teamName: body.teamName,
      quizDate: body.quizDate,
      orderInQuiz: body.orderInQuiz,
      points: body.points,
      doplnovacek: body.doplnovacek,
      clenu: body.clenu,
      maxBodyVKole: body.maxBodyVKole,
      tip56Question: body.tip56Question,
      pub: body.pub,
      leagueName: body.leagueName,
      note: body.note
    }

    // Only validate fields the caller actually sent; a PATCH edit may touch
    // a subset of columns. teamName/quizDate are re-validated in full when
    // present since they carry required-ness rules on insert.
    if (partial.teamName !== undefined || partial.quizDate !== undefined) {
      const validation = validateManualResultInput({
        teamName: partial.teamName ?? "placeholder",
        quizDate: partial.quizDate ?? todayIsoDate(),
        orderInQuiz: partial.orderInQuiz,
        teamId: partial.teamId,
        points: partial.points,
        doplnovacek: partial.doplnovacek,
        clenu: partial.clenu,
        maxBodyVKole: partial.maxBodyVKole,
        tip56Question: partial.tip56Question,
        pub: partial.pub,
        leagueName: partial.leagueName,
        note: partial.note
      })

      if (!validation.ok) {
        return json({ error: validation.error }, { status: 400 })
      }
    }

    // The old team identity also needs refreshing when an edit renames or moves a result.
    const previous = await getManualResult(body.id)
    const result = await updateManualResult(body.id, {
      teamId:
        partial.teamId === undefined
          ? undefined
          : partial.teamId === null || partial.teamId === ""
            ? null
            : Number(partial.teamId),
      teamName: typeof partial.teamName === "string" ? partial.teamName.trim() : undefined,
      quizDate: typeof partial.quizDate === "string" ? partial.quizDate : undefined,
      orderInQuiz:
        partial.orderInQuiz === undefined
          ? undefined
          : partial.orderInQuiz === null || partial.orderInQuiz === ""
            ? null
            : Number(partial.orderInQuiz),
      points:
        partial.points === undefined
          ? undefined
          : partial.points === null || partial.points === ""
            ? null
            : Number(partial.points),
      doplnovacek:
        partial.doplnovacek === undefined
          ? undefined
          : partial.doplnovacek === null || partial.doplnovacek === ""
            ? null
            : Number(partial.doplnovacek),
      clenu:
        partial.clenu === undefined
          ? undefined
          : partial.clenu === null || partial.clenu === ""
            ? null
            : Number(partial.clenu),
      maxBodyVKole:
        partial.maxBodyVKole === undefined
          ? undefined
          : partial.maxBodyVKole === null || partial.maxBodyVKole === ""
            ? null
            : Number(partial.maxBodyVKole),
      tip56Question: typeof partial.tip56Question === "boolean" ? partial.tip56Question : undefined,
      pub: typeof partial.pub === "string" ? partial.pub.trim() || null : undefined,
      leagueName:
        typeof partial.leagueName === "string"
          ? partial.leagueName.trim().replace(/\s+/g, " ") || null
          : undefined,
      note: typeof partial.note === "string" ? partial.note.trim() || null : undefined
    })

    if (!result) {
      return json({ error: "Not found." }, { status: 404 })
    }

    refreshSnapshotsInBackground(env, previous ? [previous, result] : [result], waitUntil)
    return json({ result })
  } catch (error) {
    if (isUniqueViolation(error)) {
      return json(
        { error: "A result for this team, date and pub already exists." },
        { status: 409 }
      )
    }

    console.error("manual-results PATCH route error:", error)
    return json({ error: "Failed to update manual result." }, { status: 500 })
  }
}
