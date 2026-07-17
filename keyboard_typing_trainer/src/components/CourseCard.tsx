import { ArrowRight, LockKeyhole } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Course, CourseProgress } from '../domain/types'
import { useI18n } from '../i18n'
import { StarRating } from './StarRating'

interface CourseCardProps {
  course: Course
  progress: CourseProgress
  compact?: boolean
}

export function CourseCard({
  course,
  progress,
  compact = false,
}: CourseCardProps) {
  const { text } = useI18n()
  const card = (
    <article
      className={`course-card course-card-accent-${course.order}${
        compact ? ' course-card-compact' : ''
      }${progress.unlocked ? '' : ' course-card-locked'}`}
    >
      <div className="course-number" aria-hidden="true">
        {course.order.toString().padStart(2, '0')}
      </div>
      <div className="course-card-copy">
        <span className="eyebrow">{course.shortTitle}</span>
        <h3>{course.title}</h3>
        {!compact && <p>{course.description}</p>}
        {progress.completed ? (
          <StarRating stars={progress.bestStars} />
        ) : (
          <span className="course-status">
            {progress.unlocked ? text.course.ready : text.course.locked}
          </span>
        )}
      </div>
      <span className="course-card-action" aria-hidden="true">
        {progress.unlocked ? <ArrowRight /> : <LockKeyhole />}
      </span>
    </article>
  )

  return progress.unlocked ? (
    <Link
      className="course-card-link"
      to={`/practice/course/${course.id}`}
      aria-label={text.course.practiceLabel(course.title)}
    >
      {card}
    </Link>
  ) : (
    <div aria-label={text.course.lockedLabel(course.title)}>{card}</div>
  )
}
