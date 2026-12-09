// gotham-sentinel rule checks: fast, no AI. Posts or updates one PR comment and fails on blockers.
//
// Env: GH_TOKEN, GITHUB_REPOSITORY, PR_NUMBER, BASE_SHA, HEAD_SHA. Run from a full-history checkout.
import { execFileSync } from 'node:child_process'

const { GITHUB_REPOSITORY: repo, PR_NUMBER: pr, BASE_SHA: base, HEAD_SHA: head } = process.env
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 50_000_000 }).trim()
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim()
const MARKER = '<!-- gotham-sentinel:rules -->'

const files = git('diff', '--name-only', `${base}...${head}`).split('\n').filter(Boolean)
const added = git('diff', '--unified=0', `${base}...${head}`).split('\n')
  .filter(line => line.startsWith('+') && !line.startsWith('+++')).map(line => line.slice(1))
const messages = git('log', '--format=%h%x00%B%x01', `${base}..${head}`).split('\x01').map(entry => entry.trim()).filter(Boolean)

const blockers = []
const warnings = []

// The owner's rule: no co-author trailers in any commit.
for (const entry of messages) {
  const [sha, body] = entry.split('\0')
  if (/^co-authored-by:/im.test(body)) blockers.push(`Commit \`${sha}\` has a \`Co-Authored-By\` line. This repo keeps commits without co-authors; amend the message.`)
}

// Secrets and local env files.
for (const file of files) {
  if (/(^|\/)\.env(\.|$)(?!example)/.test(file)) blockers.push(`\`${file}\` is an env file. Keys belong in \`.env\` (gitignored) or repository secrets.`)
  if (file === 'mcp/household.json') blockers.push('`mcp/household.json` holds household contacts and must stay local.')
}
const secretPatterns = [
  [/sk-(?:proj-)?[A-Za-z0-9_-]{20,}/, 'an OpenAI-style key'],
  [/sk-ant-[A-Za-z0-9_-]{20,}/, 'an Anthropic key'],
  [/(?:SARVAM|OPENAI|ANTHROPIC|VERCEL)_[A-Z_]*(?:KEY|TOKEN)\s*=\s*['"]?[A-Za-z0-9_-]{16,}/, 'a provider key assignment'],
  [/gh[pousr]_[A-Za-z0-9]{30,}/, 'a GitHub token'],
]
for (const line of added) {
  for (const [pattern, label] of secretPatterns) {
    if (pattern.test(line)) blockers.push(`An added line looks like ${label}. Remove it and rotate the key.`)
  }
}

// Safety-sensitive code needs tests and a look at wiki/safety.md (see AGENTS.md).
const code = files.filter(file => /^(src|server|api|mcp)\/.*\.(m?js)$/.test(file))
const tests = files.filter(file => file.startsWith('test/'))
if (code.length && !tests.length) warnings.push(`Code changed (${code.map(file => `\`${file}\``).join(', ')}) without any change under \`test/\`.`)
const safety = files.filter(file => ['src/brain.js', 'server/speech.js', 'mcp/server.mjs'].includes(file) || file.startsWith('api/'))
if (safety.length && !files.includes('wiki/log.md')) warnings.push(`Safety-relevant files changed (${safety.map(file => `\`${file}\``).join(', ')}). Check them against \`wiki/safety.md\` and record the change in \`wiki/log.md\`.`)
if (files.includes('package.json') && !files.includes('package-lock.json')) warnings.push('`package.json` changed without `package-lock.json`.')

const unique = list => [...new Set(list)]
const body = [
  MARKER,
  '## gotham-sentinel · rule checks',
  blockers.length ? `### Blockers\n${unique(blockers).map(item => `- ${item}`).join('\n')}` : 'No blockers: no co-author lines, env files, or key-shaped strings.',
  warnings.length ? `### Warnings\n${unique(warnings).map(item => `- ${item}`).join('\n')}` : '',
  `<sub>${files.length} files · ${messages.length} commits · ${head.slice(0, 7)}</sub>`,
].filter(Boolean).join('\n\n')

// DRY_RUN=1 prints the comment without posting (for local runs).
if (!process.env.DRY_RUN) {
  const comments = JSON.parse(gh('api', `repos/${repo}/issues/${pr}/comments?per_page=100`))
  const existing = comments.find(comment => comment.body?.startsWith(MARKER))
  if (existing) gh('api', '--method', 'PATCH', `repos/${repo}/issues/comments/${existing.id}`, '-f', `body=${body}`)
  else gh('pr', 'comment', pr, '--repo', repo, '--body', body)
}

console.log(body)
if (blockers.length) process.exit(1)
