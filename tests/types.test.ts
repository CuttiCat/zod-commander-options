import assert from "node:assert/strict"
import { test } from "node:test"
import { z } from "zod"
import type { AssertEqual } from "@cutticat/types"
import { type CliMeta, decodeOptions } from "#/index.ts"

const ConfigSchema = z.object({
  db: z.object({ port: z.number().default(5432) }),
  since: z.string().transform(value => new Date(value)),
})
const config = decodeOptions(ConfigSchema, { since: "2026-01-01" })

test("decodeOptions gives the output of the schema, as its type says", () => {
  assert.deepStrictEqual(config, { db: { port: 5432 }, since: new Date("2026-01-01") })
})

z.string().meta({ cli: { short: "o", valueName: "dir", group: "Files:" } })
z.string().meta({ cli: false })

// @ts-expect-error -- unknown key
z.string().meta({ cli: { shrt: "o" } })

// @ts-expect-error -- the pair is always there, `true` means nothing
z.string().meta({ cli: true })

export type TypesCases = [
  AssertEqual<typeof config, { db: { port: number }; since: Date }>,
  AssertEqual<CliMeta["short"], string | undefined>,
]
