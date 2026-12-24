import { defineConfig } from "tsdown"

export default defineConfig({
  entry: "./lib/index.ts",
  platform: "node",
  // `.js`, as `exports` says; ESM comes from `type` of package.json
  fixedExtension: false,
  tsconfig: "./tsconfig.build.json",
  dts: true,
})
