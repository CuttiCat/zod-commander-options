import { InvalidArgumentError, Option } from "commander"
import { z } from "zod"
import { decodeText } from "@cutticat/zod-extras"
import { type Field, getFields } from "./internal/fields.ts"
import { formatDefault, formatValueName, getChoices } from "./internal/help.ts"
import { getCli, getDefault, getMeta, isFlag } from "./internal/schemas.ts"

/**
 * Creates the options for every field of an object. A nested field gets the names of its parents:
 * `db.host` becomes `--db-host`.
 *
 * Commander checks each value on its own, requires the fields the schema requires and names the
 * option in the error. A field of an optional object is not required. Defaults and checks of the
 * whole object are up to {@link decodeOptions}, so `command.opts()` holds only what was typed.
 *
 * Commander looks for required options before an action runs. When a config goes under the options,
 * call `makeOptionMandatory(false)` on each, and {@link decodeOptions} reports what is missing in
 * both.
 *
 * A boolean becomes a flag with a `--no-` pair, which turns off what a config turned on; the help
 * shows the pair when the default is `true` or the flag is required. A field with `cli: false` in
 * its metadata gets no option. Schemas with async checks are not supported.
 *
 * @param schema - Schema of an object.
 * @returns Options for `command.addOption()`, in the order of the schema.
 * @throws {TypeError} When `schema` is not an object, or a field cannot be an option: a list of
 * objects, an object inside itself, a name with `no` as the first word.
 * @throws {Error} When two fields get the same option, as `db.host` and `dbHost` do.
 *
 * @example
 * ```typescript
 * const ConfigSchema = z.object({
 *   db: z.object({
 *     host: z.string().meta({ description: "Database host", cli: { short: "H" } }),
 *     port: z.number().default(5432),
 *   }),
 * })
 *
 * for (const option of toOptions(ConfigSchema)) command.addOption(option)
 * // -H, --db-host <value>  Database host
 * // --db-port <value>      (default: 5432)
 * ```
 */
export function toOptions(schema: z.ZodType): Option[] {
  return getFields(schema).flatMap(field =>
    isFlag(field.schema) ? createFlagPair(field) : createValueOption(field)
  )
}

/** Creates `--cache` and `--no-cache`. */
function createFlagPair(field: Readonly<Field>): Option[] {
  const { schema, name, isRequired, group } = field

  const negation = new Option(`--no-${name}`, `Turn off --${name}`)
  negation.hideHelp(getDefault(schema) !== true && !isRequired)
  if (group !== undefined) negation.helpGroup(group)

  return [createOption(field, `--${name}`), negation]
}

/** Creates `--port <value>`. */
function createValueOption(field: Readonly<Field>): Option {
  const { schema, name } = field
  const valueName = formatValueName(schema, getCli(schema).valueName)
  const choices = getChoices(schema)

  const option = createOption(field, `--${name} <${valueName}>`)
  if (choices !== undefined) option.choices(choices)

  // After `choices()`, which sets a parser of its own
  return option.argParser(argument => {
    const value = decodeText(schema, argument)
    const { error } = z.safeParse(schema, value)
    if (error) throw new InvalidArgumentError(error.issues.map(formatIssue).join("; "))

    return value
  })

  // Helpers

  /** For a list or a record names the item: `[1]: Invalid input`. */
  function formatIssue({ path, message }: Readonly<z.core.$ZodIssue>): string {
    return path.length === 0 ? message : `${z.core.toDotPath(path)}: ${message}`
  }
}

/** Creates an option with what flags and options with a value have in common. */
function createOption({ schema, isRequired, group }: Readonly<Field>, longFlag: string): Option {
  const { description = "" } = getMeta(schema)
  const { short } = getCli(schema)
  const flags = short === undefined ? longFlag : `-${short}, ${longFlag}`
  const defaultText = formatDefault(schema)

  const option = new Option(flags, description)

  // Not `option.default()`: Commander would put the value into `opts()` over a config
  if (defaultText !== undefined) {
    option.description = `${description} (default: ${defaultText})`.trim()
  }

  if (group !== undefined) option.helpGroup(group)

  return option.makeOptionMandatory(isRequired)
}
