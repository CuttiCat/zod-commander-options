import { inspect } from "node:util"
import type { z } from "zod"
import { encodeText, unwrapInput } from "@cutticat/zod-extras"
import { getDefault, isFlag } from "./schemas.ts"

/**
 * Tells how to type a value.
 *
 * @param schema - Schema of a field.
 * @param valueName - Name of the value from the metadata.
 * @returns `value`, `value,...` for a list, `key=value,...` for a record.
 */
export function formatValueName(schema: z.core.$ZodType, valueName: string | undefined): string {
  const { schema: input, preprocessed } = unwrapInput(schema)
  if (preprocessed) return valueName ?? "value"

  switch (input._zod.def.type) {
    case "array":
    case "set":
    case "tuple":
      return `${valueName ?? "value"},...`

    case "record":
    case "map":
      return `${valueName ?? "key=value"},...`

    default:
      return valueName ?? "value"
  }
}

/**
 * Formats the default of a schema.
 *
 * @param schema - Schema of a field.
 * @returns The default as it is typed, or as Node.js prints it when no text gives it. `undefined`
 * when there is nothing to show: no default, `null`, or a flag that is off.
 */
export function formatDefault(schema: z.core.$ZodType): string | undefined {
  const defaultValue = getDefault(schema)
  if (defaultValue == null || (defaultValue === false && isFlag(schema))) return undefined

  return (
    encodeText(schema, defaultValue) ||
    inspect(defaultValue, { compact: true, breakLength: Number.POSITIVE_INFINITY })
  )
}

/**
 * Lists the values a schema is limited to.
 *
 * @param schema - Schema of a field; for a list its items count.
 * @returns The values as they are typed, or `undefined` when there is no closed set.
 */
export function getChoices(schema: z.core.$ZodType): string[] | undefined {
  const { def, values } = unwrapInput(schema).schema._zod

  switch (def.type) {
    case "array":
      return getChoices(def.element)

    case "set":
      return getChoices(def.valueType)

    case "enum":
    case "literal":
      return Array.from(values ?? [], String)

    default:
      return undefined
  }
}
