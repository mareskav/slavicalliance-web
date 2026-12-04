"use client"

import { useEffect, useRef, useState } from "react"
import { notFound } from "next/navigation"

import { PAGES } from "./pages-config"

type SaveState = "idle" | "saving" | "saved" | "error"
type MarkdownAction =
  "bold" | "italic" | "heading-2" | "heading-3" | "bullet-list" | "quote" | "link"

type SelectionRange = {
  end: number
  start: number
}

const markdownButtons: Array<{ action: MarkdownAction; label: string; title: string }> = [
  { action: "bold", label: "B", title: "Tučný text" },
  { action: "italic", label: "I", title: "Kurzíva" },
  { action: "heading-2", label: "H2", title: "Nadpis" },
  { action: "heading-3", label: "H3", title: "Menší nadpis" },
  { action: "bullet-list", label: "•", title: "Odrážkový seznam" },
  { action: "quote", label: ">", title: "Citace" },
  { action: "link", label: "Link", title: "Odkaz" }
]

const PageEditor = ({ slug }: { slug: string }) => {
  const page = PAGES.find((candidate) => candidate.slug === slug)
  const [content, setContent] = useState("")
  const [loading, setLoading] = useState(true)
  const [saveState, setSaveState] = useState<SaveState>("idle")
  const [error, setError] = useState("")
  const editorRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!page) return

    let cancelled = false

    fetch(`/api/content/pages/${page.slug}`)
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(payload?.error || "Soubor se nepodařilo načíst.")
        }
        return response.json()
      })
      .then((payload) => {
        if (!cancelled) setContent(payload.raw)
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Soubor se nepodařilo načíst.")
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [page])

  if (!page) {
    notFound()
  }

  const handleSave = async () => {
    setSaveState("saving")
    setError("")

    const response = await fetch(`/api/admin/content/pages/${page.slug}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw: content })
    })

    if (!response.ok) {
      const payload = await response.json().catch(() => null)
      setError(payload?.error || "Uložení se nezdařilo.")
      setSaveState("error")
      return
    }

    setSaveState("saved")
  }

  const updateEditorSelection = ({ start, end }: SelectionRange) => {
    window.requestAnimationFrame(() => {
      editorRef.current?.focus()
      editorRef.current?.setSelectionRange(start, end)
    })
  }

  const wrapSelection = (before: string, after = before, placeholder = "text") => {
    const editor = editorRef.current
    if (!editor) {
      return
    }

    const { selectionStart, selectionEnd } = editor
    const selectedText = content.slice(selectionStart, selectionEnd) || placeholder
    const nextContent =
      content.slice(0, selectionStart) + before + selectedText + after + content.slice(selectionEnd)
    const nextStart = selectionStart + before.length
    const nextEnd = nextStart + selectedText.length

    setContent(nextContent)
    setSaveState("idle")
    updateEditorSelection({ start: nextStart, end: nextEnd })
  }

  const formatSelectedLines = (prefix: string) => {
    const editor = editorRef.current
    if (!editor) {
      return
    }

    const { selectionStart, selectionEnd } = editor
    const lineStart = content.lastIndexOf("\n", selectionStart - 1) + 1
    const lineEndIndex = content.indexOf("\n", selectionEnd)
    const lineEnd = lineEndIndex === -1 ? content.length : lineEndIndex
    const selectedLines = content.slice(lineStart, lineEnd) || "Text"
    const formattedLines = selectedLines
      .split("\n")
      .map((line) => (line.startsWith(prefix) ? line.slice(prefix.length) : `${prefix}${line}`))
      .join("\n")
    const nextContent = content.slice(0, lineStart) + formattedLines + content.slice(lineEnd)
    const lengthDiff = formattedLines.length - selectedLines.length

    setContent(nextContent)
    setSaveState("idle")
    updateEditorSelection({ start: selectionStart, end: selectionEnd + lengthDiff })
  }

  const formatHeading = (prefix: "## " | "### ") => {
    const editor = editorRef.current
    if (!editor) {
      return
    }

    const { selectionStart, selectionEnd } = editor
    const lineStart = content.lastIndexOf("\n", selectionStart - 1) + 1
    const lineEndIndex = content.indexOf("\n", selectionEnd)
    const lineEnd = lineEndIndex === -1 ? content.length : lineEndIndex
    const selectedLines = content.slice(lineStart, lineEnd) || "Nadpis"
    const formattedLines = selectedLines
      .split("\n")
      .map((line) => `${prefix}${line.replace(/^#{1,6}\s+/, "")}`)
      .join("\n")
    const nextContent = content.slice(0, lineStart) + formattedLines + content.slice(lineEnd)
    const lengthDiff = formattedLines.length - selectedLines.length

    setContent(nextContent)
    setSaveState("idle")
    updateEditorSelection({ start: selectionStart + prefix.length, end: selectionEnd + lengthDiff })
  }

  const applyMarkdown = (action: MarkdownAction) => {
    if (action === "bold") {
      wrapSelection("**", "**", "tučný text")
      return
    }

    if (action === "italic") {
      wrapSelection("_", "_", "kurzíva")
      return
    }

    if (action === "heading-2") {
      formatHeading("## ")
      return
    }

    if (action === "heading-3") {
      formatHeading("### ")
      return
    }

    if (action === "bullet-list") {
      formatSelectedLines("- ")
      return
    }

    if (action === "quote") {
      formatSelectedLines("> ")
      return
    }

    wrapSelection("[", "](https://)", "text odkazu")
  }

  if (loading) {
    return <p className="mt-4 text-sm text-white/58">Načítání souboru...</p>
  }

  return (
    <>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">{page.label}</h1>
          <p className="mt-1 text-sm text-white/58">{page.file}</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saveState === "saving"}
          className="h-10 flex-1 rounded-md bg-sky-200 px-5 text-sm font-semibold text-slate-950 hover:bg-white disabled:cursor-wait disabled:opacity-70 sm:flex-none"
        >
          {saveState === "saving" ? "Ukládám..." : "Uložit"}
        </button>
      </div>

      {saveState === "saved" ? (
        <p className="mt-4 rounded-md border border-emerald-300/20 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          Soubor uložen a aktualizován.
        </p>
      ) : null}
      {error ? (
        <p className="mt-4 rounded-md border border-red-300/20 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {page.slug === "landing" ? (
        <section className="mt-4 rounded-md border border-sky-200/20 bg-sky-300/5 p-4 text-sm leading-6 text-white/85">
          <h2 className="text-base font-semibold text-white">Jak upravovat obsah</h2>
          <ul className="mt-2 space-y-1.5 text-white/78">
            <li>
              Text nad prvním nadpisem{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">## Rok</code> se zobrazí jako úvodní
              příběh na homepage.
            </li>
            <li>
              Timeline se skládá z odrážek pod nadpisy{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">## 2025</code> nebo{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">## 2024/25</code>.
            </li>
            <li>
              Umístění zapisuj jednotně jako{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">1. Název soutěže 2025</code>,{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">2. ...</code>,{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">3. ...</code>.
            </li>
            <li>
              Stejný formát platí i pro další pořadí, např.{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">4. Název soutěže 2025</code> (v
              timeline se automaticky vykreslí kolečko s pořadím).
            </li>
            <li>
              Každá položka timeline musí mít rok v textu nebo být pod správným ročním nadpisem.
            </li>
            <li>
              Blok <code className="rounded bg-black/30 px-1 py-0.5">## Aktuálně</code> dávej na
              konec souboru. Řádek <code className="rounded bg-black/30 px-1 py-0.5">Konec</code>{" "}
              určuje, do kdy se má zobrazovat aktuální oslava a ohňostroj.
            </li>
          </ul>
          <pre className="mt-3 overflow-x-auto rounded border border-white/12 bg-[#05070c] p-3 text-xs leading-5 text-white/78">{`## 2025
- 3. Mistrovství České republiky v Hospodském kvízu 2025
- 3. Pražské finále – únor 2025
- 4. Kvízový maraton 2025`}</pre>
          <pre className="mt-3 overflow-x-auto rounded border border-white/12 bg-[#05070c] p-3 text-xs leading-5 text-white/78">{`## Aktuálně
- Konec: 23.06.2026
- 3. Jarní liga Prahy 2026`}</pre>
        </section>
      ) : (
        <section className="mt-4 rounded-md border border-sky-200/20 bg-sky-300/5 p-4 text-sm leading-6 text-white/85">
          <h2 className="text-base font-semibold text-white">Jak upravovat obsah</h2>
          <ul className="mt-2 space-y-1.5 text-white/78">
            <li>
              Každá zmínka začíná nadpisem{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">## Titulek</code> – ten se zobrazí
              jako nadpis karty.
            </li>
            <li>
              Pod nadpisem následují odrážky s údaji{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">Zdroj</code>,{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">Typ</code>,{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">Datum</code>,{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">Odkaz</code>, volitelně{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">Abstract</code> a{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">Obrázek</code>.
            </li>
            <li>
              <code className="rounded bg-black/30 px-1 py-0.5">Typ</code> může být{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">facebook</code> nebo{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">article</code> (mění se ikona
              zdroje).
            </li>
            <li>
              <code className="rounded bg-black/30 px-1 py-0.5">Abstract</code> je perex zobrazený
              na kartě. Když chybí, použije se poslední odstavec bez odrážky.
            </li>
            <li>
              <code className="rounded bg-black/30 px-1 py-0.5">Obrázek</code> je nepovinný – buď
              cesta k souboru v <code className="rounded bg-black/30 px-1 py-0.5">/uploads</code> /{" "}
              <code className="rounded bg-black/30 px-1 py-0.5">public</code>, nebo plná URL. U
              článku se při chybějícím obrázku zkusí použít náhled z cílové stránky.
            </li>
            <li>Pořadí zmínek na stránce odpovídá pořadí v souboru – nejnovější dávej nahoru.</li>
          </ul>
          <pre className="mt-3 overflow-x-auto rounded border border-white/12 bg-[#05070c] p-3 text-xs leading-5 text-white/78">{`## Titulek zmínky
- Zdroj: Blesk.cz
- Typ: article
- Datum: 13. července 2026
- Odkaz: https://www.blesk.cz/clanek/...
- Abstract: Krátký perex, který se zobrazí na kartě.
- Obrázek: https://.../nahled.jpg`}</pre>
        </section>
      )}

      <div className="mt-5 overflow-hidden rounded-md border border-white/12 bg-[#05070c]">
        <div className="flex flex-wrap items-center gap-1 border-b border-white/12 bg-white/[0.04] p-2">
          {markdownButtons.map((button) => (
            <button
              key={button.action}
              type="button"
              onClick={() => applyMarkdown(button.action)}
              className="grid h-9 min-w-9 place-items-center rounded-md border border-white/12 px-2 text-sm font-semibold text-white/84 hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-sky-300/40"
              title={button.title}
              aria-label={button.title}
            >
              {button.label}
            </button>
          ))}
        </div>
        <textarea
          ref={editorRef}
          value={content}
          onChange={(event) => {
            setContent(event.target.value)
            setSaveState("idle")
          }}
          spellCheck={false}
          className="min-h-[72vh] w-full flex-1 resize-none bg-transparent p-4 font-mono text-sm leading-6 text-white outline-none ring-sky-300/30 focus:ring-4"
        />
      </div>
    </>
  )
}

export default PageEditor
