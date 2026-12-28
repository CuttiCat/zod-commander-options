# @cutticat/zod-commander-options structure

> File and directory organization of `@cutticat/zod-commander-options`

## Contents

- [Overview](#overview)
- [Root directory](#root-directory)
- [Public API](#public-api)
- [Configuration](#configuration)

## Overview

ESM TypeScript library built with [tsdown](https://tsdown.dev/). Source lives in `lib/`, tests in
`tests/`, build output in `dist/`. There is one entry.

`toOptions` and `decodeOptions` both start from `getFields`, which walks the object schema. The first
makes an option from every field. The second puts the values back by the same paths and then adds
the empty objects that the schema requires.

Texts convert by `decodeText` and `encodeText` of `@cutticat/zod-extras`, the same as in
`@cutticat/env`. What a text means for a schema is decided there, not here.

## Root directory

- `zod-commander-options/`
  - `lib/` — library source
    - `options.ts` — `toOptions`: options of Commander from schemas
    - `decoding.ts` — `decodeOptions`: values of the options back into the object of a schema
    - `types.ts` — `CliMeta` and the `cli` key it adds to the metadata of Zod
    - `internal/` — not exported from the package
      - `fields.ts` — walks an object schema and lists its fields with the names of their options
      - `schemas.ts` — answers questions about one schema: metadata, default, required or not,
        flag or value
      - `help.ts` — what the help shows about a value: its name, default and choices
  - `tests/` — Node.js test runner, native type stripping; mirrors `lib/`
    - `helpers/commands.ts` — a command that throws instead of exiting, and its help by lines
    - `types.test.ts` — compile-time checks of the parsed type and the metadata
  - `documents/` — Documentation
  - `dist/` — Build artifacts (generated, not committed)
  - `package.json`
  - `tsconfig.json`
  - `tsconfig.build.json`
  - `tsdown.config.ts`
  - `biome.json`
  - `gitflic-ci.yaml`
  - `pnpm-workspace.yaml`
  - `.markdownlint.json`
  - `.editorconfig`
  - `.gitignore`
  - `.gitattributes`
  - `.husky/` — git hooks (`pre-commit`, `pre-push`), installed by `pnpm install`
  - `.vscode/`
    - `settings.json` — shared editor settings
    - `extensions.json` — recommended VS Code extensions
  - `LICENSE.txt`
  - `README.md`

## Public API

- `toOptions(schema)` — an option for every field of an object
- `decodeOptions(schema, values, { base })` — the object of the schema
- `CliMeta`, `DecodeOptionsOptions` — types

## Configuration

- **package.json** `imports` — subpath import `#/*` → `./lib/*`; tests import
  the code under test through it
- **package.json** `exports` — a single `./dist/index.js`; TypeScript finds
  `index.d.ts` next to it
- **tsconfig.json** — TypeScript 7 for `lib/` and `tests/`; `.ts` import
  extensions and erasable syntax only, so Node.js runs the sources as is;
  `lib` matches the `engines.node` floor and moves with it
- **tsconfig.build.json** — extends tsconfig, `lib/` only, with
  `isolatedDeclarations` for the production build
- **tsdown.config.ts** — entry `lib/index.ts`, output `dist/`, ESM + `.d.ts`, Node.js only
- **biome.json** — lint, format and import order (Markdown formatter off); the rules it
  enforces are listed in [STYLE_GUIDE.md](STYLE_GUIDE.md#checked-by-tools)
- **pnpm-workspace.yaml** — pnpm settings: permissions for dependencies
  (`allowBuilds`, agent skills); tsdown skills are denied; `@cutticat/*` skips the
  one-day `minimumReleaseAge` delay, since our own CI publishes it
- **.markdownlint.json** — Markdown line length **100** (MD013); see
  [STYLE_GUIDE.md](STYLE_GUIDE.md#markdown)
- **.vscode/settings.json** — shared VS Code settings
- **.vscode/extensions.json** — Biome, markdownlint and TypeScript 7
  recommendations
- **gitflic-ci.yaml** — lint → test/build → publish on git tag
