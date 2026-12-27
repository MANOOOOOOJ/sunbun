# Hosting Blueprints (No Secrets Committed)

Sunbun is a **Node.js (Next.js + NestJS) + PostgreSQL + Redis** application.
Static PHP hosts (such as InfinityFree / `filemanager.ai` `htdocs`) and constrained WASM/QuickJS runtimes cannot execute Node.js native modules (`argon2`, Prisma query engine, Next.js SSR).

| Platform | Config File | Notes |
| --- | --- | --- |
| **Single-Container Docker** (Render Free Web Service, Koyeb, Railway, Fly.io) | `Dockerfile` + [`render.single.yaml`](./render.single.yaml) | **Easiest:** Runs storefront + API + `/studio-nisha-ops` on one `$PORT` using external Neon PostgreSQL + Upstash Redis; auto-migrates & seeds empty catalog on startup |
| **Render (Split API + Web)** | [`render.yaml`](./render.yaml) | Provisions separate PostgreSQL, Redis, API, and Web services (set `API_INTERNAL_URL` on `sunbun-web`) |
| **Railway (API)** | [`railway.json`](./railway.json) | Builds [`Dockerfile.api`](../docker/Dockerfile.api) (`runner`) or deploy root `Dockerfile` for single-service mode |
| **Vercel (Frontend)** | [`vercel.json`](./vercel.json) | Deploys `@sunbun/web`; set `API_INTERNAL_URL` and `NEXT_PUBLIC_API_BASE_URL=/api/v1` |
| **Netlify (Frontend)** | [`../../netlify.toml`](../../netlify.toml) | Deploys `@sunbun/web`; requires `API_INTERNAL_URL` pointing to hosted `@sunbun/api` and `NEXT_PUBLIC_API_BASE_URL=/api/v1` |

Use `.env.example` locally and [`../env/.env.production.example`](../env/.env.production.example) as a checklist for environment variables entered into your host's Secrets / Env dashboard. Never commit `.env` files to Git.
