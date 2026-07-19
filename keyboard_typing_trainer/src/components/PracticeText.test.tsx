import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PracticeText } from './PracticeText'

describe('PracticeText', () => {
  it('keeps a large target intact while rendering only a window', () => {
    const target = `${'a'.repeat(1024 * 1024 - 1)}z`
    const { container } = render(
      <PracticeText
        target={target}
        cursor={target.length - 1}
        currentError={null}
        progressLabel={(cursor, total) => `${cursor}/${total}`}
      />,
    )

    const source = container.querySelector('.source-text')
    expect(source).toHaveAttribute('data-target-length', String(target.length))
    expect(source).toHaveAttribute('data-cursor', String(target.length - 1))
    expect(source?.querySelectorAll('span').length).toBeLessThanOrEqual(1202)
    expect(source?.textContent).toContain('z')
    expect(screen.getByText(`${target.length - 1}/${target.length}`)).toBeVisible()
  })
})
