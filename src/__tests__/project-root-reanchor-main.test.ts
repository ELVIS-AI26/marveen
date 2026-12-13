// MAINROOTREANCHOR1213: ensureProjectRootInClaudeMd() re-anchors the MAIN agent's
// CLAUDE.md, which lives at PROJECT_ROOT/CLAUDE.md, not under agents/<name>/.
// Before the fix the pass looked only under agentDir(name), returned false for
// the main agent, and a foreign root in its recipes (measured 2026-12-13: the
// skill-lint line) survived every boot.
import { describe, it, expect, vi } from 'vitest'
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const tmpRoot = mkdtempSync(join(tmpdir(), 'marveen-reanchor-main-test-'))

vi.mock('../config.js', () => ({
  STORE_DIR: '/nonexistent/claudeclaw-test-store',
  PROJECT_ROOT: tmpRoot,
  OWNER_NAME: 'TestOwner',
  MAIN_AGENT_ID: 'agent-main',
  BOT_NAME: 'agent-main',
  CHANNEL_PROVIDER: 'telegram',
  WEB_PORT: 3420,
  OWNER_DRIVE_FOLDER: '',
  DASHBOARD_PUBLIC_URL: '',
  AGENT_API_ORIGIN: '',
  APP_TZ: 'Europe/Budapest',
}))

vi.mock('../web/agent-config.js', () => ({
  agentDir: (name: string) => join(tmpRoot, 'agents', name),
  agentConfigRoot: () => join(tmpRoot, 'agents'),
  listAgentNames: () => ['agent-main', 'agent-sub'],
  readAgentCapabilities: () => [],
}))

vi.mock('../web/atomic-write.js', () => ({
  atomicWriteFileSync: (path: string, content: string) => writeFileSync(path, content, 'utf-8'),
}))

const { ensureProjectRootInClaudeMd } = await import('../web/agent-scaffold.js')

const OLD = '/srv/old-install/marveen'
const lintLine = (root: string) => `node ${root}/scripts/skill-lint.mjs <skill-folder>     # --json`

describe('ensureProjectRootInClaudeMd -- main agent (PROJECT_ROOT/CLAUDE.md)', () => {
  it('re-anchors a foreign root in the main agent CLAUDE.md at PROJECT_ROOT', () => {
    const main = join(tmpRoot, 'CLAUDE.md')
    writeFileSync(main, `# Main\n\n${lintLine(OLD)}\nbash ${tmpRoot}/scripts/marveen-api.sh --help\n`, 'utf-8')
    expect(ensureProjectRootInClaudeMd('agent-main')).toBe(true)
    const out = readFileSync(main, 'utf-8')
    expect(out).toContain(lintLine(tmpRoot))
    expect(out).not.toContain(OLD)
    expect(out).toContain(`bash ${tmpRoot}/scripts/marveen-api.sh --help`)
    expect(out.startsWith('# Main\n')).toBe(true)
    // idempotent: a second boot finds nothing foreign
    expect(ensureProjectRootInClaudeMd('agent-main')).toBe(false)
  })

  it('does not create or read agents/<main>/CLAUDE.md for the main agent', () => {
    const main = join(tmpRoot, 'CLAUDE.md')
    writeFileSync(main, `# Main\n${lintLine(tmpRoot)}\n`, 'utf-8')
    const shadowDir = join(tmpRoot, 'agents', 'agent-main')
    mkdirSync(shadowDir, { recursive: true })
    const shadow = join(shadowDir, 'CLAUDE.md')
    writeFileSync(shadow, `${lintLine(OLD)}\n`, 'utf-8')
    expect(ensureProjectRootInClaudeMd('agent-main')).toBe(false)
    expect(readFileSync(shadow, 'utf-8')).toContain(OLD)
  })

  it('still re-anchors a sub-agent under agents/<name>/', () => {
    const dir = join(tmpRoot, 'agents', 'agent-sub')
    mkdirSync(dir, { recursive: true })
    const sub = join(dir, 'CLAUDE.md')
    writeFileSync(sub, `cat ${OLD}/store/.dashboard-token\n`, 'utf-8')
    expect(ensureProjectRootInClaudeMd('agent-sub')).toBe(true)
    expect(readFileSync(sub, 'utf-8')).toBe(`cat ${tmpRoot}/store/.dashboard-token\n`)
  })

  it('returns false when the CLAUDE.md does not exist', () => {
    expect(existsSync(join(tmpRoot, 'agents', 'nobody', 'CLAUDE.md'))).toBe(false)
    expect(ensureProjectRootInClaudeMd('nobody')).toBe(false)
  })
})
