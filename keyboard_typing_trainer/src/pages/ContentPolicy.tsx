import { BadgeCheck, BookOpenCheck, Scale } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'

export default function ContentPolicy() {
  const { text } = useI18n()
  return (
    <div>
      <header className="page-heading">
        <div>
          <span className="eyebrow">{text.content.eyebrow}</span>
          <h1>{text.content.title}</h1>
          <p>{text.content.intro}</p>
        </div>
      </header>
      <div className="policy-grid">
        <article className="policy-card">
          <Scale aria-hidden="true" />
          <h2>{text.content.licenseTitle}</h2>
          <p>{text.content.licenseBody}</p>
        </article>
        <article className="policy-card">
          <BookOpenCheck aria-hidden="true" />
          <h2>{text.content.versionTitle}</h2>
          <p>{text.content.versionBody}</p>
        </article>
        <article className="policy-card">
          <BadgeCheck aria-hidden="true" />
          <h2>{text.content.reviewTitle}</h2>
          <p>{text.content.reviewBody}</p>
        </article>
      </div>
      <Link className="button button-primary" to="/library">
        {text.common.returnToLibrary}
      </Link>
    </div>
  )
}
