import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { VirtualKeyboard } from './VirtualKeyboard'

describe('VirtualKeyboard', () => {
  it('announces the target finger in text', () => {
    render(
      <VirtualKeyboard targetCharacter="A" lastCode={null} visible={true} />,
    )

    expect(screen.getByText('left pinky')).toBeInTheDocument()
    expect(screen.getByText('opposite Shift')).toBeInTheDocument()
  })

  it('can be hidden without leaving a visual-only guide', () => {
    const { container } = render(
      <VirtualKeyboard targetCharacter="a" visible={false} />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
