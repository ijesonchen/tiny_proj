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

export default function Library() {
  const { loading, progress, materials, removeMaterial } = useAppData()
  const builtins = materials.filter((material) => material.origin === 'builtin')
  const imported = materials.filter((material) => material.origin === 'imported')

  if (loading) {
    return <div className="page-loading">Arranging the bookshelves...</div>
  }

  return (
    <div>
      <header className="page-heading page-heading-library">
        <div>
          <span className="eyebrow">Courses and reading</span>
          <h1>Choose a trail</h1>
          <p>
            Start with the guided keyboard path, or bring an English text from
            your own device.
          </p>
        </div>
        <BookMarked size={72} strokeWidth={1.2} aria-hidden="true" />
      </header>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Guided path</span>
            <h2>Keyboard courses</h2>
          </div>
          <span className="section-note">Complete a lesson to open the next</span>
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
            <span className="eyebrow">Children · Open Readers</span>
            <h2 id="open-readers-title">Verified reading trails</h2>
          </div>
          <span className="section-note">{builtins.length} licensed excerpts</span>
        </div>
        <div className="reader-grid">
          {builtins.map((material) => (
            <article className="reader-card" key={material.id}>
              <div className="reader-card-top">
                <ShieldCheck aria-hidden="true" />
                <span>{material.licenseName}</span>
              </div>
              <span className="eyebrow">{material.difficulty} · open reader</span>
              <h3>{material.title}</h3>
              <p>{material.attribution}</p>
              {material.contentWarnings?.[0] && (
                <small>Note: {material.contentWarnings[0]}</small>
              )}
              <div className="reader-card-actions">
                <Link
                  className="button button-small button-primary"
                  to={`/practice/material/${material.id}`}
                >
                  Practice excerpt
                </Link>
                <a
                  className="icon-button"
                  href={material.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open source for ${material.title}`}
                >
                  <ExternalLink aria-hidden="true" />
                </a>
              </div>
            </article>
          ))}
        </div>
        <p className="content-license-link">
          Every excerpt keeps its source snapshot and machine-checked license
          record.{' '}
          <Link to="/content/policy">Read the content release policy.</Link>
        </p>
      </section>

      <ImportPanel />

      <section className="section-block" aria-labelledby="my-materials-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Stored only here</span>
            <h2 id="my-materials-title">My Materials</h2>
          </div>
          <span className="section-note">{imported.length} saved</span>
        </div>

        {imported.length === 0 ? (
          <div className="empty-state">
            <FileText aria-hidden="true" />
            <h3>Your shelf is ready</h3>
            <p>Import a plain English text above to add your first material.</p>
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
                  <p>{material.normalizedText.split(/\s+/).length} words</p>
                </div>
                <div className="material-actions">
                  <Link
                    className="button button-small button-primary"
                    to={`/practice/material/${material.id}`}
                  >
                    Practice
                  </Link>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Delete ${material.title}`}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Remove "${material.title}" from this device?`,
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
          <span className="eyebrow">Release gate</span>
          <h2>Why a reviewed shelf?</h2>
          <p>
            Every reader needs two independent agent reviews, a verified
            license record, a source snapshot, and matching checksums. No
            unverified text is bundled as filler.
          </p>
        </div>
        <span className="review-stamp">license gate active</span>
      </section>
    </div>
  )
}
