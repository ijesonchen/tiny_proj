import { CalendarDays, Flame, Star, Target } from 'lucide-react'
import { CourseCard } from '../components/CourseCard'
import { MetricCard } from '../components/MetricCard'
import { StarRating } from '../components/StarRating'
import { useAppData } from '../context/appData'
import { COURSES } from '../data/courses'
import { formatPercent } from '../domain/metrics'
import { getDisplayStreak } from '../domain/rewards'
import { useI18n } from '../i18n'

export default function Progress() {
  const { loading, progress, rewards, sessions } = useAppData()
  const { text } = useI18n()

  if (loading) {
    return <div className="page-loading">{text.progress.loading}</div>
  }

  const averageAccuracy =
    sessions.length === 0
      ? 0
      : sessions.reduce((total, session) => total + session.accuracy, 0) /
      sessions.length
  const bestWpm = sessions.reduce(
    (best, session) => Math.max(best, session.wpm),
    0,
  )
  const displayStreak = getDisplayStreak(rewards)

  return (
    <div>
      <header className="page-heading">
        <div>
          <span className="eyebrow">{text.progress.eyebrow}</span>
          <h1>{text.progress.title}</h1>
          <p>{text.progress.intro}</p>
        </div>
      </header>

      <section className="metric-grid" aria-label={text.progress.summaryLabel}>
        <MetricCard
          icon={Star}
          label={text.progress.totalStars}
          value={`${rewards.totalStars}`}
          detail={text.progress.totalStarsDetail}
        />
        <MetricCard
          icon={Flame}
          label={text.progress.rhythm}
          value={`${displayStreak} ${displayStreak === 1 ? text.home.day : text.home.days
            }`}
          detail={text.progress.breakAllowed}
        />
        <MetricCard
          icon={Target}
          label={text.progress.averageAccuracy}
          value={sessions.length ? formatPercent(averageAccuracy) : '—'}
          detail={
            sessions.length
              ? text.progress.bestWpm(bestWpm)
              : text.progress.completeToBegin
          }
        />
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{text.progress.courseEyebrow}</span>
            <h2>{text.progress.learningTrail}</h2>
          </div>
        </div>
        <div className="course-list">
          {COURSES.map((course) => {
            const courseProgress = progress.find(
              (entry) => entry.courseId === course.id,
            )
            return courseProgress ? (
              <CourseCard
                compact
                course={course}
                progress={courseProgress}
                key={course.id}
              />
            ) : null
          })}
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{text.progress.recentEyebrow}</span>
            <h2>{text.progress.historyTitle}</h2>
          </div>
          <span className="section-note">
            {text.progress.savedLocally(sessions.length)}
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="empty-state">
            <CalendarDays aria-hidden="true" />
            <h3>{text.progress.emptyTitle}</h3>
            <p>{text.progress.emptyBody}</p>
          </div>
        ) : (
          <div className="history-list">
            {sessions.slice(0, 12).map((session) => (
              <article className="history-row" key={session.id}>
                <time dateTime={session.completedAt}>
                  {new Date(session.completedAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </time>
                <div>
                  <h3>{session.title}</h3>
                  <p>
                    {text.progress.accuracyWpm(
                      formatPercent(session.accuracy),
                      session.wpm,
                    )}
                  </p>
                </div>
                <StarRating stars={session.stars} />
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
