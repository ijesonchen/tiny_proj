import { expect, test, type Page } from '@playwright/test'

const typingInput = (page: Page) =>
  page.locator('textarea.typing-input-capture')

async function installSpeechRecorder(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window.speechSynthesis, 'getVoices', {
      configurable: true,
      value: () => [],
    })
    Object.defineProperty(window.speechSynthesis, 'cancel', {
      configurable: true,
      value: () => undefined,
    })
    Object.defineProperty(window.speechSynthesis, 'speak', {
      configurable: true,
      value: (utterance: SpeechSynthesisUtterance) => {
        const spoken = JSON.parse(
          sessionStorage.getItem('key-trail-test-speech') ?? '[]',
        ) as string[]
        const rates = JSON.parse(
          sessionStorage.getItem('key-trail-test-speech-rates') ?? '[]',
        ) as number[]
        sessionStorage.setItem(
          'key-trail-test-speech',
          JSON.stringify([...spoken, utterance.text]),
        )
        sessionStorage.setItem(
          'key-trail-test-speech-rates',
          JSON.stringify([...rates, utterance.rate]),
        )
        window.setTimeout(
          () => utterance.onend?.({} as SpeechSynthesisEvent),
          0,
        )
      },
    })
  })
}

const spokenPrompts = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(
        sessionStorage.getItem('key-trail-test-speech') ?? '[]',
      ) as string[],
  )

const spokenRates = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(
        sessionStorage.getItem('key-trail-test-speech-rates') ?? '[]',
      ) as number[],
  )

test('shows runtime build and revision information', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByText(/v\d+\.\d+\.\d+ · rev [0-9a-f]{7} · commit \d{4}-\d{2}-\d{2}/),
  ).toBeVisible()
})

test('completes the guided home-row practice and keeps the result', async ({
  page,
}) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text())
    }
  })

  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'Calm hands. Clear trail.' }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'Library', exact: true }).click()
  await expect(page.getByText('13 licensed excerpts')).toBeVisible()
  await expect(
    page.getByRole('link', { name: /Practice Find Your Home Row/ }),
  ).toBeVisible()

  await page.getByRole('link', { name: /Practice Find Your Home Row/ }).click()
  const capture = typingInput(page)
  await expect(capture).toBeFocused()
  await expect(page.locator('.typing-line')).toHaveCount(0)
  await expect(page.locator('.source-current')).toBeVisible()
  await page.keyboard.type('x')
  await expect(page.getByText('Try a again', { exact: true })).toBeVisible()

  const target = await page.locator('.source-text').textContent()
  expect(target).toBeTruthy()
  await page.keyboard.type((target ?? '').replace(/\u00a0/g, ' '))

  await expect(page).toHaveURL(/\/result\//)
  await expect(page.getByRole('heading', { name: 'Steady work!' })).toBeVisible()
  await expect(page.getByText('Practice saved on this device')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Steady work!' })).toBeVisible()

  await page.getByRole('link', { name: 'Progress' }).click()
  await expect(page.getByRole('heading', { name: 'Practice history' })).toBeVisible()
  await expect(
    page.locator('.history-list').getByRole('heading', {
      name: 'Find Your Home Row',
    }),
  ).toBeVisible()
  expect(consoleErrors).toEqual([])
})

test('persists accessibility and speech settings locally', async ({ page }) => {
  await page.goto('/settings')
  const speech = page.getByRole('checkbox', {
    name: /Enable automatic speech/,
  })
  const reducedMotion = page.getByRole('checkbox', {
    name: /Reduce motion/,
  })

  await speech.check()
  await reducedMotion.check()
  await page.reload()

  await expect(speech).toBeChecked()
  await expect(reducedMotion).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
})

test('tests speech from settings with the typing prompt flow', async ({
  page,
}) => {
  await installSpeechRecorder(page)
  await page.goto('/settings')

  await page.getByRole('button', { name: 'Test speech' }).click()

  await expect.poll(() => spokenPrompts(page)).toEqual(['trail', 't'])
  await expect.poll(() => spokenRates(page)).toHaveLength(2)
  const rates = await spokenRates(page)
  expect(rates[0]).toBeCloseTo(0.95)
  expect(rates[1]).toBeCloseTo(0.8)
  await expect(
    page.getByText('Speech test finished. You should have heard "trail".'),
  ).toBeVisible()
})

test('switches the interface language between English and Chinese', async ({
  page,
}) => {
  await page.goto('/settings')
  await page.getByLabel('Display language').selectOption('zh')
  await expect(page.getByRole('heading', { name: '设置' })).toBeVisible()
  await expect(page.getByRole('link', { name: '素材库' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')

  await page.reload()
  await expect(page.getByRole('heading', { name: '设置' })).toBeVisible()

  await page.getByLabel('显示语言').selectOption('en')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('retries a completed result after a temporary storage failure', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const originalPut = IDBObjectStore.prototype.put
    let failSessionWrite = true
    IDBObjectStore.prototype.put = function (
      value: unknown,
      key?: IDBValidKey,
    ) {
      if (failSessionWrite && this.name === 'sessions') {
        failSessionWrite = false
        throw new DOMException(
          'Temporary storage failure.',
          'QuotaExceededError',
        )
      }
      return originalPut.call(this, value, key)
    }
  })
  await page.goto('/practice/course/home-row')
  const target = await page.locator('.source-text').textContent()
  await page.keyboard.type(target ?? '')

  await expect(
    page.getByRole('button', { name: 'Retry saving' }),
  ).toBeVisible()
  await expect(typingInput(page)).toHaveAttribute(
    'aria-label',
    'Typing input. Practice complete.',
  )
  await page.getByRole('button', { name: 'Retry saving' }).click()

  await expect(page).toHaveURL(/\/result\//)
  await expect(page.getByRole('heading', { name: 'Steady work!' })).toBeVisible()
})

test('does not redirect back to a result after leaving during save', async ({
  page,
}) => {
  await page.goto('/practice/course/home-row')
  await expect(typingInput(page)).toBeFocused()
  await page.evaluate(async () => {
    const state = window as unknown as {
      keyTrailReleaseBlocker: boolean
      keyTrailBlockerDatabase: IDBDatabase
    }
    const request = indexedDB.open('keyboard-typing-trainer')
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const transaction = database.transaction(
      ['sessions', 'progress', 'rewards'],
      'readwrite',
    )
    const store = transaction.objectStore('sessions')
    state.keyTrailReleaseBlocker = false
    state.keyTrailBlockerDatabase = database
    const keepAlive = () => {
      const keepAliveRequest = store.get('__save-blocker__')
      keepAliveRequest.onsuccess = () => {
        if (!state.keyTrailReleaseBlocker) {
          keepAlive()
        }
      }
    }
    keepAlive()
    transaction.oncomplete = () => database.close()
  })

  const target = await page.locator('.source-text').textContent()
  await page.keyboard.type(target ?? '')
  await expect(typingInput(page)).toHaveAttribute(
    'aria-label',
    'Typing input. Practice complete.',
  )
  await page.getByRole('link', { name: 'Leave trail' }).click()
  await expect(page).toHaveURL('/library')
  await page.evaluate(() => {
    const state = window as unknown as {
      keyTrailReleaseBlocker: boolean
    }
    state.keyTrailReleaseBlocker = true
  })

  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const database = await import('../src/storage/database')
          return (await database.getSessions()).length
        }),
      { timeout: 5_000 },
    )
    .toBe(1)
  await page.waitForTimeout(100)
  await expect(page).toHaveURL('/library')
})

test('imports and practices a normalized text file', async ({ page }) => {
  await page.goto('/library')
  const input = page.locator('input[type="file"]').first()
  await input.setInputFiles({
    name: 'my-trail.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('A calm trail uses “clear” words — one step at a time.'),
  })

  await expect(page.getByText('1 ready to add')).toBeVisible()
  await expect(
    page.getByText('3 punctuation replacements and 0 non-ASCII characters cleaned.'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Add to library' }).click()
  const material = page.locator('.material-row').filter({
    has: page.getByRole('heading', { name: 'my-trail' }),
  })
  await expect(material).toBeVisible()
  await expect(page.getByText('Added 1 material to My Materials.')).toBeVisible()

  await material.getByRole('link', { name: 'Practice', exact: true }).click()
  await expect(typingInput(page)).toHaveAttribute(
    'aria-label',
    'Typing input. Next character: A',
  )
  await page.keyboard.type('A')
  await expect(page.locator('.source-done')).toHaveCount(2)
  await expect(typingInput(page)).toHaveAttribute(
    'aria-label',
    'Typing input. Next character: c',
  )
})

test('keeps a one MiB imported text as the complete practice target', async ({
  page,
}) => {
  const content = 'a'.repeat(1024 * 1024)
  await page.goto('/library')
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'one-megabyte.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(content),
  })

  await expect(
    page.getByText(/1,048,576 bytes read in full; 1,048,576 practice characters/),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Add to library' }).click()
  const material = page.locator('.material-row').filter({
    has: page.getByRole('heading', { name: 'one-megabyte' }),
  })
  await material.getByRole('link', { name: 'Practice', exact: true }).click()

  const source = page.locator('.source-text')
  await expect(source).toHaveAttribute('data-target-length', String(content.length))
  await expect(source.locator('span')).toHaveCount(1201)
})

test('combines character groups while keeping the full source visible', async ({
  page,
}) => {
  await page.goto('/settings')
  await page
    .getByRole('checkbox', { name: 'Uppercase letters' })
    .uncheck()
  await page
    .getByRole('checkbox', { name: 'Symbols and punctuation' })
    .uncheck()
  await page.goto('/library')
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'mixed-range.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Ab-12 c!'),
  })
  await page.getByRole('button', { name: 'Add to library' }).click()
  await page
    .locator('.material-row')
    .filter({ has: page.getByRole('heading', { name: 'mixed-range' }) })
    .getByRole('link', { name: 'Practice', exact: true })
    .click()

  const source = page.locator('.source-text')
  await expect(source).toContainText('Ab-12 c!')
  await expect(source).toHaveAttribute('data-source-length', '8')
  await expect(source).toHaveAttribute('data-target-length', '4')
  await expect(typingInput(page)).toHaveAttribute(
    'aria-label',
    'Typing input. Next character: b',
  )
  await page.keyboard.type('b1')
  await expect(source).toHaveAttribute('data-cursor', '2')
  await expect(source).toHaveAttribute('data-source-cursor', '4')
})

test('restores an unfinished position and restart clears the draft', async ({
  page,
}) => {
  await page.goto('/library')
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'saved-position.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('abcdefghij'),
  })
  await page.getByRole('button', { name: 'Add to library' }).click()
  const material = page.locator('.material-row').filter({
    has: page.getByRole('heading', { name: 'saved-position' }),
  })
  await material.getByRole('link', { name: 'Practice', exact: true }).click()
  await expect(typingInput(page)).toBeFocused()
  await page.keyboard.type('abc')
  await expect(page.locator('.source-text')).toHaveAttribute('data-cursor', '3')

  await page.getByRole('link', { name: 'Leave trail' }).click()
  await material.getByRole('link', { name: 'Practice', exact: true }).click()
  await expect(page.getByText('Your saved position was restored.')).toBeVisible()
  await expect(page.locator('.source-text')).toHaveAttribute('data-cursor', '3')

  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByRole('button', { name: 'Restart' }).click()
  await expect(page.locator('.source-text')).toHaveAttribute('data-cursor', '0')
  await page.reload()
  await expect(page.getByText('Your saved position was restored.')).toHaveCount(0)
  await expect(page.locator('.source-text')).toHaveAttribute('data-cursor', '0')
})

test('starts near the end of a long source with the position picker', async ({
  page,
}) => {
  const content = 'a'.repeat(2_000)
  await page.goto('/library')
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'jump-long.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(content),
  })
  await page.getByRole('button', { name: 'Add to library' }).click()
  await page
    .locator('.material-row')
    .filter({ has: page.getByRole('heading', { name: 'jump-long' }) })
    .getByRole('link', { name: 'Practice', exact: true })
    .click()

  await page.getByRole('button', { name: 'Choose position' }).click()
  await page.getByRole('slider').fill('1750')
  await expect(page.getByText('Source position 1,750 of 2,000')).toBeVisible()
  await page.getByRole('button', { name: 'Start here' }).click()

  const source = page.locator('.source-text')
  await expect(source).toHaveAttribute('data-cursor', '1750')
  await expect(source).toHaveAttribute('data-source-cursor', '1750')
  await expect(page.locator('.source-current')).toBeVisible()
})

test('loads a built-in text into the practice state before typing', async ({
  page,
}) => {
  await page.goto('/library')
  const reader = page.locator('.reader-card').filter({
    has: page.getByRole('heading', { name: 'I Enjoy Doing' }),
  })
  await reader.getByRole('link', { name: 'Practice excerpt' }).click()

  await expect(typingInput(page)).toHaveAttribute(
    'aria-label',
    'Typing input. Next character: I',
  )
  await page.keyboard.type('I')
  await expect(page.locator('.source-done')).toHaveCount(2)
  await expect(typingInput(page)).toHaveAttribute(
    'aria-label',
    'Typing input. Next character: e',
  )
  await expect(page.getByText('Chinese support')).toBeVisible()
  await expect(page.getByText(/我喜欢和朋友一起跳绳/)).toBeVisible()
})

test('keeps the current character visible in a narrow long-text view', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 600 })
  await page.goto('/library')
  const reader = page.locator('.reader-card').filter({
    has: page.getByRole('heading', {
      name: 'A Tiny Seed: The Story of Wangari Maathai',
    }),
  })
  await reader.getByRole('link', { name: 'Practice excerpt' }).click()

  const source = page.locator('.source-text')
  const target = (await source.textContent()) ?? ''
  const initialOverflow = await source.evaluate(
    (element) => element.scrollWidth - element.clientWidth,
  )
  expect(initialOverflow).toBeLessThanOrEqual(1)

  await page.keyboard.type(target.slice(0, 220))
  const currentIsVisible = await page.locator('.source-current').evaluate(
    (element) => {
      const current = element.getBoundingClientRect()
      const container = element.parentElement?.getBoundingClientRect()
      return (
        container !== undefined &&
        current.top >= container.top &&
        current.bottom <= container.bottom
      )
    },
  )
  expect(currentIsVisible).toBe(true)
})

test('reads the word before typing and can also prompt characters', async ({ page }) => {
  await installSpeechRecorder(page)
  await page.goto('/settings')
  await page
    .getByRole('checkbox', { name: /Enable automatic speech/ })
    .check()
  await page.goto('/practice/course/home-row')
  await expect(typingInput(page)).toBeFocused()
  await expect(page.getByText('Auto speech on')).toBeVisible()

  await page.waitForTimeout(180)
  expect(await spokenPrompts(page)).toEqual([])

  await page.locator('.typing-surface').click()
  await expect.poll(() => spokenPrompts(page)).toContain('asdf')

  await page.keyboard.type('a')
  await expect.poll(() => spokenPrompts(page)).toContain('s')
})

test('can read words without reading individual characters', async ({ page }) => {
  await installSpeechRecorder(page)
  await page.goto('/settings')
  await page
    .getByRole('checkbox', { name: /Enable automatic speech/ })
    .check()
  await page
    .getByRole('checkbox', { name: 'Read each next character' })
    .uncheck()
  await page.goto('/library')
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'word-only.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('alpha beta'),
  })
  await page.getByRole('button', { name: 'Add to library' }).click()
  await page
    .locator('.material-row')
    .filter({ has: page.getByRole('heading', { name: 'word-only' }) })
    .getByRole('link', { name: 'Practice', exact: true })
    .click()

  await page.locator('.typing-surface').click()
  await expect.poll(() => spokenPrompts(page)).toEqual(['alpha'])
  await page.keyboard.type('alpha')
  await expect.poll(() => spokenPrompts(page)).toEqual(['alpha', 'beta'])
  expect((await spokenPrompts(page)).every((prompt) => prompt.length > 1)).toBe(true)
})

test('reads a word before its trailing punctuation', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.speechSynthesis, 'getVoices', {
      configurable: true,
      value: () => [],
    })
    Object.defineProperty(window.speechSynthesis, 'cancel', {
      configurable: true,
      value: () => undefined,
    })
    Object.defineProperty(window.speechSynthesis, 'speak', {
      configurable: true,
      value: (utterance: SpeechSynthesisUtterance) => {
        const spoken = JSON.parse(
          sessionStorage.getItem('key-trail-test-speech') ?? '[]',
        ) as string[]
        spoken.push(utterance.text)
        sessionStorage.setItem('key-trail-test-speech', JSON.stringify(spoken))
        window.setTimeout(() => utterance.onend?.({} as SpeechSynthesisEvent), 0)
      },
    })
  })
  await page.goto('/settings')
  await page
    .getByRole('checkbox', { name: /Enable automatic speech/ })
    .check()
  await page.goto('/library')
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'punctuation.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('wonders, next'),
  })
  await page.getByRole('button', { name: 'Add to library' }).click()
  await page
    .locator('.material-row')
    .filter({ has: page.getByRole('heading', { name: 'punctuation' }) })
    .getByRole('link', { name: 'Practice', exact: true })
    .click()
  await expect(typingInput(page)).toBeFocused()
  await expect(page.getByText('Auto speech on')).toBeVisible()
  await page.keyboard.type('wonders')

  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.parse(
          sessionStorage.getItem('key-trail-test-speech') ?? '[]',
        ) as string[],
      ),
    )
    .toContain('wonders')
})

test('does not let a character prompt cancel a completed word', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let active: SpeechSynthesisUtterance | null = null
    const read = (key: string) =>
      JSON.parse(sessionStorage.getItem(key) ?? '[]') as string[]
    const append = (key: string, value: string) =>
      sessionStorage.setItem(key, JSON.stringify([...read(key), value]))

    Object.defineProperty(window.speechSynthesis, 'getVoices', {
      configurable: true,
      value: () => [],
    })
    Object.defineProperty(window.speechSynthesis, 'cancel', {
      configurable: true,
      value: () => {
        if (active !== null) {
          append('key-trail-test-cancelled', active.text)
          active = null
        }
      },
    })
    Object.defineProperty(window.speechSynthesis, 'speak', {
      configurable: true,
      value: (utterance: SpeechSynthesisUtterance) => {
        active = utterance
        append('key-trail-test-started', utterance.text)
      },
    })
  })
  await page.goto('/settings')
  await page
    .getByRole('checkbox', { name: /Enable automatic speech/ })
    .check()
  await page.goto('/practice/course/home-row')
  await page.waitForTimeout(180)
  await page.keyboard.type('asdf')

  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.parse(
          sessionStorage.getItem('key-trail-test-started') ?? '[]',
        ) as string[],
      ),
    )
    .toContain('asdf')

  await page.keyboard.type(' ')
  await page.waitForTimeout(180)
  const cancelled = await page.evaluate(
    () =>
      JSON.parse(
        sessionStorage.getItem('key-trail-test-cancelled') ?? '[]',
      ) as string[],
  )
  expect(cancelled).not.toContain('asdf')
})

test('queues completed words and finishes the last word before results', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let active: SpeechSynthesisUtterance | null = null
    const append = (value: string) => {
      const started = JSON.parse(
        sessionStorage.getItem('key-trail-test-started') ?? '[]',
      ) as string[]
      sessionStorage.setItem(
        'key-trail-test-started',
        JSON.stringify([...started, value]),
      )
    }

    Object.defineProperty(window.speechSynthesis, 'getVoices', {
      configurable: true,
      value: () => [],
    })
    Object.defineProperty(window.speechSynthesis, 'cancel', {
      configurable: true,
      value: () => {
        active = null
      },
    })
    Object.defineProperty(window.speechSynthesis, 'speak', {
      configurable: true,
      value: (utterance: SpeechSynthesisUtterance) => {
        append(utterance.text)
        active = utterance
        if (utterance.text.length === 1) {
          window.setTimeout(() => {
            if (active === utterance) {
              active = null
              utterance.onend?.({} as SpeechSynthesisEvent)
            }
          }, 0)
        }
      },
    })
    ;(
      window as Window & {
        __keyTrailFinishSpeech?: () => void
      }
    ).__keyTrailFinishSpeech = () => {
      const utterance = active
      active = null
      utterance?.onend?.({} as SpeechSynthesisEvent)
    }
  })
  await page.goto('/settings')
  await page
    .getByRole('checkbox', { name: /Enable automatic speech/ })
    .check()
  await page.goto('/library')
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'word-queue.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('alpha beta gamma'),
  })
  await page.getByRole('button', { name: 'Add to library' }).click()
  await page
    .locator('.material-row')
    .filter({ has: page.getByRole('heading', { name: 'word-queue' }) })
    .getByRole('link', { name: 'Practice', exact: true })
    .click()
  await page.waitForTimeout(180)
  await page.keyboard.type('alphabetagamma')

  const spokenWords = () =>
    page.evaluate(() => {
      const started = JSON.parse(
        sessionStorage.getItem('key-trail-test-started') ?? '[]',
      ) as string[]
      return started.filter((value) => value.length > 1)
    })
  await expect.poll(spokenWords).toEqual(['alpha'])
  await expect(page).toHaveURL(/\/practice\//)

  await page.evaluate(() => {
    ;(
      window as Window & {
        __keyTrailFinishSpeech?: () => void
      }
    ).__keyTrailFinishSpeech?.()
  })
  await expect.poll(spokenWords).toEqual(['alpha', 'beta'])

  await page.evaluate(() => {
    ;(
      window as Window & {
        __keyTrailFinishSpeech?: () => void
      }
    ).__keyTrailFinishSpeech?.()
  })
  await expect.poll(spokenWords).toEqual(['alpha', 'beta', 'gamma'])
  await expect(page).toHaveURL(/\/practice\//)

  await page.evaluate(() => {
    ;(
      window as Window & {
        __keyTrailFinishSpeech?: () => void
      }
    ).__keyTrailFinishSpeech?.()
  })
  await expect(page).toHaveURL(/\/result\//)
})

test('restores typing focus after guide and pause controls', async ({ page }) => {
  await page.goto('/practice/course/home-row')
  const capture = typingInput(page)
  await expect(capture).toBeFocused()

  await page.getByRole('button', { name: 'Hide guide' }).click()
  await expect(capture).toBeFocused()
  await page.keyboard.type('a')

  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(
    page.getByRole('dialog', { name: 'Rest your hands' }),
  ).toBeVisible()
  const continueButton = page.getByRole('button', {
    name: 'Continue practice',
  })
  await expect(continueButton).toBeFocused()
  await continueButton.click()
  await expect(capture).toBeFocused()

  page.once('dialog', (dialog) => void dialog.dismiss())
  await page.getByRole('button', { name: 'Restart' }).click()
  await expect(capture).toBeFocused()
  await page.keyboard.type('s')
  await expect(page.locator('.source-done')).toHaveCount(2)
})

test('ignores control, paste, repeated, and composition input', async ({
  page,
}) => {
  await page.goto('/practice/course/home-row')
  const capture = typingInput(page)
  const errorCount = page
    .locator('.practice-live-stats span')
    .filter({ hasText: 'errors' })
    .locator('strong')
  await expect(capture).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(page.locator('.source-done')).toHaveCount(0)
  await expect(errorCount).toHaveText('0')

  const blockedTransfers = await capture.evaluate((element) => {
    const paste = new Event('paste', {
      bubbles: true,
      cancelable: true,
    })
    const drop = new Event('drop', {
      bubbles: true,
      cancelable: true,
    })
    element.dispatchEvent(paste)
    element.dispatchEvent(drop)
    return {
      paste: paste.defaultPrevented,
      drop: drop.defaultPrevented,
    }
  })
  expect(blockedTransfers).toEqual({ paste: true, drop: true })
  await expect(page.locator('.source-done')).toHaveCount(0)
  await expect(errorCount).toHaveText('0')

  await capture.dispatchEvent('compositionstart', { data: 'a' })
  await capture.evaluate((element) => {
    const input = element as HTMLTextAreaElement
    input.value = 'a'
    input.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        data: 'a',
        inputType: 'insertCompositionText',
        isComposing: true,
      }),
    )
  })
  await capture.dispatchEvent('compositionend', { data: 'a' })
  await expect(page.locator('.source-done')).toHaveCount(0)
  await expect(errorCount).toHaveText('0')

  await page.waitForTimeout(10)
  await page.keyboard.down('a')
  await page.keyboard.down('a')
  await page.keyboard.up('a')
  await expect(page.locator('.source-done')).toHaveCount(1)
  await expect(errorCount).toHaveText('0')
})

test('recovers English typing when compositionend is missing', async ({
  page,
}) => {
  await page.goto('/practice/course/home-row')
  const capture = typingInput(page)
  await capture.dispatchEvent('compositionstart', { data: '中' })
  await capture.evaluate((element) => {
    const input = element as HTMLTextAreaElement
    input.value = '中'
    input.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        data: '中',
        inputType: 'insertCompositionText',
        isComposing: true,
      }),
    )
  })

  await page.keyboard.type('a')
  await expect(page.locator('.source-text')).toHaveAttribute('data-cursor', '1')
  await expect(page.getByText('Try a again', { exact: true })).toHaveCount(0)
})

test('blocks direct navigation to a locked course', async ({ page }) => {
  await page.goto('/practice/course/top-row')

  await expect(
    page.getByRole('heading', { name: 'This trail is still locked' }),
  ).toBeVisible()
  await expect(typingInput(page)).toHaveCount(0)
})

test('enforces session idempotency and course order in storage', async ({
  page,
}) => {
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const database = await import('../src/storage/database')
    const session = {
      id: 'idempotent-session',
      title: 'Find Your Home Row',
      courseId: 'home-row',
      completedAt: '2026-07-17T10:00:00.000Z',
      correctCharacters: 10,
      validAttempts: 10,
      errors: 0,
      activeDurationMs: 60_000,
      wpm: 2,
      cpm: 10,
      accuracy: 1,
      stars: 3 as const,
      perKey: { a: { attempts: 10, errors: 0 } },
      errorPairs: {},
    }
    await database.saveCompletedSession(session)
    await database.saveCompletedSession(session)

    let lockedError = ''
    try {
      await database.saveCompletedSession({
        ...session,
        id: 'locked-session',
        title: 'Explore the Bottom Row',
        courseId: 'bottom-row',
      })
    } catch (reason) {
      lockedError =
        reason instanceof Error ? reason.message : String(reason)
    }

    return {
      sessions: await database.getSessions(),
      rewards: await database.getRewards(),
      progress: await database.getCourseProgress(),
      lockedError,
      lockedSession: await database.getSession('locked-session'),
    }
  })

  expect(result.sessions).toHaveLength(1)
  expect(result.rewards.totalStars).toBe(3)
  expect(result.lockedError).toBe(
    'Complete the previous course before this one.',
  )
  expect(result.lockedSession).toBeUndefined()
  expect(
    result.progress.find((entry) => entry.courseId === 'home-row')?.completed,
  ).toBe(true)
  expect(
    result.progress.find((entry) => entry.courseId === 'top-row')?.unlocked,
  ).toBe(true)
  expect(
    result.progress.find((entry) => entry.courseId === 'bottom-row')?.unlocked,
  ).toBe(false)
})

test('keeps local courses available when the built-in manifest fails', async ({
  page,
}) => {
  await page.route('**/materials/manifest.json', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"offline"}',
    }),
  )
  await page.goto('/library')

  await expect(page.getByText('0 licensed excerpts')).toBeVisible()
  await expect(
    page.getByRole('link', { name: /Practice Find Your Home Row/ }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'My Materials' })).toBeVisible()
})

test('restores an interrupted practice without changing rewards', async ({ page }) => {
  await page.goto('/practice/course/home-row')
  await expect(typingInput(page)).toBeFocused()
  await page.keyboard.type('a')
  await expect(page.locator('.source-done')).toHaveCount(1)
  await page.goto('/library')
  await page.goto('/practice/course/home-row')

  await expect(page.getByText('Your saved position was restored.')).toBeVisible()
  await expect(page.locator('.source-text')).toHaveAttribute('data-cursor', '1')
})

test('clears local data while another Key Trail tab is open', async ({
  context,
  page,
}) => {
  const libraryPage = await context.newPage()
  await libraryPage.goto('/library')
  await libraryPage.locator('input[type="file"]').first().setInputFiles({
    name: 'two-tab-trail.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('steady hands'),
  })
  await libraryPage.getByRole('button', { name: 'Add to library' }).click()
  await expect(
    libraryPage.getByRole('heading', { name: 'two-tab-trail' }),
  ).toBeVisible()
  await libraryPage
    .locator('.material-row')
    .filter({
      has: libraryPage.getByRole('heading', { name: 'two-tab-trail' }),
    })
    .getByRole('link', { name: 'Practice', exact: true })
    .click()
  await expect(libraryPage).toHaveURL(/\/practice\/material\//)

  await page.goto('/settings')
  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Clear everything' }).click()
  await expect(
    page.getByText('All local Key Trail data was cleared.'),
  ).toBeVisible()

  await expect(libraryPage).toHaveURL('/library')
  await expect(
    libraryPage.getByRole('heading', { name: 'two-tab-trail' }),
  ).toHaveCount(0)
  await expect(libraryPage.getByText('13 licensed excerpts')).toBeVisible()
})
