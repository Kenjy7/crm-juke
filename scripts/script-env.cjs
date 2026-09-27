// Loaded with `tsx -r`: env must exist before src/env.ts validates it, and
// Next.js aliases "server-only" at build time, which plain node can't resolve.
require("dotenv").config({ path: ".env.local" });
const Module = require("module");
const original = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === "server-only") return require.resolve("./noop.cjs");
  return original.call(this, request, ...rest);
};
