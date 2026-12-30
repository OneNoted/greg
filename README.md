# Greg

A Discord bot that you mention and ask, like `@Greg tldr`. Named after the Nameless Anomaly. Written in [Blood](https://blood-lang.org), runs on Cloudflare Workers, answers with Claude Haiku 5.5 or any model you set while it runs.

He sums up the chat, searches messages and the web, remembers things, reacts to messages, starts polls, attaches files, and helps moderators. For [Wynncraft](https://wynncraft.com) he knows every player, guild and season, who took which territory since 2018, and makes builds that can really be worn. He draws rankings and developments as pictures. He explains things in a few sentences with a drawing: the ones for physics in `lab/desk/figures.py` are worked out from the laws, and he knows what the Advanced Higher course wants. Derivations and notes come as properly typeset pages, as a PDF if somebody asks. He writes and runs Python, checks proofs in Lean, asks Stockfish, and designs posters, cards, 3D scenes and animations in a real browser, with the avatars and pictures that people send. He makes films in full HD the same way, as code, with music and sounds that a small synthesizer in `lab/desk/tune.py` plays to the cuts. From a short screenplay he acts out skits with blocky characters, sets and cuts, see `lab/desk/skit.js`, spoken or sung by voices from a fixed list at ElevenLabs, see `worker/voices.js`, or by an old-fashioned robot voice without a key. No image models and nobody's cloned voice. While he works he shows what it has cost so far. He sees pictures, GIFs and videos, reads threads together with the post they hang on, and can judge an application or a promotion from its card, its votes and the player's record. While he looks things up he shows what he is doing, and the answer takes its place. Tell him how to talk to you and he keeps it as your SOUL.md.

## Use

There is one command, `/greg`, and only you see what it opens.

- **Admins** get the control panel: where he answers, what he may read and do in each server, model, voice, budgets, limits, whom he ignores, and pause. **This channel** has slow mode and a button that makes him forget the chat so far. **Usage** shows tokens and money by day, server and person. **Memories** shows what he remembers about somebody and resets it. The owner of the Discord application always is an admin.
- **Everyone** sees what he remembers about them: facts, how he should talk to them and their last talks, and can delete each of it.

He may join any server, but is silent until an admin opens `/greg` there and presses **Answer here**. If you run your own, turn off **Public Bot** in Discord's developer portal, and leave out the moderation rights in `scripts/discord.sh` if you don't need them.

## Rules in code, not in the prompt

- He uses a channel only if the asker can read it **and** everybody who sees his answer can open it too: every role, everybody who was let in by name, and nobody is assumed. Ask about a private channel inside that channel. The same goes for counts, memories and saved pages.
- He looks into another server only if the owner links it, and only as far as a role that the owner picks can see there.
- Moderation needs the right in Discord, a higher role than the target, and a button that only the asker can press. It is checked again when it is pressed.
- [Clef](https://developers.cloudflare.com/workers-ai/models/clef-flash/) judges each request first. If it can't, he doesn't answer.
- A generous estimate of what a question costs is held back before it starts, and the real price is booked afterwards, so many questions at once can't run away with a budget.
- Programs that he writes run in a [container](https://developers.cloudflare.com/containers/) of their own for each question, without internet, keys or anybody else's files, and it is destroyed afterwards.
- Only admins set rules for how he behaves in a server, in `/greg` or by telling him and pressing a button. Whatever else a chat calls a rule is void. Who is an admin comes from the account, never from what somebody writes.
- Memories and past talks stay in the server they came from. Every question runs in a Durable Object of its own, which is wiped afterwards.
- He can ping up to five people in an answer, never roles or everyone, nobody more than three times an hour, and nobody who told him not to.

## Work on it

Needs Blood, Clang with `wasm-ld`, Podman, [Bun](https://bun.sh), and a checkout of Praxis Durable next to this folder or in `$PRAXIS`. That is the agent runtime, it is not public yet, so for now you can read and change Greg but not build him without it.

```sh
bun install
bun run test
bun run ship
```

`bun run ship` checks, builds and tests side by side, and deploys only if everything passes. Put `CLOUDFLARE_ACCOUNT_ID` into `.env` if you have more than one account. Secrets of the Worker: `DISCORD_TOKEN`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` if you want GPT too, `ODYSSEY_TOKEN` for accounts linked in Odyssey, `ELEVENLABS_API_KEY` for real voices and songs in skits (without it a robot speaks), and `CLOUDFLARE_ACCOUNT` with `CLOUDFLARE_BILLING_TOKEN`, which may only read billing, to see the hosting under **Usage**. `scripts/discord.sh` updates the commands, the icon and the install link. `scripts/guard.py` measures the guard on `tests/guard.json`.

| Folder | |
|---|---|
| `greg` | Everything he decides |
| `gate` | A small Worker of its own that holds the connection to Discord, so that updates of Greg don't cut it |
| `lab` | Another small Worker, with the images for his programs: `desk` has Python, Typst, LaTeX, Chromium and Stockfish, `proof` has Lean and a part of Mathlib. It is only built when it changes |
| `edge` | The same as a WebAssembly module |
| `builds` | Reads, searches, solves and writes WynnBuilder builds, from the format they document and the data they publish |
| `charts` | Draws tables as PNG, in a module of its own. Inter and JetBrains Mono come under the SIL Open Font License |
| `worker` | The connection to Discord, and the Durable Objects |
| `checks` | Access rules, limits and memory, on bsqlite |
| `tests` | The whole Worker against a pretend Discord |

## Where his numbers come from

- [The Wynncraft API](https://docs.wynncraft.com) for players, guilds, leaderboards and seasons.
- `api.seqwawa.com`, only what it shows without a login: linked names, activity, rankings and guild raids.
- [The Sequoia map](https://map.seqwawa.com) for territories now and every capture since 2018.
- Odyssey for the accounts that its members linked there. Those count only in that server.

Every number tool answers in the same form: a short summary, a ranked or dated table, and the picture of it if it helps. He tells who a Discord account is in the game only for people of the server he is asked in.

Only somebody who may see the audit log of a server can ask him about it.

In `/greg` an admin can pick roles under **What I may read**. Then Greg reads, searches, counts and remembers only channels that one of those roles can open, and never the audit log of that server.

## Licence

[MIT](LICENSE). Not affiliated with Wynncraft, WynnBuilder or Discord.
