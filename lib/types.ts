import type { FullyUndefinable } from "@cutticat/types"

/** What a schema cannot say about its option. Goes under the `cli` key of `.meta()`. */
export type CliMeta = FullyUndefinable<{
  /** Letter of the short flag: `"p"` gives `-p`. */
  short: string
  /** Name of the value in the help: `"file"` gives `--out <file>`. Defaults to `value`. */
  valueName: string
  /** Heading in the help. On an object it goes to all options inside. */
  group: string
}>

declare module "zod" {
  interface GlobalMeta {
    /** Settings of the command line option. `false` leaves the field out of the options. */
    cli?: CliMeta | false | undefined
  }
}
