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
import { useI18n } from '../i18n'

export default function Home() {
  const { loading, progress, rewards, sessions } = useAppData()
  const { text } = useI18n()
  const nextCourse =
    COURSES.find((course) => {
      const state = progress.find((entry) => entry.courseId === course.id)
      return state?.unlocked && !state.completed
    }) ?? COURSES[COURSES.length - 1]

  if (loading || nextCourse === undefined) {
    return <div className="page-loading">{text.home.loading}</div>
  }

  const completedCount = progress.filter((entry) => entry.completed).length
  const displayStreak = getDisplayStreak(rewards)
  return (
    <div className="home-page">
      <section className="hero-grid">
        <div className="hero-copy">
          <span className="eyebrow eyebrow-accent">
            <Sparkles size={16} aria-hidden="true" />
            {text.home.eyebrow}
          </span>
          <h1>
            {text.home.titleLine1}
            <br />
            {text.home.titleLine2}
          </h1>
          <p className="hero-lead">{text.home.lead}</p>
          <div className="button-row hero-actions">
            <Link
              className="button button-primary button-large"
              to={`/practice/course/${nextCourse.id}`}
            >
              {text.home.continuePrefix}: {nextCourse.shortTitle}
              <ArrowRight aria-hidden="true" />
            </Link>
            <Link className="button button-secondary button-large" to="/library">
              <BookOpen aria-hidden="true" />
              {text.home.openLibrary}
            </Link>
          </div>
        </div>

        <aside className="trail-ticket" aria-label={text.home.nextLesson}>
          <div className="ticket-punches" aria-hidden="true" />
          <span className="eyebrow">{text.home.trailStop(nextCourse.order)}</span>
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
          <small>{text.home.ticketNote}</small>
        </aside>
      </section>

      <section className="metric-grid" aria-label={text.home.summaryLabel}>
        <MetricCard
          icon={Star}
          label={text.home.starsCollected}
          value={`${rewards.totalStars}`}
          detail={text.home.starsDetail}
        />
        <MetricCard
          icon={Flame}
          label={text.home.practiceRhythm}
          value={`${displayStreak} ${
            displayStreak === 1 ? text.home.day : text.home.days
          }`}
          detail={text.home.rhythmDetail}
        />
        <MetricCard
          icon={ShieldCheck}
          label={text.home.savedLocally}
          value={`${sessions.length} ${
            sessions.length === 1 ? text.home.session : text.home.sessions
          }`}
          detail={text.home.savedDetail}
        />
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{text.home.stagesEyebrow}</span>
            <h2>{text.home.learningTrail}</h2>
          </div>
          <span className="section-note">
            {text.home.completeOf(completedCount, COURSES.length)}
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
          {text.home.seeEvery}
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </section>

      <section className="privacy-strip">
        <ShieldCheck aria-hidden="true" />
        <div>
          <strong>{text.home.privacyTitle}</strong>
          <p>{text.home.privacyBody}</p>
        </div>
      </section>
    </div>
  )
}
