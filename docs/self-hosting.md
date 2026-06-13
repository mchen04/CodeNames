# Self-hosting the realtime backend (research)

**Question:** can we run our own PartyKit-style realtime server instead of relying on PartyKit's (currently full) shared platform?

**Answer: yes — two free paths, both on our own Cloudflare account, both with no credit card.** PartyKit was acquired by Cloudflare (April 2024) and is just Cloudflare Workers + Durable Objects under the hood, so we can host the exact same architecture ourselves.

## The two options

| Path | Code change | Needs a domain? | URL you get | Auth to deploy |
|---|---|---|---|---|
| **A. `partyserver` + `wrangler`** ⭐ | small port (`Party.Server` → `Server`) | ❌ no | free `*.workers.dev` | `wrangler login` *or* a Cloudflare API token |
| **B. PartyKit "cloud-prem"** | none (keep current code) | ✅ yes — a domain on Cloudflare | `partykit.yourdomain.com` | `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` |

Both run on **Cloudflare's free Durable Objects tier** and the **PartyKit platform fee is $0 for cloud-prem**.

### A. partyserver (recommended for us)
[`partyserver`](https://github.com/cloudflare/partykit/blob/main/packages/partyserver/README.md) is Cloudflare's official library for PartyKit-style servers on plain Workers. It deploys to a **free `*.workers.dev` URL** via `wrangler deploy` — **no custom domain required** — which is exactly why it fits us today. The `partysocket` **client stays unchanged**.

### B. PartyKit cloud-prem (zero code change, but needs a domain)
`npx partykit deploy --domain partykit.yourdomain.com` with your Cloudflare account ID + API token deploys our **current code untouched** to your Cloudflare account. The catch: the docs only support a **custom domain you already own on Cloudflare** — there's no documented free `workers.dev` option. So this is the best path *once we have a domain*; until then, use A.

## Cost — genuinely free

Cloudflare put **Durable Objects on the Workers Free plan in April 2025** (SQLite-backed only). Free allowances (per month): ~3M requests, ~390K GB-s compute, **5 GB SQLite storage**, ~150M rows read, ~3M rows written. SQLite-storage billing starts Jan 2026 **but Free-plan users are not charged for storage**. No credit card to sign up for the Workers Free plan. A hobby CodeNames game uses a tiny fraction of this → **effectively $0 forever**.

## What porting Cipher to partyserver involves

Our `party/server.ts` already keeps all game *rules* in `shared/engine.ts`, so the port only touches the thin I/O layer:

1. **Server class** — `implements Party.Server` → `extends Server` (from `partyserver`); lifecycle hooks (`onStart`, `onConnect(conn, ctx)`, `onMessage`, `onClose`) are the same shape.
2. **Room handle → `this`** — `this.room.broadcast` → `this.broadcast`, `this.room.getConnections()` → `this.getConnections()`, `this.room.getConnection(id)` → `this.getConnection(id)`, `this.room.id` → `this.name`.
3. **Storage** — `this.room.storage.*` → `this.ctx.storage.*` (same `get`/`put`/`setAlarm`/`deleteAlarm` API).
4. **Alarm** — the `onAlarm()` method → the Durable Object `alarm()` method.
5. **Entry + config** — add a `fetch` handler using `routePartykitRequest(request, env)` and a `wrangler.jsonc`:
   ```jsonc
   {
     "name": "cipher",
     "main": "party/server.ts",
     "compatibility_date": "2024-11-01",
     "durable_objects": { "bindings": [{ "name": "CipherServer", "class_name": "CipherServer" }] },
     "migrations": [{ "tag": "v1", "new_sqlite_classes": ["CipherServer"] }]
   }
   ```
6. **Client** — `partysocket` is unchanged; the room URL prefix maps the binding name to kebab-case (`CipherServer` → `cipher-server`). Point `VITE_PARTYKIT_HOST` at the `*.workers.dev` host.

This is a contained change (~1 hour) and is **verifiable locally with `wrangler dev` — no Cloudflare login needed for local testing**. The only step that needs auth is the final `wrangler deploy` (a one-time `wrangler login` or an API token).

## Recommendation

- **Now (no domain):** port to **partyserver** → deploy free to `*.workers.dev`.
- **Later (if you get a domain):** PartyKit **cloud-prem** keeps the code identical.
- Keep the current PartyKit-hosted path as a third fallback for when their shared zone frees up (the client already falls back to `codenames.mchen04.partykit.dev`).

## Sources
- [Deploy PartyKit to your own Cloudflare account (cloud-prem)](https://docs.partykit.io/guides/deploy-to-cloudflare/)
- [partyserver — README](https://github.com/cloudflare/partykit/blob/main/packages/partyserver/README.md)
- [Durable Objects on the Workers Free plan (changelog, 2025-04-07)](https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier/)
- [Durable Objects pricing & limits](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [PartyKit is joining Cloudflare](https://blog.partykit.io/posts/partykit-is-joining-cloudflare/)
- [How PartyKit works](https://docs.partykit.io/how-partykit-works/)
