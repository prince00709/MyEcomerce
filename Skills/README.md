# Agent Skills Bundle

Portable skill pack for Cursor (and Claude / other agents). Copy this whole `Skills/` folder into any project root, then install with **one command**.

## One-command install

From the **project root** (the folder that contains `Skills/`):

```bash
node Skills/install.mjs
```

Windows:

```bat
Skills\install.cmd
```

macOS / Linux:

```bash
sh Skills/install.sh
```

Or via npm (if the host project has the script):

```bash
npm run skills:install
```

### Options

```bash
node Skills/install.mjs --dry-run
node Skills/install.mjs --clean
node Skills/install.mjs --targets=cursor,claude,agents
```

## What gets installed

| Package | Skills land in |
| --- | --- |
| **Impeccable** | design craft / critique / polish / animate UI |
| **Emil Kowalski motion** | `animate`, `review-animations`, `choreograph`, … |
| **Taste skill** | visual taste / anti-slop guidance |
| **Frontend design** | frontend design skill |
| **Krea** | `krea-motion`, `krea-generate`, … |

Default targets:

- `.cursor/skills/` (Cursor)
- `.claude/skills/` (Claude Code)

A manifest is written to `.cursor/skills-installed.json`.

## Use in another project

1. Copy the entire `Skills/` directory into the other project root.
2. Run `node Skills/install.mjs`.
3. Reload the editor / agent.
4. Optional: `/impeccable init` for product design context.

## Learn / apply on this Wedding Bonanza project

After install, prefer these for invite UI work:

- **impeccable** — layout, polish, critique, adapt, typeset
- **animate** / **review-animations** / **improve-animations** — motion (GSAP, CSS)
- **taste-skill** / **frontend-design** — visual direction and anti-generic UI
- **krea-motion** — motion/video asset workflows when generating media

For this invite specifically: keep the locked palace hero composition; refine scroll sections, couple tableau float, and closing blend with the design skills above.
