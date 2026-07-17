import { formatDuration, formatPercent } from './metrics'
import type { SessionRecord } from './types'

function escapeMarkdown(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/`/g, '\\`')
    .replace(/\r?\n/g, ' ')
}

function topErrors(session: SessionRecord): string {
  const errors = Object.entries(session.perKey)
    .filter(([, stats]) => stats.errors > 0)
    .sort(([, left], [, right]) => right.errors - left.errors)
    .slice(0, 5)

  return errors.length === 0
    ? 'None'
    : errors
        .map(([character, stats]) => `\`${escapeMarkdown(character)}\` (${stats.errors})`)
        .join(', ')
}

export function generateMarkdownReport(session: SessionRecord): string {
  const date = new Date(session.completedAt)
  const dateLabel = Number.isNaN(date.getTime())
    ? session.completedAt
    : date.toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
  const practiceTitle =
    session.materialOrigin === 'imported'
      ? 'My imported practice'
      : session.title

  return [
    '# Key Trail Practice Report',
    '',
    `- **Date:** ${escapeMarkdown(dateLabel)}`,
    `- **Practice:** ${escapeMarkdown(practiceTitle)}`,
    `- **Active time:** ${formatDuration(session.activeDurationMs)}`,
    `- **Accuracy:** ${formatPercent(session.accuracy)}`,
    `- **Speed:** ${Math.round(session.wpm)} WPM / ${Math.round(session.cpm)} CPM`,
    `- **Stars:** ${session.stars} of 3`,
    `- **Errors:** ${session.errors}`,
    `- **Keys to revisit:** ${topErrors(session)}`,
    '',
    '## Next Step',
    '',
    session.accuracy >= 0.96
      ? 'Keep your calm rhythm and try the next trail.'
      : 'Repeat this trail slowly and aim for clean, comfortable keystrokes.',
    '',
    '_This report contains no learner name or practice text. All data stayed on this device._',
  ].join('\n')
}

export function downloadMarkdownReport(session: SessionRecord): void {
  const report = generateMarkdownReport(session)
  const blob = new Blob([report], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  const date = session.completedAt.slice(0, 16).replace(/[:T]/g, '-')
  anchor.href = url
  anchor.download = `typing-report-${date}.md`
  anchor.click()
  URL.revokeObjectURL(url)
}
