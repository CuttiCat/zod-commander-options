# @cutticat/zod-commander-options

[Commander](https://github.com/tj/commander.js) options from a [Zod](https://zod.dev/) schema: flags,
help, defaults and validation, nested objects included.

## Contents

- [Overview](#overview)
- [Installation](#installation)
- [Quick start](#quick-start)
- [API](#api)
- [Metadata](#metadata)
- [How schemas become options](#how-schemas-become-options)
- [Config files](#config-files)
- [Limits](#limits)
- [Documentation](#documentation)
- [Requirements](#requirements)

## Overview

By default Commander gives every value as a string and does not check it, so a CLI with a Zod schema
describes each setting twice: in the schema and in `.option()`, with the default and the description
repeated. This package makes the options from the schema. Commands, arguments and actions stay plain
Commander.

## Installation

```bash
pnpm add @cutticat/zod-commander-options commander zod
```

## Quick start

```typescript
import { Command } from "commander"
import { z } from "zod"
import { decodeOptions, toOptions } from "@cutticat/zod-commander-options"

const ConfigSchema = z.object({
  db: z.object({
    host: z.string().meta({ description: "Database host", cli: { short: "H", valueName: "host" } }),
    port: z.number().int().default(5432).describe("Database port"),
  }),
  tags: z.array(z.string()).default([]).meta({ description: "Tags", cli: { valueName: "tag" } }),
  verbose: z.boolean().default(false).describe("Print every step"),
})

const command = new Command("serve").action(options => {
  const config = decodeOptions(ConfigSchema, options)
  console.log(config)
})

for (const option of toOptions(ConfigSchema)) command.addOption(option)

command.parse()
```

`serve --db-host localhost --tags a,b` prints:

```text
{
  db: { host: 'localhost', port: 5432 },
  tags: [ 'a', 'b' ],
  verbose: false
}
```

`serve --help` prints:

```text
Usage: serve [options]

Options:
  -H, --db-host <host>  Database host
  --db-port <value>     Database port (default: 5432)
  --tags <tag,...>      Tags (default: [])
  --verbose             Print every step
  -h, --help            display help for command
```

A wrong or missing value fails before the action. `serve --db-port abc` and `serve` print:

```text
error: option '--db-port <value>' argument 'abc' is invalid. Invalid input: expected number, received string
error: required option '-H, --db-host <host>' not specified
```

## API

| Function | Gives |
| --- | --- |
| `toOptions(schema)` | An option for every field of an object, for use with `decodeOptions` |
| `decodeOptions(schema, values, { base })` | The object of the schema; `values` are `command.opts()`, or what an action gets |

The options of `toOptions` check each value and require what the schema requires. Defaults and
checks of the whole object, such as `.refine()`, are left to `decodeOptions`, which throws a
`ZodError`. To print it the way Commander prints its own errors:

```typescript
command.action((options, command) => {
  try {
    console.log(decodeOptions(ConfigSchema, options))
  } catch (error) {
    if (error instanceof z.ZodError) command.error(z.prettifyError(error))
    throw error
  }
})
```

`toOptions` gives plain Commander options, so `.env()`, `.conflicts()` and `.implies()` work on them:

```typescript
const options = toOptions(ConfigSchema)
options.find(option => option.attributeName() === "dbHost")?.env("DB_HOST")

for (const option of options) command.addOption(option)
```

Call them before `addOption()`. For a flag Commander looks only at whether the variable is set, so
`VERBOSE=false` turns `--verbose` on.

## Metadata

What a schema cannot say goes under the `cli` key of `.meta()`. TypeScript checks the keys.

| Key | Meaning |
| --- | --- |
| `short` | Letter of the short flag: `"H"` gives `-H` |
| `valueName` | Name of the value in the help: `"host"` gives `<host>`; `value` by default |
| `group` | Heading in the help: `"Database:"`. On an object it goes to all options inside |

`cli: false` leaves a field or a whole object out of the options. Use it for positional arguments,
fields the command line cannot express, and secrets: arguments are visible in the process list. Pass
the values of such fields in `base`.

When several layers of a schema have `cli`, the outer one replaces the inner one.

## How schemas become options

| Schema | Option |
| --- | --- |
| `z.string()`, `z.number()`, `z.bigint()`, `z.date()` | `--name <value>`; the text converts by the type of the schema, so `123` stays a string for `z.string()` |
| `z.boolean()` or a schema that takes `true` and gives a boolean | `--name` with a `--no-name` pair; the help shows the pair when the default is `true` or the flag is required |
| `z.enum()`, `z.literal()` | `--name <value>` with the choices in the help |
| `z.array()`, `z.set()`, `z.tuple()` | `--name <value,...>`, split by commas; `--name ""` is an empty list |
| `z.record()`, `z.map()` | `--name <key=value,...>`: `--limits read=10,write=5` |
| `z.union()` | `--name <value>`; the first variant that takes the value wins |
| `z.preprocess()`, codecs | `--name <value>`; the function or the input side gets the text. A `z.preprocess()` over `z.boolean()` is a flag, and the function gets `true` |
| `z.object()` | Options of its fields: `db.host` is `--db-host` |

The text converts by `decodeText` of
[`@cutticat/zod-extras`](https://www.npmjs.com/package/@cutticat/zod-extras), as in
[`@cutticat/env`](https://www.npmjs.com/package/@cutticat/env), so one schema reads `--tags a,b` and
`TAGS=a,b` the same way. A backslash escapes a comma inside an item; empty items are dropped, except
in a tuple. The help shows a default the way you would type it, and an empty one as `[]` or `''`.

A boolean without a default is required, as in Zod. Give a flag `.default(false)`.

## Config files

`base` is the input to put under the options. The options win, and the schema checks the result.
A `z.record()` adds its keys to the one in `base`, any other value replaces it.

Commander looks for required options before the action, when there is no `base` yet, so leave that
check to `decodeOptions`:

```typescript
for (const option of toOptions(ConfigSchema)) {
  command.addOption(option.makeOptionMandatory(false))
}

// In the action
const config = decodeOptions(ConfigSchema, options, {
  base: { db: { host: "db.local", port: 6432 } },
})
```

Pass the data as it was read. An object that went through the schema already has its defaults, and
its transforms would run twice.

## Limits

- Lists and records of objects, and objects that contain themselves, throw a `TypeError`. Set
  `cli: false` on such a field, or take it as JSON: `JsonStringSchema.pipe(z.array(HostSchema))`
  with `JsonStringSchema` of `@cutticat/zod-extras`.
- A name with `no` as the first word, such as `noColor`, throws: Commander reads `--no-color` as
  `color: false`. Rename the field to `color`.
- A default of a whole object applies only when none of its options is given, as in Zod: with
  `db: DbSchema.default({ host: "a", port: 1 })`, `--db-host b` leaves `db.port` missing. Put the
  defaults on the fields.
- Two fields with the same option, such as `db.host` and `dbHost`, throw.
- A repeated option replaces the previous value.
- Schemas with async checks are not supported.

## Documentation

- [Project structure](./documents/STRUCTURE.md)
- [Scripts](./documents/SCRIPTS.md)
- [Style guide](./documents/STYLE_GUIDE.md)
- [Contributing](./documents/CONTRIBUTING.md)

## Requirements

- Node.js >= 24.14.0
- **commander** 14 or 15 (peer dependency)
- **zod** `^4.1.0` (peer dependency)
