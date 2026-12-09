// nights-watch: opens one issue per failing workflow, comments on each repeat failure with links to
// the failing jobs' logs, labels it recurring from the second failure, and closes it on recovery.
//
// Env: GH_TOKEN, GITHUB_REPOSITORY, WATCH_NAME (workflow or job name), WATCH_CONCLUSION,
// WATCH_RUN_ID, WATCH_BRANCH, optional WATCH_DETAIL (markdown appended to the report).
import { execFileSync } from 'node:child_process'

const repo = process.env.GITHUB_REPOSITORY
const name = process.env.WATCH_NAME
const conclusion = process.env.WATCH_CONCLUSION
const runId = process.env.WATCH_RUN_ID
const branch = process.env.WATCH_BRANCH || 'main'
const runUrl = `https://github.com/${repo}/actions/runs/${runId}`
const title = `nights-watch: ${name} failing on ${branch}`

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim()
const ghJson = (...args) => JSON.parse(gh(...args) || 'null')

function ensureLabel(label, color, description) {
  gh('label', 'create', label, '--repo', repo, '--color', color, '--description', description, '--force')
}

// Failed jobs and steps of the run, each linked to its log.
function failedJobs() {
  const { jobs } = ghJson('api', `repos/${repo}/actions/runs/${runId}/jobs?per_page=100`)
  return jobs.filter(job => ['failure', 'timed_out', 'cancelled'].includes(job.conclusion)).map(job => {
    const steps = (job.steps ?? []).filter(step => step.conclusion === 'failure').map(step => step.name)
    return `- [${job.name}](${job.html_url})${steps.length ? ` — failed at **${steps.join(', ')}**` : ''}`
  })
}

const open = (ghJson('issue', 'list', '--repo', repo, '--label', 'nights-watch', '--state', 'open', '--json', 'number,title,comments', '--limit', '50') ?? [])
  .find(issue => issue.title === title)

if (['success', 'skipped', 'neutral'].includes(conclusion)) {
  if (open) {
    gh('issue', 'comment', String(open.number), '--repo', repo, '--body', `**Recovered.** [${name}](${runUrl}) passed on \`${branch}\`. Closing.`)
    gh('issue', 'close', String(open.number), '--repo', repo)
    console.log(`Closed #${open.number}`)
  } else console.log(`${name}: ${conclusion}, nothing to report`)
  process.exit(0)
}

let jobs = []
try { jobs = failedJobs() } catch (error) { console.warn(`Could not list jobs: ${error.message}`) }
const report = [
  `**Run:** ${runUrl}`,
  `**Result:** \`${conclusion}\` on \`${branch}\` at ${new Date().toISOString()}`,
  jobs.length ? `\n**Failing jobs (open for logs):**\n${jobs.join('\n')}` : '',
  process.env.WATCH_DETAIL ? `\n${process.env.WATCH_DETAIL}` : '',
].filter(Boolean).join('\n')

ensureLabel('nights-watch', '1d1d3f', 'Opened by the nights-watch CI monitor')
if (!open) {
  const url = gh('issue', 'create', '--repo', repo, '--title', title, '--label', 'nights-watch', '--body',
    `**nights-watch** saw \`${name}\` fail.\n\n${report}\n\nI comment here on each further failure, label this issue \`recurring-failure\` from the second one, and close it when the workflow passes again.`)
  console.log(`Opened ${url}`)
} else {
  const count = open.comments.filter(comment => comment.body.startsWith('**Failed again')).length + 2
  ensureLabel('recurring-failure', 'b60205', 'Failed on consecutive runs')
  gh('issue', 'edit', String(open.number), '--repo', repo, '--add-label', 'recurring-failure')
  gh('issue', 'comment', String(open.number), '--repo', repo, '--body', `**Failed again — ${count} failures in a row.**\n\n${report}`)
  console.log(`Updated #${open.number} (${count} in a row)`)
}
