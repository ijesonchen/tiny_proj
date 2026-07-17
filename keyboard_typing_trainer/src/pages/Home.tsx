import {
  ArrowRight,
  BookOpen,
  Flame,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { CourseCard } from '../components/CourseCard'
import { MetricCard } from '../components/MetricCard'
import { useAppData } from '../context/appData'
import { COURSES } from '../data/courses'
import { getDisplayStreak } from '../domain/rewards'

export default function Home() {
  const { loading, progress, rewards, sessions } = useAppData()
  const nextCourse =
    COURSES.find((course) => {
      const state = progress.find((entry) => entry.courseId === course.id)
      return state?.unlocked && !state.completed
    }) ?? COURSES[COURSES.length - 1]

  if (loading || nextCourse === undefined) {
    return <div className="page-loading">Opening your trail map...</div>
  }

  const completedCount = progress.filter((entry) => entry.completed).length
  const displayStreak = getDisplayStreak(rewards)
  return (
    <div className="home-page">
      <section className="hero-grid">
        <div className="hero-copy">
          <span className="eyebrow eyebrow-accent">
            <Sparkles size={16} aria-hidden="true" />
            Your next small step
          </span>
          <h1>
            Calm hands.
            <br />
            Clear trail.
          </h1>
          <p className="hero-lead">
            Learn every key without rushing. Key Trail rewards steady,
            accurate typing and keeps your learning private on this device.
          </p>
          <div className="button-row hero-actions">
            <Link
              className="button button-primary button-large"
              to={`/practice/course/${nextCourse.id}`}
            >
              Continue: {nextCourse.shortTitle}
              <ArrowRight aria-hidden="true" />
            </Link>
            <Link className="button button-secondary button-large" to="/library">
              <BookOpen aria-hidden="true" />
              Open library
            </Link>
          </div>
        </div>

        <aside className="trail-ticket" aria-label="Next lesson">
          <div className="ticket-punches" aria-hidden="true" />
          <span className="eyebrow">Trail stop {nextCourse.order} of 7</span>
          <h2>{nextCourse.title}</h2>
          <p>{nextCourse.description}</p>
          <div className="ticket-key-row" aria-hidden="true">
            {Array.from(
              nextCourse.stage === 'home' ? 'asdf jkl;' : 'f j',
            ).map((character, index) => (
              <span key={`${character}-${index}`}>
                {character === ' ' ? 'space' : character}
              </span>
            ))}
          </div>
          <small>Accuracy unlocks confidence. Completion unlocks the trail.</small>
        </aside>
      </section>

      <section className="metric-grid" aria-label="Learning summary">
        <MetricCard
          icon={Star}
          label="Stars collected"
          value={`${rewards.totalStars}`}
          detail="Speed never takes stars away"
        />
        <MetricCard
          icon={Flame}
          label="Practice rhythm"
          value={`${displayStreak} ${displayStreak === 1 ? 'day' : 'days'}`}
          detail="A pause is never a failure"
        />
        <MetricCard
          icon={ShieldCheck}
          label="Saved locally"
          value={`${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'}`}
          detail="No account or tracking"
        />
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Seven gentle stages</span>
            <h2>Your learning trail</h2>
          </div>
          <span className="section-note">
            {completedCount} of {COURSES.length} complete
          </span>
        </div>
        <div className="course-list">
          {COURSES.slice(0, 4).map((course) => {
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
        <Link className="text-link" to="/library">
          See every course and material
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </section>

      <section className="privacy-strip">
        <ShieldCheck aria-hidden="true" />
        <div>
          <strong>This trail belongs to you.</strong>
          <p>
            Practice texts, results, and settings stay in this browser. There
            are no ads, accounts, or analytics.
          </p>
        </div>
      </section>
    </div>
  )
}
