#!/usr/bin/env node
/**
 * Install all bundled agent skills into the host project.
 *
 * Usage (from project root, after copying the Skills/ folder):
 *   node Skills/install.mjs
 *   node Skills/install.mjs --dry-run
 *   node Skills/install.mjs --targets=cursor,claude
 *   node Skills/install.mjs --clean
 *
 * Or:
 *   npm run skills:install
 *   Skills/install.cmd   (Windows)
 *   sh Skills/install.sh (macOS/Linux)
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SKILLS_ROOT = __dirname
const PROJECT_ROOT = path.resolve(SKILLS_ROOT, '..')
const catalogPath = path.join(SKILLS_ROOT, 'catalog.json')

const args = new Set(process.argv.slice(2))
const dryRun = args.has('--dry-run')
const clean = args.has('--clean')
const help = args.has('--help') || args.has('-h')

function parseTargetsFlag() {
  const raw = process.argv.find((a) => a.startsWith('--targets='))
  if (!raw) return null
  return raw
    .slice('--targets='.length)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function die(msg, code = 1) {
  console.error(`\n✖ ${msg}\n`)
  process.exit(code)
}

function log(msg) {
  console.log(msg)
}

function exists(p) {
  try {
    fs.accessSync(p)
    return true
  } catch {
    return false
  }
}

function ensureDir(dir) {
  if (dryRun) return
  fs.mkdirSync(dir, { recursive: true })
}

function rmrf(dir) {
  if (!exists(dir)) return
  if (dryRun) {
    log(`  [dry-run] remove ${dir}`)
    return
  }
  fs.rmSync(dir, { recursive: true, force: true })
}

function copyDir(src, dest) {
  if (dryRun) {
    log(`  [dry-run] copy ${path.relative(PROJECT_ROOT, src)} → ${path.relative(PROJECT_ROOT, dest)}`)
    return
  }
  fs.cpSync(src, dest, { recursive: true, force: true })
}

function walkSkillMd(rootDir, patternHint) {
  /** Collect directories that contain SKILL.md, respecting simple package layouts. */
  const found = []
  if (!exists(rootDir)) return found

  const stack = [rootDir]
  while (stack.length) {
    const dir = stack.pop()
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }
    const hasSkill = entries.some((e) => e.isFile() && e.name === 'SKILL.md')
    if (hasSkill) {
      found.push(dir)
      continue
    }
    for (const e of entries) {
      if (!e.isDirectory()) continue
      const name = e.name
      // Skip heavy / duplicate agent mirrors inside impeccable
      if (
        [
          'node_modules',
          '.git',
          'tests',
          'demos',
          'docs',
          'crates',
          'cli',
          'ui',
          'vscode',
          'browser-bundle',
          'extension',
          'workspace',
          'plugin',
          'cursor-plugin',
        ].includes(name)
      ) {
        continue
      }
      // Prefer canonical .cursor copy of impeccable; skip other agent mirrors
      if (
        patternHint === 'impeccable-skip-mirrors' &&
        [
          '.agent',
          '.agents',
          '.claude',
          '.codex',
          '.devin',
          '.dsh',
          '.gemini',
          '.github',
          '.hermes',
          '.kiro',
          '.omp',
          '.opencode',
          '.pi',
          '.qoder',
          '.rovodev',
          '.trae',
          '.trae-cn',
          '.veto',
          '.vibe',
          '.claude-plugin',
          '.cursor-plugin',
          '.impeccable',
          '.cargo',
          '.config',
        ].includes(name)
      ) {
        continue
      }
      stack.push(path.join(dir, name))
    }
  }
  return found
}

function resolvePackageSources(pkg) {
  const results = []

  if (pkg.source) {
    const src = path.join(SKILLS_ROOT, pkg.source)
    if (!exists(path.join(src, 'SKILL.md'))) {
      log(`  ! skip ${pkg.id}: missing ${pkg.source}/SKILL.md`)
      return results
    }
    results.push({ src, name: pkg.installAs || path.basename(src) })
    return results
  }

  if (pkg.sourceGlob) {
    // Lightweight glob: support "pkg/**/SKILL.md" and "pkg/*/SKILL.md"
    const parts = pkg.sourceGlob.replace(/\\/g, '/').split('/')
    const basePkg = parts[0]
    const base = path.join(SKILLS_ROOT, basePkg)
    const skillDirs = walkSkillMd(
      base,
      pkg.id === 'impeccable' ? 'impeccable-skip-mirrors' : undefined,
    )

    for (const dir of skillDirs) {
      // For KreaMotion, skip nested evals / non-skill noise
      const rel = path.relative(SKILLS_ROOT, dir).replace(/\\/g, '/')
      if (rel.includes('/evals/') || rel.includes('/tests/')) continue
      results.push({ src: dir, name: path.basename(dir) })
    }
    return results
  }

  return results
}

function installSkill(src, destRoot, name) {
  const dest = path.join(destRoot, name)
  if (clean) rmrf(dest)
  copyDir(src, dest)
  return dest
}

function writeManifest(installed) {
  const out = {
    installedAt: new Date().toISOString(),
    projectRoot: PROJECT_ROOT,
    skillsRoot: SKILLS_ROOT,
    dryRun,
    skills: installed,
  }
  const manifestPath = path.join(PROJECT_ROOT, '.cursor', 'skills-installed.json')
  if (dryRun) {
    log(`  [dry-run] write ${path.relative(PROJECT_ROOT, manifestPath)}`)
    return
  }
  ensureDir(path.dirname(manifestPath))
  fs.writeFileSync(manifestPath, JSON.stringify(out, null, 2))
}

function main() {
  if (help) {
    console.log(`
Install all Skills/* agent skills into this project.

  node Skills/install.mjs
  node Skills/install.mjs --dry-run
  node Skills/install.mjs --clean
  node Skills/install.mjs --targets=cursor,claude,agents

Copy the entire Skills/ folder into another project root, then run the same command.
`)
    return
  }

  if (!exists(catalogPath)) die(`catalog.json not found at ${catalogPath}`)
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'))

  const targetFlag = parseTargetsFlag()
  const targets = catalog.targets.filter((t) =>
    targetFlag ? targetFlag.includes(t.id) : t.default,
  )
  if (!targets.length) die('No install targets selected')

  log(`\nSkills installer`)
  log(`  project : ${PROJECT_ROOT}`)
  log(`  bundle  : ${SKILLS_ROOT}`)
  log(`  targets : ${targets.map((t) => t.id).join(', ')}`)
  if (dryRun) log(`  mode    : dry-run`)
  if (clean) log(`  mode    : clean reinstall`)
  log('')

  const installed = []

  for (const pkg of catalog.packages) {
    log(`→ ${pkg.label}`)
    const sources = resolvePackageSources(pkg)
    if (!sources.length) {
      log(`  (nothing found)\n`)
      continue
    }

    for (const { src, name } of sources) {
      for (const target of targets) {
        const destRoot = path.join(PROJECT_ROOT, target.dir)
        ensureDir(destRoot)
        const dest = installSkill(src, destRoot, name)
        installed.push({
          package: pkg.id,
          name,
          target: target.id,
          from: path.relative(PROJECT_ROOT, src).replace(/\\/g, '/'),
          to: path.relative(PROJECT_ROOT, dest).replace(/\\/g, '/'),
        })
        log(`  ✓ ${name} → ${target.dir}/${name}`)
      }
    }
    log('')
  }

  writeManifest(installed)

  log(`Done. Installed ${installed.length} skill placement(s).`)
  log(`Reload Cursor / your agent, then use skills by name (e.g. impeccable, animate, taste-skill).`)
  log(`For Impeccable design context in this repo, also run in chat: /impeccable init\n`)
}

main()
