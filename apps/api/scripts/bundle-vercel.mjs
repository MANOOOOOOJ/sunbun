import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');

/**
 * esbuild plugin that neutralizes jsdom's top-level `require.resolve('./xhr-sync-worker.js')`
 * lookup, which otherwise fails in single-file serverless CJS bundles (DOMPurify HTML
 * sanitization never spawns synchronous XHR workers).
 */
const patchJsdomSyncWorkerPlugin = {
  name: 'patch-jsdom-sync-worker',
  setup(build) {
    build.onLoad({ filter: /jsdom[\\/]lib[\\/]jsdom[\\/]living[\\/]xhr[\\/]XMLHttpRequest-impl\.js$/ }, async (args) => {
      const source = await fs.promises.readFile(args.path, 'utf8');
      return {
        contents: source.replace(
          'require.resolve("./xhr-sync-worker.js")',
          '"" /* patched for serverless bundle */',
        ),
        loader: 'js',
      };
    });
  },
};

async function main() {
  const distDir = path.join(apiRoot, 'dist');
  const entryFile = path.join(distDir, 'vercel.js');
  const finalOutFile = path.join(distDir, 'index.cjs');

  if (!fs.existsSync(entryFile)) {
    throw new Error(`Expected Nest build output at ${entryFile}. Run "npm run build --workspace=@sunbun/api" first.`);
  }

  const result = await esbuild.build({
    entryPoints: [entryFile],
    outfile: 'index.cjs',
    write: false,
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    logLevel: 'info',
    define: {
      'import.meta.url': '__sunbun_import_meta_url',
    },
    banner: {
      js: 'var __sunbun_import_meta_url = require("node:url").pathToFileURL(__filename).href;',
    },
    external: [
      // Native addons and generated Prisma query engine binaries
      'argon2',
      '@prisma/client',
      '.prisma/client',
      // Optional NestJS / Fastify / Swagger peer packages not instantiated in Vercel serverless mode
      '@nestjs/websockets',
      '@nestjs/websockets/socket-module',
      '@nestjs/microservices',
      '@nestjs/microservices/microservices-module',
      'class-transformer',
      'class-validator',
      'cache-manager',
      '@fastify/static',
      '@fastify/view',
      'swagger-ui-dist',
    ],
    plugins: [patchJsdomSyncWorkerPlugin],
  });

  // Replace tsc build tree (notably dist/main.js) with the single prebuilt CJS handler
  // dist/index.cjs so Vercel's prebuilt output scanner deploys the bundled entrypoint
  // rather than raw CommonJS dist/main.js calling require() on ESM @nestjs/common.
  await fs.promises.rm(distDir, { recursive: true, force: true });
  await fs.promises.mkdir(distDir, { recursive: true });
  await fs.promises.writeFile(finalOutFile, result.outputFiles[0].contents);
  console.log(`Prepared Vercel prebuilt handler at ${finalOutFile} (${(result.outputFiles[0].contents.byteLength / 1024 / 1024).toFixed(1)} MB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
