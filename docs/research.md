# CodeNames — Competitive Research & Product Direction

_Synthesized from a multi-agent survey of online CodeNames implementations (codenames.plus, Tabletopia/Steam, plus prior knowledge of codenames.game, horsepaste, netgames.io, BGA). Several survey agents were rate-limited; this synthesis + our own agent-browser recon fill the gaps._

## Must-have (table stakes)
- Server-authoritative realtime over PartyKit with delta updates, presence, and automatic reconnection — disconnect or deploy must never destroy a room or drop a player (beats codenames.plus RAM-only daily wipes and Tabletopia silent desync)
- Durable rejoinable rooms keyed by short shareable URL/code; state persisted in PartyKit storage so a refresh, redeploy, or 2-hour gap rejoins exactly where you left off
- Zero-friction entry: create/join with just a nickname, no account, no download, no install; optional account only to unlock history/stats
- In-app structured clue input: spymaster types a clue WORD + NUMBER, server validates (not a board word, single token rules configurable), broadcasts to operatives, logs to clue history — this is THE biggest gap every competitor leaves open in the free/live segment
- Enforced roles and hidden information: exactly-one (configurable) spymaster per team, key card never sent to operatives/spectators over the wire, role permissions enforced server-side so a crafted client can't reveal the board
- Guess-count enforcement: track remaining guesses per turn (n+1 by default, configurable), auto-end turn on wrong/neutral/assassin guess, visible remaining-guesses HUD
- Misclick protection: select-then-confirm flow for tile reveals (especially with the assassin), with a host toggle to disable for fast play; no single-misclick instant loss
- Team management: join red/blue, auto-balance, randomize teams, become spymaster/operative, move players, kick (host) — with clear one-spymaster-per-team enforcement
- Spectator mode: watch without a team, never able to see the key card or leak it; spectators clearly badged in the player list
- Per-turn timer (configurable length and mode: casual/timed), server-driven and synced; clear turn indicator, whose turn, which role acts next
- In-app text chat: separate all-chat and team-only channels, plus an automatic clue/guess game log so the table has a single source of truth without external Discord
- Large curated wordbank with stackable, toggleable decks and a live word-pool counter; safe-for-work default with optional flagged packs gated behind a host toggle
- Win/lose detection and clear end-game screen: winner announcement, full board reveal with team colors, and a one-click Rematch (same teams) and New Game (reshuffle)
- Mobile-first responsive layout: touch-sized tiles, no horizontal overflow, collapsible panels (players/chat/decks) — must be genuinely usable one-handed on a phone
- Accessibility baseline: ARIA roles/labels, keyboard navigation and focus management, colorblind-safe encoding (icons/patterns + text, not hue alone), sufficient contrast, captions for any audio

## Delight features (how we stand out)
- Custom YAML gamemodes as a first-class, shareable artifact — define board size, team/assassin counts, timers, win conditions, special tiles, and rule toggles; import/export/share a mode by link or paste. NO competitor offers this; it is our signature differentiator
- Optional free built-in WebRTC voice/video (opt-in, per-room), so groups never leave the tab — directly beats Tabletopia's $4.99/mo paywall and everyone else's BYO-Discord punt
- Smooth, tasteful juice: spring-based tile flip + color reveal, a subtle pulse on the active team, assassin reveal with a dramatic (but skippable/reduced-motion-aware) effect, and a win celebration (confetti + sound) — versus the totally static codenames.plus and wobbly Tabletopia
- Live clue + guess history panel ('clue log') with per-clue accuracy, so the table can review 'BIRD 3' -> 2 right, 1 neutral; doubles as a shareable game recap
- Rematch-with-same-teams and a lightweight session scoreboard (best-of-N), so a party plays multiple rounds without re-setup — codenames.plus wipes everything on New Game
- Spymaster assist tools (optional, host-toggleable): mark/annotate tiles privately, a private notes scratchpad, and a 'risk' highlight — quality-of-life the spymaster currently does on paper
- Reconnect grace + presence avatars: see who's connected, typing, or AFK; a player who drops gets a 'reconnecting…' shimmer and their seat is held, not destroyed
- Custom deck builder in-UI: paste a word list, name it, save to your account or share via link; combine with official decks and see the live pool count — turns 'custom words' from a server-file edit into a 10-second action
- Theming: light/dark plus a few curated themes via design tokens; a 'high-contrast / colorblind' theme as a real accessibility mode, not an afterthought
- Spectator-friendly broadcast view + shareable post-game recap image/card (board, clues, result) for sharing the game's best moment
- Daily/solo practice modes (operative-from-clues and spymaster-give-clues) for retention between parties, echoing CGE's daily challenge without the account/paywall friction
- Sound design with a mute toggle and per-event volume: tile reveal, correct/wrong, turn change, win/lose stings — all reduced-motion/quiet-mode aware

## UI / UX principles
- Purpose-built clean 2D grid, never a 3D sandbox — the board is the hero: a centered, data-driven (not hardcoded) responsive grid of large legible tiles; emulate codenames.game's clarity, reject Tabletopia's camera entirely
- Mobile-first, fluid layout: design the phone view first, then progressively reveal side panels (players, chat, decks) on larger screens via collapsible drawers; use CSS grid/flex with min/max sizing and clamp() for tile typography — no fixed-pixel widths that overflow (the codenames.plus failure)
- Role-aware view as a deliberate mode: spymaster view tints/encodes ownership with color PLUS icon/pattern PLUS text label (colorblind-safe); operative view stays neutral until reveal; switching role is an explicit, confirmed action
- Information hierarchy on screen at all times: whose turn, which role acts, the active clue (WORD + remaining guesses), and the score/remaining tiles — so no one has to ask 'what's the clue again?'
- Confirmation and reversibility where stakes are high: select -> confirm to reveal; clear, calm destructive-action styling for assassin-adjacent moments; honor a host 'fast mode' that removes confirms for veterans
- Motion with restraint and respect: spring physics for flips/reveals, meaningful transitions only, a real prefers-reduced-motion path that swaps animation for instant state — never motion for motion's sake (Tabletopia wobble) nor zero feedback (codenames.plus)
- Accessibility as a first-class constraint: semantic roles/ARIA on tiles and controls, full keyboard play (arrow-navigate the grid, enter to select, enter to confirm), visible focus rings, 4.5:1 contrast, never encode state by hue alone
- Design-token system (color, spacing, radius, motion) driving light/dark/high-contrast themes; a single source of truth so theming and a11y modes are flips, not rewrites
- Optimistic UI with server reconciliation: reflect the local action instantly, reconcile against the authoritative PartyKit broadcast, and surface a clear, non-silent indicator if state diverges or you're reconnecting (fixes Tabletopia's silent desync)
- Latency and presence visibility: connection status, per-player presence/typing/AFK, and a graceful 'reconnecting…' state so realtime feels trustworthy, not flaky
- Empty/edge states designed, not afterthoughts: clean lobby, 'waiting for spymaster', 'team needs a spymaster', spectator view, and post-game recap all get intentional layouts
- Touch ergonomics: 44px+ targets, thumb-reachable primary actions (end turn, confirm) anchored at the bottom on mobile, swipe-to-open chat/players drawers

## Full configuration surface
- Room: name, optional password/private toggle, shareable code/URL, max players, host transfer, lock room
- Identity: nickname (longer than 10-char cap), optional avatar/color, optional account link for history
- Gamemode selection: pick a built-in mode or load a custom YAML mode; per-room override of any rule below
- Board: grid size (5x5 default; 4x4, 6x6, 7x5, etc.), total tile count derived or explicit
- Tile distribution: words-per-team (e.g. 9/8 default), neutral count, assassin count (0..n), starting-team determination (random/fixed)
- Teams: number of teams (2 default; support 3+ for variants), one-spymaster-per-team enforcement on/off, max spymasters, auto-balance, randomize
- Roles: spymaster/operative assignment, allow role switching mid-game on/off, spectators allowed on/off
- Clues: require structured clue input, allow/forbid multi-word clues, allow number 0 and 'infinity', validate clue not on board, clue word length limits
- Guessing: guess cap rule (n+1 default / exactly n / unlimited), allow extra guess from previous turn on/off, end-turn-on-neutral on/off, misclick confirmation on/off
- Timers: mode (casual/timed), per-turn length, separate spymaster (clue) timer, per-guess timer, total game cap, auto-pass at 0
- Difficulty / variants: hard mode (hide assassin from spymaster), assassin-as-instant-loss vs penalty, neutral penalties, fog/special-tile rules
- Decks/words: stackable official decks (toggle each), SFW/NSFW gate, custom pasted/imported decks, per-deck enable, live word-pool counter, language selection
- Presentation: theme (light/dark/high-contrast/curated), sound on/off + volume, animation/reduced-motion, board label size
- Communication: text chat on/off, team-chat on/off, voice/video on/off, clue-log visibility
- Persistence: keep room alive after empty (duration), allow rejoin, save match history (if account)
- Spectators: allow, cap count, restrict chat, broadcast view toggle
- Host controls: kick/move players, force-randomize, pause/resume, reset board, end game, change any config mid-lobby

## Custom gamemode ideas
- Classic (5x5, 9/8/7/1, two teams, n+1 guesses, casual) — the faithful baseline shipped as a default YAML mode
- Duet / Co-op: two players cooperate against a timer and a set of assassins, shared key with asymmetric info — matches official Duet, expressed purely in YAML config
- Triple Threat: 3+ teams on a larger board (e.g. 7x5) with per-team word counts and multiple assassins — only possible because board/team counts are configurable
- Hardcore: hard mode (assassin hidden from spymaster) + strict exactly-n guesses + per-clue spymaster timer + short turn timer — pure rule-toggle composition
- Blitz: small 4x4 board, short timers, no confirmation, fast turns — a quick mobile-friendly format
- Sudden Death / High Stakes: extra assassins and end-turn-on-any-neutral, win condition tuned for tension
- Marathon: 6x6 or 7x7 board, larger word pool, longer timers — a long-session party mode
- Mirror/Twist (VIP-style): special-tile rules (e.g. a 'swap' tile that flips team ownership, a 'double' tile worth two) defined declaratively in YAML special-tiles block
- Themed-deck modes: ship gamemodes bundled with curated decks (movies, sci-fi, food, emoji) so 'mode' = rules + words together, shareable as one file
- Solo Practice — Operative: AI/preset clues, guess from clues, scored; Solo Practice — Spymaster: give clues to a simulated operative — retention loop without account/paywall
- Assassin-Free / Family mode: 0 assassins, gentle penalties, larger neutral pool — onboarding/kid-friendly default
- Custom-from-scratch: the YAML editor itself as a 'mode' — host tweaks every field live in the lobby, validates against schema, shares the resulting mode by link

## How WE win vs every surveyed site
- vs codenames.plus: it is abandoned (dead domain, 2018 deps, security advisories) and has NO in-app communication, NO clue input, no guess enforcement, no reconnect, and overflows on phones. We win by shipping integrated clue input + chat + (optional) voice, enforced roles/guesses, PartyKit reconnect/persistence, a mobile-first accessible UI, and being actively maintained — outclassing it on literally every axis while keeping its good ideas (no-login flow, stackable decks + live pool counter, hard mode)
- vs Tabletopia Codenames: we replace the clunky free-3D camera and wobbly physics with a purpose-built clean 2D grid; replace its fragile sandbox-hack hidden info with a true server-enforced spymaster permission model (key card never leaves the server); make voice/video free and opt-in instead of $4.99/mo subscriber-gated; keep rooms persistent and rejoinable instead of self-deleting free rooms after 20 minutes; and deliver real mobile instead of freezes and 50%-load stalls — all with no account required
- vs CGE Steam app (884670): it is async-first (24h turns), requires a CGE account, is paid, gated behind unlock/level/VIP grind, and was effectively pre-launch with zero reviews. We win for the LIVE party use-case: instant accountless real-time rooms you spin up right now, free, with the snappy room flow async can't provide — while borrowing its retention ideas (daily/solo practice, light progression) WITHOUT the account/paywall/grind
- vs codenames.game (the real free-browser bar): it nails accountless URL-join, 44 languages, custom uploads, and 64 players — but punts voice/video to external tools and offers no custom rule/gamemode authoring. We win by adding integrated free voice + the YAML custom-gamemode system + persistent rejoinable rooms + an in-app clue log + richer host config (timers, assassin counts, board size) on top of matching its zero-friction baseline
- The unowned sweet spot we capture: instant, accountless, real-time, mobile-first rooms + true enforced spymaster/operative permissions + persistent rejoinable state + optional free built-in voice + in-app custom decks + deep host config + shareable custom YAML gamemodes — no surveyed product offers more than a subset; hitting all of it is the moat
- Polish + trust as a feature: server-authoritative state with visible reconnect/presence and NO silent desync (Tabletopia's flaw), tasteful juice and sound where everyone else is either static or wobbly, and genuine accessibility/colorblind support that none of them deliver

## Pitfalls to avoid
- Do NOT broadcast the full game state (including the key card) to every client — codenames.plus sends the entire board to all clients with team injected; the key card must never reach operatives/spectators over the wire or a crafted client trivially cheats. Enforce hidden info server-side
- Do NOT make hidden information a UI/sandbox trick (Tabletopia's fragile hand/flip hack where a misclick reveals the key). Roles and key-card secrecy must be a first-class server permission model
- Do NOT keep state in server RAM only — codenames.plus loses rooms on its daily restart and Tabletopia self-deletes free rooms in 20 minutes. Persist room state (PartyKit storage) and support rejoin/reconnect, or every deploy/disconnect is a regression
- Do NOT leave guess counts and spymaster counts unenforced (codenames.plus honor-system n+1, unlimited spymasters, even same-team spymasters). Enforce role/team/guess rules server-side
- Do NOT allow single-misclick instant loss — instant tile flips on the assassin with no confirm or undo are a known codenames.plus pain point. Provide confirm-to-reveal with a host fast-mode toggle
- Do NOT ship desktop-only fixed-pixel layouts (codenames.plus overflows below ~950px). Mobile-first or it's unusable for half the party
- Do NOT encode state by color/hue alone (codenames.plus has zero a11y). Use icon/pattern/text + color, ARIA, keyboard, and contrast from day one — retrofitting a11y is expensive
- Do NOT paywall core social features (Tabletopia's voice). Free, opt-in voice/video or none; never gate the party behind a subscription
- Do NOT silently desync (Tabletopia diverges with no error notice). Use optimistic UI WITH server reconciliation and a visible reconnect/diverge indicator so realtime feels trustworthy
- Do NOT require an account for the core live experience (CGE/Tabletopia friction). Accountless by default; accounts only unlock optional history/decks
- Do NOT over-index on async/turn-windows (CGE's model) for the live-party use case — the snappy real-time room is the whole point; async can be a secondary mode, not the spine
- Do NOT bloat the bundle/load (codenames.plus ships 400KB of unused p5.js; Tabletopia is heavy 3D). Keep the client lean for fast first load, especially on mobile networks
- Do NOT call it 'custom words' if users must edit server files (codenames.plus). Real custom decks = paste/import/save in the UI in seconds, or don't claim it
- Do NOT let the YAML gamemode system become an injection/abuse vector or a way to crash the room — validate against a strict schema, bound sizes (board, words, timers), sandbox parsing, and reject malformed/oversized configs gracefully
- Do NOT wipe everything on New Game with no rematch/history (codenames.plus). Preserve teams for rematch and keep a session scoreboard and clue log
- Do NOT add power-up/progression grind that alienates purists (CGE risk) — keep classic play pristine; make metagame/progression strictly optional and cosmetic

## Feature matrix

| Feature | codenames.plus (dead clone) | Tabletopia module | CGE Steam app (884670) | codenames.game (official browser) | OUR TARGET |
|---|---|---|---|---|---|
| Realtime engine | Socket.IO, full-state broadcast, no reconnect | 3D sandbox sync, silent desync | Async (24h turns) | URL-join live grid | PartyKit, delta updates, reconnect + presence |
| In-app clue input | NONE (speak out loud) | NONE (out loud) | Yes | Yes | Yes — structured clue word + number, validated |
| Guess tracking / n+1 cap | Honor system only | Loose/unenforced | Enforced | Enforced | Enforced, with remaining-guesses HUD |
| Text chat | None | Yes (text) | n/a (async) | None (BYO) | Yes — team + all-chat, clue log |
| Voice/video | None | Paywalled $4.99/mo | None | BYO external | Optional WebRTC, free, opt-in |
| Spymaster role enforcement | None (any # of SMs) | Sandbox hack (fragile) | True roles | True roles | True per-team permission model, hidden-info safe |
| Spectator mode | None | Watch-only seats | n/a | n/a | Yes — true spectators, can't leak key |
| Misclick protection | None (instant flip) | Misclick reveals key | Confirm | Confirm | Tap-to-select + confirm, optional |
| Custom words via UI | No (edit .txt) | No | Friendly matches | Uploads | Yes — paste/import lists, save decks |
| Custom gamemodes | No | No | Preset only | Duet only | YES — YAML-defined modes (key differentiator) |
| Board size config | Locked 5x5 | Fixed | Fixed | Fixed | Configurable (5x5, 4x4, 6x6, 7x5...) |
| Team/assassin counts | Locked 9/8/1 | Fixed | Fixed | Fixed | Configurable per gamemode |
| Timer | Per-turn slider 0.5-5m | Generic | Async windows | n/a | Per-turn + per-clue + per-game, configurable |
| Persistence / rejoin | RAM only, daily wipe | Free rooms self-delete 20m | Cloud (account) | Session | Durable rooms (PartyKit storage), rejoin by link |
| Accounts required | No | Yes (Tabletopia) | Yes (CGE) | No | No (optional account for history) |
| Mobile | Overflows <950px | Freezes, 50% load stalls | Built for mobile, unproven | Responsive + native apps | Mobile-first responsive, touch tiles |
| Accessibility | Zero (color-only) | Poor | Captions, 9 langs | 44 langs | ARIA, colorblind patterns, keyboard, focus mgmt |
| Game history / rematch | None | None | Career stats | Limited | Match history, rematch-same-teams, scoreboard |
| Animations / juice | None (static) | Wobbly physics | Comic art | Clean 2D | Tile-flip, reveal, win confetti, sound (opt) |
| Word pool counter / stacking | Yes (live count) | n/a | Collections | Yes | Yes — stackable decks + live count |
| Hard mode (hide assassin) | Yes | No | VIP twists | No | Yes, plus many gamemode-driven variants |
| Theming / light mode | None (dark only) | Generic | Fixed | Clean | Light/dark + theme tokens |
