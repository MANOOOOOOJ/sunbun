// Entrypoint for Vercel Services (`apps/api`) loading the esbuild CJS bundle emitted to
// `dist/index.cjs` (preserving tsc decorator metadata while avoiding ERR_REQUIRE_ESM on NestJS v12).
// Pre-require native/Prisma packages so @vercel/nft always traces query engines and native bindings.
require('@prisma/client');
require('argon2');
const compiled = require('./dist/index.cjs');
const handler = compiled.default || compiled;

module.exports = handler;
module.exports.default = handler;
