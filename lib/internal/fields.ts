import { Option } from "commander"
import type { z } from "zod"
import { toKebabCase } from "@cutticat/text"
import { unwrapInput } from "@cutticat/zod-extras"
import { getCli, getMeta, isFlag, isRequired, takesText } from "./schemas.ts"

/** Field of a schema that gets an option. */
export type Field = {
  /** Keys down to the field: `["db", "host"]`. */
  path: string[]
  schema: z.core.$ZodType
  /** Name of the option, its long flag without dashes: `db-host`. */
  name: string
  /** Key of the value in `command.opts()`: `dbHost`. */
  attribute: string
  /** Whether neither the field nor an object around it may be missing. */
  isRequired: boolean
  /** Heading in the help, its own or of the closest object that has one. */
  group: string | undefined
}

/** Step from the root of a schema to a field. */
type Step = { key: string; schema: z.core.$ZodType }

/**
 * Lists the fields of a schema, the nested ones too. Fields with `cli: false` are left out.
 *
 * @param schema - Schema of an object.
 * @returns Fields in the order of the schema.
 * @throws {TypeError} When `schema` is not an object, a field cannot be an option, or an object is
 * inside itself.
 * @throws {Error} When two fields get the same option.
 */
export function getFields(schema: z.core.$ZodType): Field[] {
  const { def } = unwrapInput(schema).schema._zod
  if (def.type !== "object") throw new TypeError(`Schema must be an object, got ${def.type}`)

  const fields = collectFields(def.shape, [])
  assertUniqueOptions(fields)

  return fields
}

function collectFields(shape: z.core.$ZodShape, parents: readonly Readonly<Step>[]): Field[] {
  return Object.entries(shape).flatMap(([key, schema]) => {
    if (getMeta(schema).cli === false) {
      return []
    }

    const step = { key, schema }
    const { schema: input } = unwrapInput(schema)

    if (input._zod.def.type !== "object") {
      return [createField(step, parents)]
    }

    const steps = [...parents, step]

    if (parents.some(parent => unwrapInput(parent.schema).schema === input)) {
      throw createFieldError(steps, "it is an object inside itself, so its options have no end")
    }

    return collectFields(input._zod.def.shape, steps)
  })
}

function createField(step: Readonly<Step>, parents: readonly Readonly<Step>[]): Field {
  const steps = [...parents, step]
  const path = steps.map(({ key }) => key)
  const name = path.map(key => toKebabCase(key)).join("-")

  if (!isFlag(step.schema) && !takesText(step.schema)) {
    const { type } = unwrapInput(step.schema).schema._zod.def
    throw createFieldError(steps, `a text does not convert to ${type}`)
  }

  // Commander reads `--no-color` as `color: false`
  if (name.startsWith("no-")) {
    throw createFieldError(steps, `Commander reads --${name} as a negation, so rename the field`)
  }

  return {
    path,
    schema: step.schema,
    name,
    // Ask Commander, so that the key is the same as in `opts()`
    attribute: new Option(`--${name}`).attributeName(),
    isRequired: steps.every(({ schema }) => isRequired(schema)),
    group: steps.map(({ schema }) => getCli(schema).group).findLast(Boolean),
  }
}

function createFieldError(steps: readonly Readonly<Step>[], reason: string): TypeError {
  const path = steps.map(({ key }) => key)

  return new TypeError(
    `Field "${path.join(".")}" cannot be an option: ${reason}. ` +
      "Set `cli: false` in its metadata to leave it out"
  )
}

/** Flags may differ and still collide: Commander keeps both --x1 and --x-1 as `x1`. */
function assertUniqueOptions(fields: readonly Readonly<Field>[]): void {
  for (const [attribute, same] of Map.groupBy(fields, field => field.attribute)) {
    if (same.length === 1) continue

    const names = same.map(({ path }) => `"${path.join(".")}"`).join(" and ")
    throw new Error(`Fields ${names} have the same option: Commander keeps both as "${attribute}"`)
  }
}
