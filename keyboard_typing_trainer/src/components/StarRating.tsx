import { Star } from 'lucide-react'

interface StarRatingProps {
  stars: number
  label?: string
  size?: 'small' | 'large'
}

export function StarRating({
  stars,
  label = `${stars} out of 3 stars`,
  size = 'small',
}: StarRatingProps) {
  return (
    <span
      className={`star-rating star-rating-${size}`}
      role="img"
      aria-label={label}
    >
      {[1, 2, 3].map((value) => (
        <Star
          key={value}
          aria-hidden="true"
          className={value <= stars ? 'star-filled' : 'star-empty'}
          fill={value <= stars ? 'currentColor' : 'none'}
        />
      ))}
    </span>
  )
}
