import assert from "node:assert/strict"
import { test } from "node:test"
import { z } from "zod"
import {
  BooleanSchema,
  DurationMsSchema,
  IsoDateTimeSchema,
  JsonStringSchema,
  oneOrMany,
  PortSchema,
} from "@cutticat/zod-extras"
import { toOptions } from "#/options.ts"
import { getHelpLine, run } from "./helpers/commands.ts"

test("toOptions names nested fields after their parents", () => {
  const schema = z.object({
    db: z.object({ pool: z.object({ maxSize: z.number() }), host: z.string() }),
    singleFile: z.string(),
  })

  assert.deepStrictEqual(
    toOptions(schema).map(option => option.flags),
    ["--db-pool-max-size <value>", "--db-host <value>", "--single-file <value>"]
  )
})

test("toOptions takes the flags and the help from the metadata, wrappers or not", () => {
  const schema = z.object({
    out: z
      .string()
      .meta({ description: "Output", cli: { short: "o", valueName: "dir", group: "Files:" } })
      .optional(),
    ids: z.array(z.string()).meta({ cli: { valueName: "id" } }),
  })
  const options = toOptions(schema)

  assert.strictEqual(getHelpLine(options, "--out"), "-o, --out <dir> Output")
  assert.strictEqual(getHelpLine(options, "--ids"), "--ids <id,...>")
  assert.strictEqual(options[0]?.helpGroupHeading, "Files:")
})

test("toOptions requires what the schema requires", () => {
  const options = toOptions(z.object({ db: z.object({ host: z.string() }), force: z.boolean() }))

  assert.throws(() => run(options, "--force"), {
    code: "commander.missingMandatoryOptionValue",
    message: "error: required option '--db-host <value>' not specified",
  })
  assert.deepStrictEqual(run(options, "--db-host", "a", "--no-force"), {
    dbHost: "a",
    force: false,
  })
})

test("toOptions asks the object whether a field is required", () => {
  const Items = z.preprocess(text => String(text).split(";"), z.array(z.string()))
  const Strict = z.preprocess(text => (text as string).split(";"), z.array(z.string()))
  const schemas: [z.ZodType, boolean][] = [
    [Strict, true],
    [Items.optional(), false],
    [z.number().catch(1), false],
  ]

  for (const [schema, isRequired] of schemas) {
    assert.strictEqual(toOptions(z.object({ field: schema }))[0]?.mandatory, isRequired)
  }
})

test("toOptions follows Zod on a missing z.coerce field, which versions treat differently", () => {
  const schema = z.object({ name: z.coerce.string() })
  const isRequired = !schema.safeParse({}).success

  assert.strictEqual(toOptions(schema)[0]?.mandatory, isRequired)
})

test("toOptions shows both ways to give a required flag", () => {
  const options = toOptions(z.object({ force: z.boolean() }))
  assert.strictEqual(getHelpLine(options, "--no-force"), "--no-force Turn off --force")
})

test("toOptions puts the options of an object under its heading", () => {
  const schema = z.object({
    db: z
      .object({ host: z.string(), log: z.boolean().meta({ cli: { group: "Logs:" } }) })
      .meta({ cli: { group: "Database:" } }),
    name: z.string(),
  })

  assert.deepStrictEqual(
    toOptions(schema).map(option => option.helpGroupHeading),
    ["Database:", "Logs:", "Logs:", undefined]
  )
})

test("toOptions names the wrong item of a list", () => {
  assert.throws(() => run(toOptions(z.object({ ports: z.array(z.number()) })), "--ports", "1,x"), {
    message: /\[1\]: Invalid input: expected number/,
  })
})

test("toOptions does not require a field of an object that may be missing", () => {
  const Db = z.object({ pool: z.object({ size: z.number() }) })
  const options = toOptions(
    z.object({ db: Db.optional(), cache: Db.default({ pool: { size: 1 } }) })
  )

  assert.deepStrictEqual(run(options), {})
})

test("toOptions leaves defaults to decodeOptions", () => {
  const options = toOptions(z.object({ port: z.number().default(5432) }))

  assert.deepStrictEqual(run(options), {})
  assert.strictEqual(getHelpLine(options, "--port"), "--port <value> (default: 5432)")
})

test("toOptions checks a value but keeps the input of the schema", () => {
  const options = toOptions(z.object({ since: IsoDateTimeSchema, port: PortSchema.optional() }))

  assert.deepStrictEqual(run(options, "--since", "2026-11-13T13:22:32Z"), {
    since: "2026-11-13T13:22:32Z",
  })
  assert.throws(() => run(options, "--port", "99999"), {
    code: "commander.invalidArgument",
    message: "error: option '--port <value>' argument '99999' is invalid. Invalid port",
  })
})

test("toOptions gives a flag its pair and hides it when the default is false", () => {
  const options = toOptions(
    z.object({ cache: z.boolean().default(true), force: z.boolean().default(false) })
  )

  assert.deepStrictEqual(run(options), {})
  assert.deepStrictEqual(run(options, "--no-cache", "--force"), { cache: false, force: true })
  assert.deepStrictEqual(run(options, "--no-force"), { force: false })
  assert.strictEqual(getHelpLine(options, "--no-cache"), "--no-cache Turn off --cache")
  assert.strictEqual(getHelpLine(options, "--no-force"), undefined)
  assert.strictEqual(getHelpLine(options, "--force"), "--force")
})

test("toOptions makes a flag from a schema that also reads a boolean from a text", () => {
  const options = toOptions(z.object({ trustProxy: BooleanSchema.default(false) }))
  assert.deepStrictEqual(run(options, "--trust-proxy"), { trustProxy: true })
})

test("toOptions splits a list by commas", () => {
  const options = toOptions(
    z.object({ ports: z.array(z.number()), tags: z.set(z.string()).optional() })
  )

  assert.deepStrictEqual(run(options, "--ports", "1, 2", "--tags", "a\\,b,c"), {
    ports: [1, 2],
    tags: new Set(["a,b", "c"]),
  })
  assert.deepStrictEqual(run(options, "--ports", ""), { ports: [] })
})

test("toOptions reads a record from pairs", () => {
  const limits = z.record(z.string(), z.number())
  const options = toOptions(
    z.object({ limits, env: limits.optional().meta({ cli: { valueName: "name=limit" } }) })
  )

  assert.deepStrictEqual(run(options, "--limits", "read=10,write=5"), {
    limits: { read: 10, write: 5 },
  })
  assert.strictEqual(getHelpLine(options, "--limits"), "--limits <key=value,...>")
  assert.strictEqual(getHelpLine(options, "--env"), "--env <name=limit,...>")
})

test("toOptions gives a preprocessing step the text as typed", () => {
  const options = toOptions(z.object({ tags: oneOrMany(z.string()) }))

  assert.deepStrictEqual(run(options, "--tags", "a,b"), { tags: "a,b" })
  assert.strictEqual(getHelpLine(options, "--tags"), "--tags <value>")
})

test("toOptions takes a list of objects from JSON", () => {
  const Hosts = JsonStringSchema.pipe(z.array(z.object({ name: z.string() })))
  const options = toOptions(z.object({ hosts: Hosts.optional() }))

  assert.deepStrictEqual(run(options, "--hosts", '[{"name":"a"}]'), { hosts: '[{"name":"a"}]' })
  assert.throws(() => run(options, "--hosts", "[{"), {
    code: "commander.invalidArgument",
    message: /Invalid JSON string$/,
  })
})

test("toOptions shows a default as it is typed", () => {
  const cases: [z.ZodType, string][] = [
    [z.string().default("a b"), "a b"],
    [DurationMsSchema.prefault("30s"), "30s"],
    [z.string().default(""), "''"],
    [z.bigint().default(5n), "5"],
    [z.array(z.string()).default(["a", "b,c"]), "a,b\\,c"],
    [z.array(z.string()).default([]), "[]"],
    [z.record(z.string(), z.number()).default({ read: 10 }), "read=10"],
    [z.set(z.number()).default(new Set([1, 2])), "1,2"],
    [z.union([z.literal(false), z.string()]).default(false), "false"],
    // The default is an output here, and no text gives it
    [z.string().transform(Number).default(5), "5"],
  ]

  for (const [schema, expected] of cases) {
    const line = getHelpLine(toOptions(z.object({ field: schema })), "--field")
    assert.strictEqual(line?.replace(/^.*\(default: (.*)\)$/, "$1"), expected)
  }
})

test("toOptions shows the choices of an enum, a literal and a list of them", () => {
  const Format = z.enum(["json", "csv"])
  const options = toOptions(
    z.object({ format: Format.optional(), level: z.literal([1, 2]), formats: z.array(Format) })
  )

  assert.strictEqual(getHelpLine(options, "--format"), '--format <value> (choices: "json", "csv")')
  assert.strictEqual(
    getHelpLine(options, "--formats"),
    '--formats <value,...> (choices: "json", "csv")'
  )
  assert.deepStrictEqual(run(options, "--level", "2", "--formats", "csv,json"), {
    level: 2,
    formats: ["csv", "json"],
  })
  assert.throws(() => run(options, "--format", "xml"), { code: "commander.invalidArgument" })
})

test("toOptions leaves out fields and objects with cli: false", () => {
  const schema = z.object({
    password: z.string().meta({ cli: false }),
    hosts: z.array(z.object({ name: z.string() })).meta({ cli: false }),
    db: z.object({ host: z.string() }).meta({ cli: false }),
    name: z.string(),
  })

  assert.deepStrictEqual(
    toOptions(schema).map(option => option.long),
    ["--name"]
  )
})

test("toOptions throws on a field that a text cannot fill", () => {
  const Host = z.object({ name: z.string() })
  const schemas = [
    z.array(Host),
    z.record(z.string(), Host),
    z.tuple([z.string(), Host]),
    z.intersection(Host, Host),
  ]

  for (const schema of schemas) {
    assert.throws(() => toOptions(z.object({ db: z.object({ field: schema }) })), {
      name: "TypeError",
      message: /^Field "db\.field" cannot be an option: .* Set `cli: false`/,
    })
  }
})

test("toOptions takes a recursive schema when the recursive field has cli: false", () => {
  const NodeSchema = z.object({
    name: z.string(),
    get next() {
      return NodeSchema.optional().meta({ cli: false })
    },
  })

  assert.deepStrictEqual(
    toOptions(NodeSchema).map(option => option.long),
    ["--name"]
  )
})

test("toOptions throws on an object inside itself", () => {
  const NodeSchema = z.object({
    name: z.string(),
    get next() {
      return NodeSchema.optional()
    },
  })

  assert.throws(() => toOptions(NodeSchema), {
    name: "TypeError",
    message:
      /^Field "next\.next" cannot be an option: it is an object inside itself, .* Set `cli: false`/,
  })
})

test("toOptions throws on a name that Commander takes for a negation", () => {
  assert.strictEqual(toOptions(z.object({ notify: z.string() }))[0]?.long, "--notify")
  assert.throws(() => toOptions(z.object({ noColor: z.boolean() })), {
    name: "TypeError",
    message:
      /^Field "noColor" cannot be an option: Commander reads --no-color as a negation, so rename the field\./,
  })
})

test("toOptions throws on two fields with the same option", () => {
  const schema = z.object({ db: z.object({ host: z.string() }), dbHost: z.string() })

  assert.throws(() => toOptions(schema), {
    message: 'Fields "db.host" and "dbHost" have the same option: Commander keeps both as "dbHost"',
  })
  // Different flags, --x1 and --x-1
  assert.throws(() => toOptions(z.object({ x1: z.string(), x_1: z.string() })), {
    message: 'Fields "x1" and "x_1" have the same option: Commander keeps both as "x1"',
  })
})

test("toOptions throws on a schema that is not an object", () => {
  assert.throws(() => toOptions(z.string()), {
    name: "TypeError",
    message: "Schema must be an object, got string",
  })
})
