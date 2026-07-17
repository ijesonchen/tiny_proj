import {
  ArrowRight,
  Download,
  Gauge,
  RotateCcw,
  ShieldCheck,
  Target,
  Timer,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { MetricCard } from '../components/MetricCard'
import { StarRating } from '../components/StarRating'
import { useAppData } from '../context/appData'
import { getNextCourse } from '../data/courses'
import { formatDuration, formatPercent } from '../domain/metrics'
import { downloadMarkdownReport } from '../domain/report'
import { useI18n } from '../i18n'

export default function Result() {
  const { sessionId } = useParams()
  const { loading, sessions } = useAppData()
  const { text } = useI18n()
  const session = sessions.find((entry) => entry.id === sessionId)

  if (loading) {
    return <div className="page-loading">{text.result.loading}</div>
  }
  if (!session) {
    return (
      <div className="not-found paper-panel">
        <h1>{text.result.notFoundTitle}</h1>
        <p>{text.result.notFoundBody}</p>
        <Link className="button button-primary" to="/">
          {text.result.returnToMap}
        </Link>
      </div>
    )
  }

  const nextCourse = session.courseId
    ? getNextCourse(session.courseId)
    : undefined
  const repeatPath = session.courseId
    ? `/practice/course/${session.courseId}`
    : `/practice/material/${session.materialId}`
  const weakKeys = Object.entries(session.perKey)
    .filter(([, stats]) => stats.errors > 0)
    .sort(([, left], [, right]) => right.errors - left.errors)
    .slice(0, 6)

  return (
    <div className="result-page">
      <section className="result-hero">
        <div className="result-stamp" aria-hidden="true">
          {text.result.stampTrail}
          <strong>{text.result.stampComplete}</strong>
        </div>
        <span className="eyebrow">{text.result.savedEyebrow}</span>
        <h1>{text.result.title}</h1>
        <StarRating stars={session.stars} size="large" />
        <p>{text.result.message(session.accuracy)}</p>
      </section>

      <section
        className="metric-grid result-metrics"
        aria-label={text.result.summaryLabel}
      >
        <MetricCard
          icon={Target}
          label={text.result.accuracy}
          value={formatPercent(session.accuracy)}
          detail={text.result.errorsRetried(session.errors)}
        />
        <MetricCard
          icon={Gauge}
          label={text.result.speed}
          value={`${Math.round(session.wpm)} WPM`}
          detail={text.result.cpmDetail(session.cpm)}
        />
        <MetricCard
          icon={Timer}
          label={text.result.activeTime}
          value={formatDuration(session.activeDurationMs)}
          detail={text.result.pausedNotCounted}
        />
      </section>

      <section className="result-notes paper-panel">
        <div>
          <span className="eyebrow">{text.result.keysEyebrow}</span>
          <h2>{text.result.cluesTitle}</h2>
        </div>
        {weakKeys.length === 0 ? (
          <div className="perfect-note">
            <ShieldCheck aria-hidden="true" />
            <p>{text.result.perfect}</p>
          </div>
        ) : (
          <div className="weak-key-list">
            {weakKeys.map(([character, stats]) => (
              <div className="weak-key" key={character}>
                <kbd>{character === ' ' ? 'space' : character}</kbd>
                <span>{text.result.weakKey(stats.errors, stats.attempts)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="result-actions">
        {nextCourse && (
          <Link
            className="button button-primary button-large"
            to={`/practice/course/${nextCourse.id}`}
          >
            {text.result.nextPrefix}: {nextCourse.shortTitle}
            <ArrowRight aria-hidden="true" />
          </Link>
        )}
        <Link className="button button-secondary button-large" to={repeatPath}>
          <RotateCcw aria-hidden="true" />
          {text.result.practiceAgain}
        </Link>
        <button
          className="button button-quiet button-large"
          type="button"
          onClick={() => downloadMarkdownReport(session)}
        >
          <Download aria-hidden="true" />
          {text.result.downloadReport}
        </button>
      </div>
      <Link className="text-link result-home-link" to="/">
        {text.result.returnToMap}
      </Link>
    </div>
  )
}
