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

export default function Result() {
  const { sessionId } = useParams()
  const { loading, sessions } = useAppData()
  const session = sessions.find((entry) => entry.id === sessionId)

  if (loading) {
    return <div className="page-loading">Stamping your trail card...</div>
  }
  if (!session) {
    return (
      <div className="not-found paper-panel">
        <h1>Result not found</h1>
        <p>This local practice result may have been cleared.</p>
        <Link className="button button-primary" to="/">
          Return to trail map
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
          trail
          <strong>complete</strong>
        </div>
        <span className="eyebrow">Practice saved on this device</span>
        <h1>Steady work!</h1>
        <StarRating stars={session.stars} size="large" />
        <p>
          {session.accuracy >= 0.96
            ? 'Your accuracy was excellent. Keep that calm rhythm.'
            : session.accuracy >= 0.9
              ? 'Strong work. One careful repeat can make this trail feel easy.'
              : 'You completed the trail. Slow repeats build strong fingers.'}
        </p>
      </section>

      <section className="metric-grid result-metrics" aria-label="Practice result">
        <MetricCard
          icon={Target}
          label="Accuracy"
          value={formatPercent(session.accuracy)}
          detail={`${session.errors} ${session.errors === 1 ? 'error' : 'errors'} retried`}
        />
        <MetricCard
          icon={Gauge}
          label="Typing speed"
          value={`${Math.round(session.wpm)} WPM`}
          detail={`${Math.round(session.cpm)} correct characters per minute`}
        />
        <MetricCard
          icon={Timer}
          label="Active time"
          value={formatDuration(session.activeDurationMs)}
          detail="Paused time was not counted"
        />
      </section>

      <section className="result-notes paper-panel">
        <div>
          <span className="eyebrow">Keys to revisit</span>
          <h2>Useful clues for next time</h2>
        </div>
        {weakKeys.length === 0 ? (
          <div className="perfect-note">
            <ShieldCheck aria-hidden="true" />
            <p>No error keys this time. Keep your shoulders relaxed.</p>
          </div>
        ) : (
          <div className="weak-key-list">
            {weakKeys.map(([character, stats]) => (
              <div className="weak-key" key={character}>
                <kbd>{character === ' ' ? 'space' : character}</kbd>
                <span>
                  {stats.errors} of {stats.attempts} attempts needed a retry
                </span>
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
            Next: {nextCourse.shortTitle}
            <ArrowRight aria-hidden="true" />
          </Link>
        )}
        <Link className="button button-secondary button-large" to={repeatPath}>
          <RotateCcw aria-hidden="true" />
          Practice again
        </Link>
        <button
          className="button button-quiet button-large"
          type="button"
          onClick={() => downloadMarkdownReport(session)}
        >
          <Download aria-hidden="true" />
          Download report
        </button>
      </div>
      <Link className="text-link result-home-link" to="/">
        Return to trail map
      </Link>
    </div>
  )
}
