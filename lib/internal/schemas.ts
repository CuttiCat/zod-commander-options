import { z } from "zod"
import { unwrapInput } from "@cutticat/zod-extras"
import type { CliMeta } from "../types.ts"

/** Types a text converts to, or that take any value. */
const textTypes: ReadonlySet<string> = new Set([
  "any",
  "bigint",
  "boolean",
  "custom",
  "date",
  "enum",
  "literal",
  "number",
  "string",
  "template_literal",
  "transform",
  "unknown",
])

/**
 * Reads the metadata of a schema.
 *
 * @param schema - Schema with any layers.
 * @returns Metadata of all layers together; the outer one wins.
 */
export function getMeta(schema: z.core.$ZodType): z.core.GlobalMeta {
  const { layers } = unwrapInput(schema)
  return Object.assign({}, ...layers.toReversed().map(layer => z.globalRegistry.get(layer)))
}

/**
 * Reads the settings of the option.
 *
 * @param schema - Schema with any layers.
 * @returns The `cli` metadata, empty when there is none.
 */
export function getCli(schema: z.core.$ZodType): CliMeta {
  return getMeta(schema).cli || {}
}

/**
 * Reads the default of a schema.
 *
 * @param schema - Schema with any layers.
 * @returns Default as the schema states it: `"30s"` for `.prefault("30s")`, not `30000`.
 */
export function getDefault(schema: z.core.$ZodType): unknown {
  return unwrapInput(schema)
    .layers.map(layer => layer._zod.def)
    .find(def => def.type === "default" || def.type === "prefault")?.defaultValue
}

/**
 * Tells whether an object requires a field. The field has to be missing for real:
 * `z.coerce.string()` turns `undefined` into a text, but an object still requires it.
 *
 * @param schema - Schema of the field.
 * @returns Whether the object does not parse without the field.
 */
export function isRequired(schema: z.core.$ZodType): boolean {
  try {
    return !z.safeParse(z.object({ field: schema }), {}).success
  } catch {
    // A preprocessing step that counts on a value: `z.preprocess(text => text.split(";"), ...)`
    return true
  }
}

/**
 * Tells a flag from an option with a value.
 *
 * @param schema - Schema of a field.
 * @returns Whether the schema takes a boolean, or takes `true` among others and gives a boolean.
 */
export function isFlag(schema: z.core.$ZodType): boolean {
  return (
    unwrapInput(schema).schema._zod.def.type === "boolean" ||
    // `BooleanSchema` of zod-extras takes `true`, `1` and `"yes"`
    (getOutputType(schema) === "boolean" && z.safeParse(schema, true).success)
  )

  // Helpers

  function getOutputType(schema: z.core.$ZodType): string {
    const { def } = (schema as z.core.$ZodTypes)._zod

    if (def.type === "pipe") return getOutputType(def.out)
    if ("innerType" in def) return getOutputType(def.innerType)

    return def.type
  }
}

/**
 * Tells whether a text from the command line can become the input of a schema.
 *
 * @param schema - Schema of a field.
 * @returns `false` for objects, lists of objects, functions and the like.
 */
export function takesText(schema: z.core.$ZodType): boolean {
  const { schema: input, preprocessed } = unwrapInput(schema)
  const { def } = input._zod

  // Only the preprocessing step knows what it makes of a text
  if (preprocessed) return true

  switch (def.type) {
    case "array":
      return takesText(def.element)

    case "set":
    case "record":
    case "map":
      return takesText(def.valueType)

    case "tuple":
      return def.items.every(takesText)

    case "union":
      return def.options.some(takesText)

    case "intersection":
      return takesText(def.left)

    default:
      return textTypes.has(def.type)
  }
}
