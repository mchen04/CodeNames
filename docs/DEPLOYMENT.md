# Deployment

## Status

| Piece | Status | URL |
|---|---|---|
| **Client (Vercel)** | ✅ Live | https://codenames-rho-smoky.vercel.app |
| **Realtime server (PartyKit)** | ⛔ Blocked by PartyKit's platform (see below) | — |
| **GitHub** | ✅ Pushed | https://github.com/mchen04/CodeNames |

The static client is deployed and fully renders (home, mode picker, wordbank counts, custom-YAML editor, how-to-play, themes). **Live multiplayer is not yet playable** because the realtime backend could not be deployed — see below. Until a backend is reachable, opening a room shows a "Can't reach the realtime server" message. The whole app runs and plays perfectly **locally** (`npm run dev`), which is how it was verified (headless multiplayer sims + agent-browser across viewports).

## The PartyKit blocker

`npx partykit deploy` currently fails for everyone with:

```
Error: You have exceeded the limit of 10000 Workers custom domains on zone 'partykit.dev'.
```

This is a **platform-side limit on PartyKit's shared `partykit.dev` zone** (a hard Cloudflare cap of 10,000 custom domains per zone), not a problem with this project — the server builds and bundles fine (`Build succeeded` before the domain step), and the identical code passes the local multiplayer sims. `--preview` hits the same cap. It is outside this repo's control.

## Getting realtime live — two paths

### Path A — retry PartyKit later (simplest)

When PartyKit frees zone capacity:

```bash
npm run gen
npx partykit deploy          # → https://codenames.<user>.partykit.dev
```

Then point the deployed client at it and redeploy:

```bash
vercel env add VITE_PARTYKIT_HOST production   # value: codenames.<user>.partykit.dev
vercel --prod --scope <your-team>
```

(The client already falls back to `codenames.mchen04.partykit.dev` when no env is set, so once that host exists it connects automatically on the next build.)

### Path B — self-host on your own Cloudflare (robust, recommended)

PartyKit runs on Cloudflare Durable Objects, so the same server can run on your own
Cloudflare account via [`partyserver`](https://github.com/cloudflare/partyserver) +
`wrangler` (its `Server` API is a drop-in for `party/server.ts`'s `Party.Server`):

```bash
npx wrangler login                       # one interactive step
# add partyserver + a wrangler.jsonc with a Durable Object binding for CipherServer
npx wrangler deploy                      # → https://codenames.<subdomain>.workers.dev
```

Then set `VITE_PARTYKIT_HOST` to the `workers.dev` host and redeploy the client as in Path A.

> Full research on self-hosting (partyserver vs PartyKit cloud-prem, Cloudflare's free Durable Objects tier, and the exact port for our server) is in **[docs/self-hosting.md](self-hosting.md)**. TL;DR: `partyserver` → free `*.workers.dev`, no domain, no credit card.

## Local development (fully working)

```bash
npm install
npm run dev        # Vite client + PartyKit server together
```

Open the printed URL, **Create a room**, and open the link in a second tab/device to play. To drive a full game headlessly (and assert the engine + the hidden-information security model):

```bash
node scripts/sim-game.mjs    # 4-bot full game + key-leak security assertion
node scripts/sim-coop.mjs    # cooperative mode
```
