import type { LearningSegment } from '../domain/types'

interface LearningSupportPanelProps {
  segment: LearningSegment
  title: string
  vocabularyTitle: string
}

export function LearningSupportPanel({
  segment,
  title,
  vocabularyTitle,
}: LearningSupportPanelProps) {
  return (
    <aside className="learning-support" lang="zh-CN" aria-live="off">
      <span className="eyebrow">{title}</span>
      <p className="learning-support-translation">{segment.zh}</p>
      {segment.vocabulary.length > 0 && (
        <div
          className="learning-support-vocabulary"
          aria-label={vocabularyTitle}
        >
          {segment.vocabulary.slice(0, 3).map((entry) => (
            <span className="vocabulary-chip" key={`${entry.term}-${entry.meaningZh}`}>
              <strong>{entry.term}</strong>
              <span aria-hidden="true">·</span>
              <span>{entry.meaningZh}</span>
            </span>
          ))}
        </div>
      )}
    </aside>
  )
}
