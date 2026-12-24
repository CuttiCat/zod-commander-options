import type { z } from "zod"
import { deepMerge, isPlainObject, mapValues, omitUndefined } from "@cutticat/objects"
import type { DeepReadonly, FullyUndefinable } from "@cutticat/types"
import { unwrapInput } from "@cutticat/zod-extras"
import { getFields } from "./internal/fields.ts"
import { isRequired } from "./internal/schemas.ts"

/** Options for {@link decodeOptions}. */
export type DecodeOptionsOptions = FullyUndefinable<{
  /** Input to put under the options, such as a config file. Defaults to an empty object. */
  base: object
}>

/**
 * Decodes the options of a command into the object of a schema. Puts the values of nested fields
 * back into their objects: `dbHost` becomes `db.host`.
 *
 * Options that are not from the schema, such as `--config`, are ignored. A missing nested object
 * that the schema requires is read as an empty one, so its defaults apply and an error names the
 * field inside.
 *
 * A record adds its keys to the one in `base`, any other value replaces it.
 *
 * @typeParam T - Schema of an object.
 * @param schema - Schema the options come from, the same as in {@link toOptions}.
 * @param values - Result of `command.opts()`, or the options an action gets. Not changed.
 * @param options - What to put under the values.
 * @returns Output of the schema.
 * @throws {z.ZodError} When the data does not match the schema.
 * @throws {Error} When {@link toOptions} does not take the schema.
 *
 * @example
 * ```typescript
 * command.action(options => {
 *   const config = decodeOptions(ConfigSchema, options)
 *   // --db-host localhost: { db: { host: "localhost", port: 5432 } }
 * })
 * ```
 */
export function decodeOptions<T extends z.ZodType>(
  schema: T,
  values: Readonly<Record<string, unknown>>,
  { base = {} }: DeepReadonly<DecodeOptionsOptions> = {}
): z.output<T> {
  const given = getFields(schema)
    .filter(({ attribute }) => values[attribute] !== undefined)
    .map(({ path, attribute }) => nest(path, values[attribute]))

  return schema.parse(addRequiredObjects(schema, deepMerge([base, ...given])))

  // Helpers

  /** Wraps a value into objects: `["db", "host"]` and `"x"` give `{ db: { host: "x" } }`. */
  function nest(path: readonly string[], value: unknown): object {
    return path.reduceRight((inner, key) => ({ [key]: inner }), value) as object
  }

  /** Adds empty objects where a schema requires an object and there is none. */
  function addRequiredObjects(schema: z.core.$ZodType, value: unknown): unknown {
    const { def } = unwrapInput(schema).schema._zod

    if (def.type !== "object") return value
    if (value === undefined && isRequired(schema)) return addRequiredObjects(schema, {})
    if (!isPlainObject(value)) return value

    const objects = mapValues(def.shape, (child, key) => addRequiredObjects(child, value[key]))
    return { ...value, ...omitUndefined(objects) }
  }
}
