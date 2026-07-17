import { CalendarDays, Flame, Star, Target } from 'lucide-react'
import { CourseCard } from '../components/CourseCard'
import { MetricCard } from '../components/MetricCard'
import { StarRating } from '../components/StarRating'
import { useAppData } from '../context/appData'
import { COURSES } from '../data/courses'
import { formatPercent } from '../domain/metrics'
import { getDisplayStreak } from '../domain/rewards'

export default function Progress() {
  const { loading, progress, rewards, sessions } = useAppData()

  if (loading) {
    return <div className="page-loading">Reading your trail notes...</div>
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
          <span className="eyebrow">Private, local history</span>
          <h1>Your progress notebook</h1>
          <p>
            Look for calm improvement, not perfect scores. Every completed
            trail counts.
          </p>
        </div>
      </header>

      <section className="metric-grid" aria-label="Progress summary">
        <MetricCard
          icon={Star}
          label="Total stars"
          value={`${rewards.totalStars}`}
          detail="Earned through completion and accuracy"
        />
        <MetricCard
          icon={Flame}
          label="Practice rhythm"
          value={`${displayStreak} ${displayStreak === 1 ? 'day' : 'days'}`}
          detail="Breaks are allowed"
        />
        <MetricCard
          icon={Target}
          label="Average accuracy"
          value={sessions.length ? formatPercent(averageAccuracy) : '—'}
          detail={sessions.length ? `${Math.round(bestWpm)} best WPM` : 'Complete a trail to begin'}
        />
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Course stamps</span>
            <h2>Learning trail</h2>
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
            <span className="eyebrow">Recent pages</span>
            <h2>Practice history</h2>
          </div>
          <span className="section-note">{sessions.length} saved locally</span>
        </div>

        {sessions.length === 0 ? (
          <div className="empty-state">
            <CalendarDays aria-hidden="true" />
            <h3>Your first page is blank</h3>
            <p>Complete a practice trail and its result will appear here.</p>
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
                    {formatPercent(session.accuracy)} accuracy ·{' '}
                    {Math.round(session.wpm)} WPM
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
