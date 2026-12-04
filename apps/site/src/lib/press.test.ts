import { describe, expect, it } from "vitest"
import { extractMetaImage } from "./press"

const meta = (content: string) => `<meta property="og:image" content="${content}" />`

describe("extractMetaImage", () => {
  it("decodes the entities of a signed image URL", () => {
    expect(extractMetaImage(meta("https://cdn.example/a.jpg?v=0&amp;st=x&amp;e=0"))).toBe(
      "https://cdn.example/a.jpg?v=0&st=x&e=0"
    )
  })

  it("decodes numeric references once and keeps unknown ones", () => {
    expect(extractMetaImage(meta("/a.jpg?a=1&#38;b=&#x26;amp;&nope;"))).toBe(
      "/a.jpg?a=1&b=&amp;&nope;"
    )
  })

  it("reads an Open Graph tag declared with name=", () => {
    expect(extractMetaImage('<meta name="og:image"  content="/a.jpg?v=0&amp;e=0">')).toBe(
      "/a.jpg?v=0&e=0"
    )
  })

  it("returns nothing without an image tag", () => {
    expect(extractMetaImage("<title>x</title>")).toBeUndefined()
  })
})
