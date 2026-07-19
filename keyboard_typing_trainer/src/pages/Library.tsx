import {
  BookMarked,
  ExternalLink,
  FileText,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { CourseCard } from '../components/CourseCard'
import { ImportPanel } from '../components/ImportPanel'
import { useAppData } from '../context/appData'
import { COURSES } from '../data/courses'
import { useI18n } from '../i18n'

export default function Library() {
  const { loading, progress, materials, removeMaterial } = useAppData()
  const { text } = useI18n()
  const builtins = materials.filter((material) => material.origin === 'builtin')
  const imported = materials.filter((material) => material.origin === 'imported')

  if (loading) {
    return <div className="page-loading">{text.library.loading}</div>
  }

  return (
    <div>
      <header className="page-heading page-heading-library">
        <div>
          <span className="eyebrow">{text.library.eyebrow}</span>
          <h1>{text.library.title}</h1>
          <p>{text.library.intro}</p>
        </div>
        <BookMarked size={72} strokeWidth={1.2} aria-hidden="true" />
      </header>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{text.library.guidedEyebrow}</span>
            <h2>{text.library.guidedTitle}</h2>
          </div>
          <span className="section-note">{text.library.guidedNote}</span>
        </div>
        <div className="course-grid">
          {COURSES.map((course) => {
            const courseProgress = progress.find(
              (entry) => entry.courseId === course.id,
            )
            return courseProgress ? (
              <CourseCard
                course={course}
                progress={courseProgress}
                key={course.id}
              />
            ) : null
          })}
        </div>
      </section>

      <section className="section-block" aria-labelledby="open-readers-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{text.library.readersEyebrow}</span>
            <h2 id="open-readers-title">{text.library.readersTitle}</h2>
          </div>
          <span className="section-note">
            {text.library.licensedCount(builtins.length)}
          </span>
        </div>
        <div className="reader-grid">
          {builtins.map((material) => (
            <article className="reader-card" key={material.id}>
              <div className="reader-card-top">
                <ShieldCheck aria-hidden="true" />
                <span>{material.licenseName}</span>
              </div>
              <span className="eyebrow">
                {material.difficulty} · {text.library.openReader}
                {material.learningSupport
                  ? ` · ${text.library.chineseSupportBadge}`
                  : ''}
              </span>
              <h3>{material.title}</h3>
              <p>{material.attribution}</p>
              {material.contentWarnings?.[0] && (
                <small>
                  {text.library.note}: {material.contentWarnings[0]}
                </small>
              )}
              <div className="reader-card-actions">
                <Link
                  className="button button-small button-primary"
                  to={`/practice/material/${material.id}`}
                >
                  {text.library.practiceExcerpt}
                </Link>
                <a
                  className="icon-button"
                  href={material.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={text.library.openSourceLabel(material.title)}
                >
                  <ExternalLink aria-hidden="true" />
                </a>
              </div>
            </article>
          ))}
        </div>
        <p className="content-license-link">
          {text.library.licenseIntro}{' '}
          <Link to="/content/policy">{text.library.licenseLink}</Link>
        </p>
      </section>

      <ImportPanel />

      <section className="section-block" aria-labelledby="my-materials-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">{text.library.storedEyebrow}</span>
            <h2 id="my-materials-title">{text.library.myMaterials}</h2>
          </div>
          <span className="section-note">
            {text.library.savedCount(imported.length)}
          </span>
        </div>

        {imported.length === 0 ? (
          <div className="empty-state">
            <FileText aria-hidden="true" />
            <h3>{text.library.emptyTitle}</h3>
            <p>{text.library.emptyBody}</p>
          </div>
        ) : (
          <div className="material-list">
            {imported.map((material) => (
              <article className="material-row" key={material.id}>
                <div className="material-icon" aria-hidden="true">
                  <FileText />
                </div>
                <div>
                  <span className="eyebrow">{material.relativePath}</span>
                  <h3>{material.title}</h3>
                  <p>
                    {text.library.words(
                      material.normalizedText.split(/\s+/).length,
                    )}
                  </p>
                </div>
                <div className="material-actions">
                  <Link
                    className="button button-small button-primary"
                    to={`/practice/material/${material.id}`}
                  >
                    {text.library.practice}
                  </Link>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={text.library.deleteLabel(material.title)}
                    onClick={() => {
                      if (
                        window.confirm(
                          text.library.removeConfirm(material.title),
                        )
                      ) {
                        void removeMaterial(material.id)
                      }
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="license-placeholder paper-panel">
        <div>
          <span className="eyebrow">{text.library.releaseEyebrow}</span>
          <h2>{text.library.releaseTitle}</h2>
          <p>{text.library.releaseBody}</p>
        </div>
        <span className="review-stamp">{text.library.releaseStamp}</span>
      </section>
    </div>
  )
}
