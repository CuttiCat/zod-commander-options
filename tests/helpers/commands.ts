import { Command, type Option } from "commander"

/**
 * Creates a command that throws instead of exiting and prints nothing.
 *
 * @param options - Options to add.
 * @returns The command.
 */
export function createCommand(options: readonly Option[]): Command {
  const command = new Command("app").exitOverride().configureOutput({ writeErr: () => {} })
  for (const option of options) command.addOption(option)
  return command
}

/**
 * Parses arguments with a fresh command.
 *
 * @param options - Options of the command.
 * @param argv - Arguments as typed.
 * @returns Result of `command.opts()`.
 * @throws {CommanderError} When Commander rejects the arguments.
 */
export function run(options: readonly Option[], ...argv: string[]): Record<string, unknown> {
  return createCommand(options).parse(argv, { from: "user" }).opts()
}

/**
 * Finds the line of the help about an option.
 *
 * @param options - Options of the command.
 * @param flag - Long flag, `--port`.
 * @returns The line with single spaces, or `undefined` when the help does not show the flag.
 */
export function getHelpLine(options: readonly Option[], flag: string): string | undefined {
  return createCommand(options)
    .configureHelp({ helpWidth: 200 })
    .helpInformation()
    .split("\n")
    .map(line => line.trim().replace(/ +/g, " "))
    .find(line => line.split(/[ ,]+/).includes(flag))
}
