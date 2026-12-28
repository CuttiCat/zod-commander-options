import assert from "node:assert/strict"
import { test } from "node:test"
import { z } from "zod"
import { DurationMsSchema, IsoDateTimeSchema } from "@cutticat/zod-extras"
import { type DecodeOptionsOptions, decodeOptions } from "#/decoding.ts"
import { toOptions } from "#/options.ts"
import { run } from "./helpers/commands.ts"

const ConfigSchema = z.object({
  db: z.object({ host: z.string(), port: z.number().default(5432) }),
  timeout: DurationMsSchema.prefault("30s"),
  since: IsoDateTimeSchema.optional(),
  verbose: z.boolean().default(false),
})

test("decodeOptions builds nested objects and applies defaults", () => {
  assert.deepStrictEqual(parse(ConfigSchema, ["--db-host", "localhost"]), {
    db: { host: "localhost", port: 5432 },
    timeout: 30_000,
    verbose: false,
  })
})

test("decodeOptions puts the options over the base and does not change it", () => {
  const base = { db: { host: "file", port: 1 }, since: "2026-11-13T13:22:32Z", verbose: true }
  const copy = structuredClone(base)

  assert.deepStrictEqual(parse(ConfigSchema, ["--db-host", "cli", "--no-verbose"], { base }), {
    db: { host: "cli", port: 1 },
    timeout: 30_000,
    since: new Date("2026-11-13T13:22:32Z"),
    verbose: false,
  })
  assert.deepStrictEqual(base, copy)
})

test("decodeOptions replaces a list of the base", () => {
  const schema = z.object({ tags: z.array(z.string()) })
  const base = { tags: ["a", "b"] }

  assert.deepStrictEqual(parse(schema, ["--tags", "c"], { base }), { tags: ["c"] })
})

test("decodeOptions adds the keys of a record to the base and replaces a set and a map", () => {
  const schema = z.object({
    limits: z.record(z.string(), z.number()),
    tags: z.set(z.string()),
    ports: z.map(z.string(), z.number()),
  })
  const base = {
    limits: { read: 1, write: 2 },
    tags: new Set(["a"]),
    ports: new Map([["http", 80]]),
  }
  const argv = ["--limits", "read=10", "--tags", "b", "--ports", "https=443"]

  assert.deepStrictEqual(parse(schema, argv, { base }), {
    limits: { read: 10, write: 2 },
    tags: new Set(["b"]),
    ports: new Map([["https", 443]]),
  })
})

test("decodeOptions names the missing field inside a missing object", () => {
  assert.throws(
    () => parse(ConfigSchema, []),
    (error: z.ZodError) => {
      assert.deepStrictEqual(
        error.issues.map(issue => issue.path),
        [["db", "host"]]
      )
      return true
    }
  )
})

test("decodeOptions creates required objects only where their parent is present", () => {
  const Pool = z.object({ size: z.number().default(10) })
  const schema = z.object({
    cache: z.object({ pool: Pool }),
    db: z.object({ host: z.string(), pool: Pool }).optional(),
  })
  const cache = { pool: { size: 10 } }

  assert.deepStrictEqual(parse(schema, []), { cache })
  assert.deepStrictEqual(parse(schema, ["--db-host", "a"]), {
    cache,
    db: { host: "a", pool: { size: 10 } },
  })
})

test("decodeOptions applies the defaults of a required object without options", () => {
  const Pool = z.object({ size: z.number().default(10) })
  const schema = z.object({ pool: Pool.meta({ cli: false }) })

  assert.deepStrictEqual(parse(schema, []), { pool: { size: 10 } })
})

test("decodeOptions runs the checks and the transform of the whole object", () => {
  const schema = z
    .object({ from: z.number(), to: z.number() })
    .refine(({ from, to }) => from < to, "from must be less than to")
    .transform(({ from, to }) => to - from)

  assert.strictEqual(parse(schema, ["--from", "-5", "--to", "3"]), 8)
  assert.throws(() => parse(schema, ["--from", "3", "--to", "1"]), /from must be less than to/)
})

test("decodeOptions ignores options that are not from the schema", () => {
  const schema = z.strictObject({ name: z.string() })
  assert.deepStrictEqual(decodeOptions(schema, { name: "a", config: "x.json" }), { name: "a" })
})

/** Parses arguments the way an application with a config does. */
function parse<T extends z.ZodType>(
  schema: T,
  argv: readonly string[],
  options?: Readonly<DecodeOptionsOptions>
): z.output<T> {
  const cliOptions = toOptions(schema).map(option => option.makeOptionMandatory(false))
  return decodeOptions(schema, run(cliOptions, ...argv), options)
}
