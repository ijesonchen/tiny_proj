import { BadgeCheck, BookOpenCheck, Scale } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function ContentPolicy() {
  return (
    <div>
      <header className="page-heading">
        <div>
          <span className="eyebrow">Content release gate</span>
          <h1>Why the reading shelf is careful</h1>
          <p>
            A story appears in Key Trail only when its source, license,
            attribution, text changes, and age review can be checked offline.
          </p>
        </div>
      </header>
      <div className="policy-grid">
        <article className="policy-card">
          <Scale aria-hidden="true" />
          <h2>License first</h2>
          <p>
            We accept verified public-domain, CC0, and CC BY 3.0 or 4.0
            material. Unknown, non-commercial, and no-derivatives terms do not
            pass.
          </p>
        </article>
        <article className="policy-card">
          <BookOpenCheck aria-hidden="true" />
          <h2>Practice version tracked</h2>
          <p>
            Original and ASCII practice versions stay separate, with hashes
            and notes for every punctuation change or excerpt.
          </p>
        </article>
        <article className="policy-card">
          <BadgeCheck aria-hidden="true" />
          <h2>Age review required</h2>
          <p>
            Every children's text needs a recorded reading level and two
            independent agent reviews before it can be bundled.
          </p>
        </article>
      </div>
      <Link className="button button-primary" to="/library">
        Return to library
      </Link>
    </div>
  )
}
