import { test, expect } from '@playwright/test'
import path from 'node:path'
import { analyseSample, collectProblems, expectNoHorizontalOverflow, SAMPLES, skipSplash } from './helpers'

test.beforeEach(async ({ page }) => {
  await skipSplash(page)
})

const advanced = process.env.VISION_ADVANCED_FEEDBACK_ENABLED === '1'

for (const [sample, name] of [
  ['warli', 'Warli'],
  ['madhubani', 'Madhubani'],
  ['gond', 'Gond'],
] as const) {
  test(`analyse the ${sample} sample as ${name}`, async ({ page }) => {
    const problems = collectProblems(page)
    await analyseSample(page, sample, name)
    await expect(page.getByRole('heading', { name: 'Analysis Results' })).toBeVisible()
    if (advanced) {
      const estimate = page.getByRole('heading', { name: 'Style similarity' })
      const uncertain = page.getByRole('heading', { name: 'Style is uncertain' })
      await expect(sample === 'madhubani' ? estimate.or(uncertain) : estimate).toBeVisible()
      if (await uncertain.isVisible()) {
        await expect(page.getByText(/The checker compares four styles/)).toBeVisible()
      } else {
        await expect(page.getByText(/Closest of four styles:/)).toBeVisible()
        await expect(page.getByText(/Mixed, unfamiliar and unfinished work/)).toBeVisible()
      }
      await expect(page.getByRole('heading', { name: 'Photo visibility' })).toBeVisible()
    } else {
      await expect(page.getByRole('heading', { name: 'Style similarity' })).toBeVisible()
      await expect(page.getByText(/style-similarity estimate from a small model/i)).toBeVisible()
      await expect(page.getByRole('list', { name: 'Model probabilities for the four supported styles' })).toBeVisible()
      await expect(page.getByText('Feature checks')).toBeVisible()
    }
    await expectNoHorizontalOverflow(page)
    const text = await page.locator('main').innerText()
    expect(text).not.toMatch(/\/100|overall score/i)
    expect(problems).toEqual([])
  })
}

test('Pattachitra is selectable and shows its credited reference artwork', async ({ page }) => {
  await page.goto('/analyse')
  await page.getByRole('button', { name: 'Use the warli sample image' }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('button', { name: /Pattachitra/ })).toBeVisible()
  await page.goto('/art-forms/pattachitra')
  await expect(page.getByRole('img', { name: /Odisha Pattachitra depicting Lord Jagannath/i }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Aaronwarnerella' }).first()).toBeVisible()
})

for (const [sample, name] of [
  ['kalamkari', 'Kalamkari'],
  ['pottery', 'Traditional Pottery'],
] as const) {
  test(`${name} takes the guidance-only path with no probabilities`, async ({ page }) => {
    await analyseSample(page, sample, name)
    if (advanced) {
      await expect(page.getByRole('heading', { name: 'Guided self-review' })).toBeVisible()
      await expect(page.getByText(/Use the lesson and your practice objective/)).toBeVisible()
    } else {
      await expect(page.getByText('Guidance only').first()).toBeVisible()
      await expect(page.getByText(/no trained classifier/i)).toBeVisible()
    }
    await expect(page.getByText('Looks most like')).toHaveCount(0)
    await expect(page.getByRole('list', { name: 'Model probabilities for the four supported styles' })).toHaveCount(0)
  })
}

test('wrong style: a Warli image submitted as Madhubani says it looks more like another style', async ({ page }) => {
  await analyseSample(page, 'warli', 'Madhubani')
  if (advanced) await expect(page.getByRole('heading', { name: 'Style is uncertain' })).toBeVisible()
  else await expect(page.getByText(/more similar to/i)).toBeVisible()
})

test('junk image: no misleading style estimate', async ({ page }) => {
  await page.goto('/analyse')
  await page.getByLabel('Artwork image file').setInputFiles(path.join(SAMPLES, 'junk-text-document.png'))
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: /Warli/ }).first().click()
  await page.getByRole('button', { name: 'Analyse artwork' }).click()
  await page.waitForURL(/\/analysis\//)
  if (advanced) await expect(page.getByRole('heading', { name: /Artwork could not be confirmed|Retake the artwork photo/ })).toBeVisible()
  else await expect(page.getByText(/does not look like a painting/i).first()).toBeVisible()
  await expect(page.getByText('Looks most like')).toHaveCount(0)
})

test('rejects bad files with the shared messages', async ({ page }) => {
  await page.goto('/analyse')
  const input = page.getByLabel('Artwork image file')
  await input.setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
  await expect(page.getByRole('alert')).toContainText('Unsupported file type')
  await input.setInputFiles({ name: 'empty.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(0) })
  await expect(page.getByRole('alert')).toContainText('This file is empty')
  await input.setInputFiles({ name: 'fake.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not really an image') })
  await expect(page.getByRole('alert')).toContainText('could not read this image')
})

test('model down (503): friendly message and a retry that works', async ({ page }) => {
  let calls = 0
  await page.route('**/api/analyze', async (route) => {
    calls += 1
    if (calls === 1) {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'model_unavailable', message: 'Analysis is temporarily unavailable. Please try again later.' } }) })
    } else {
      await route.continue()
    }
  })
  await page.goto('/analyse')
  await page.getByRole('button', { name: 'Use the warli sample image' }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: /Warli/ }).first().click()
  await page.getByRole('button', { name: 'Analyse artwork' }).click()
  await expect(page.getByRole('alert')).toContainText('temporarily unavailable')
  await page.getByRole('button', { name: /try again/i }).click()
  await page.waitForURL(/\/analysis\//)
})

test('cancel mid-analysis returns to the art form step', async ({ page }) => {
  await page.route('**/api/analyze', async (route) => {
    await new Promise((r) => setTimeout(r, 4000))
    await route.continue().catch(() => undefined)
  })
  await page.goto('/analyse')
  await page.getByRole('button', { name: 'Use the warli sample image' }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: /Warli/ }).first().click()
  await page.getByRole('button', { name: 'Analyse artwork' }).click()
  await expect(page.getByRole('progressbar', { name: 'Analysis progress' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Analyse artwork' })).toBeVisible()
  await expect(page).toHaveURL(/\/analyse/)
})

test('double-click on Analyse sends one request', async ({ page }) => {
  let posts = 0
  page.on('request', (r) => {
    if (r.url().endsWith('/api/analyze') && r.method() === 'POST') posts += 1
  })
  await page.goto('/analyse')
  await page.getByRole('button', { name: 'Use the madhubani sample image' }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: /Madhubani/ }).first().click()
  await page.getByRole('button', { name: 'Analyse artwork' }).dblclick()
  await page.waitForURL(/\/analysis\//)
  expect(posts).toBe(1)
})

test('results survive a refresh, and the analysis appears in the portfolio', async ({ page }) => {
  await analyseSample(page, 'gond', 'Gond')
  const url = page.url()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Analysis Results' })).toBeVisible()
  await page.goto('/portfolio')
  await expect(page.getByRole('link', { name: /Gond/ })).toHaveAttribute('href', new URL(url).pathname)
})

test('download report uses the print stylesheet (window.print)', async ({ page }) => {
  await analyseSample(page, 'warli', 'Warli')
  await page.evaluate(() => {
    ;(window as unknown as { __printed: number }).__printed = 0
    window.print = () => {
      ;(window as unknown as { __printed: number }).__printed += 1
    }
  })
  await page.getByRole('button', { name: 'Download report' }).click()
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('header.no-print')).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Analysis Results' })).toBeVisible()
})

test('share prepares a public artwork post while the report stays private', async ({ page, browser }) => {
  await analyseSample(page, 'warli', 'Warli')
  const privateUrl = page.url()
  const other = await browser.newContext()
  try {
    const outsider = await other.newPage()
    await outsider.goto(privateUrl)
    await expect(outsider.getByText('We could not find this analysis')).toBeVisible()
    await page.getByRole('link', { name: 'Share artwork' }).click()
    const dialog = page.getByRole('dialog', { name: 'Share your artwork' })
    await expect(dialog.getByText(/Sharing makes your title and attached image public/)).toBeVisible()
    const title = `Shared study ${test.info().project.name}-${Date.now()}`
    await dialog.getByLabel('Title').fill(title)
    await dialog.getByRole('button', { name: 'Share', exact: true }).click()
    await expect(page.getByRole('listitem', { name: title })).toContainText('Shared by you')
    await outsider.goto('/community')
    await expect(outsider.getByRole('listitem', { name: title })).toContainText('Shared by a learner')
    await expect(outsider.getByAltText(`Artwork: ${title}`)).toBeVisible()
  } finally {
    await other.close()
  }
})

test('chat: answers from notes, keeps history, explains missing voice support', async ({ page }) => {
  await page.addInitScript(() => {
    ;(window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = undefined
    ;(window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = undefined
  })
  await page.goto('/chat')
  await page.getByLabel('Type your message').fill('What materials does Madhubani use?')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText(/Materials and techniques/)).toBeVisible()
  await page.getByRole('button', { name: 'Voice input' }).click()
  await expect(page.getByText(/not supported in this browser/i)).toBeVisible()
  await page.reload()
  await expect(page.getByText(/Materials and techniques/)).toBeVisible()
})

test('community: sample tags, optimistic like with rollback on failure, share validation', async ({ page }) => {
  await page.goto('/community')
  await expect(page.getByText('Sample', { exact: true }).first()).toBeVisible()
  const sample = page.getByRole('listitem', { name: 'Sample post: a Warli village scene' })
  const like = sample.getByRole('button', { name: /Like this post/ })
  await like.click()
  const unlike = sample.getByRole('button', { name: /Unlike this post/ })
  await expect(unlike).toHaveAttribute('aria-pressed', 'true')
  await expect(unlike).toBeEnabled()
  await unlike.click()
  await expect(like).toBeEnabled()
  await page.route('**/api/community/*/like', (route) => route.fulfill({ status: 500, body: 'fail' }))
  await like.click()
  await expect(page.getByText(/Could not save your like/)).toBeVisible()
  await expect(like).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Share your artwork' }).click()
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await expect(page.getByText(/at least 3 characters/)).toBeVisible()
  await expect(page.getByText(/choose an art form/i)).toBeVisible()
  const title = `My first Warli village ${test.info().project.name}-${Date.now()}`
  await page.getByLabel('Title').fill(title)
  await page.getByLabel('Art form', { exact: true }).selectOption('warli')
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await expect(page.getByRole('listitem', { name: title })).toContainText('Shared by you')
})

test('server down: pages show an error with retry', async ({ page }) => {
  await page.route('**/api/art-forms', (route) => route.abort())
  await page.goto('/art-forms')
  await expect(page.getByRole('alert')).toContainText(/could not be reached/i)
  await page.unroute('**/api/art-forms')
  await page.getByRole('button', { name: /try again/i }).click()
  await expect(page.getByRole('heading', { name: 'Madhubani / Mithila Painting' }).or(page.getByText('Madhubani').first())).toBeVisible()
})

test('localStorage disabled: the app still works', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
  })
  await page.goto('/portfolio')
  await expect(page.getByRole('heading', { name: 'Guest' })).toBeVisible()
  await page.goto('/chat')
  await expect(page.getByRole('heading', { name: /Chat with the Parampara coach/ })).toBeVisible()
})

test('very long note and unicode input are accepted', async ({ page }) => {
  await page.goto('/analyse')
  await page.getByRole('button', { name: 'Use the warli sample image' }).click()
  const note = page.getByLabel(/Tell us about your artwork/)
  await note.fill('وارلي '.repeat(200) + ' 🎨 ' + 'x'.repeat(2000))
  expect((await note.inputValue()).length).toBeLessThanOrEqual(500)
})

test('lesson practice, persisted progress and contextual coach', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Explore Art Forms', exact: true }).click()
  await page.getByRole('link', { name: /Warli/ }).first().click()
  await page.getByRole('link', { name: 'Start a lesson' }).click()
  await expect(page.getByRole('heading', { name: 'Getting Started with Warli' })).toBeVisible()
  await page.getByRole('button', { name: 'Save lesson' }).click()
  await page.getByRole('button', { name: 'Mark lesson complete' }).click()
  await page.getByRole('link', { name: 'Open drawing workspace' }).click()
  const canvas = page.getByRole('img', { name: 'Your practice drawing' })
  await expect(canvas).toBeVisible()
  await canvas.scrollIntoViewIfNeeded()
  const bounds = (await canvas.boundingBox())!
  await page.mouse.move(bounds.x + 25, bounds.y + 25)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 75, bounds.y + 75, { steps: 5 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(page.getByRole('button', { name: 'Use this drawing for analysis' })).toBeEnabled()
  // The paper-upload alternative remains accessible on both browser projects.
  await page.getByRole('button', { name: 'Mark practice complete' }).click()
  await page.getByRole('link', { name: 'Upload your study' }).click()
  await expect(page).toHaveURL(/art_form=warli&lesson=l-1/)
  await page.goto('/portfolio')
  await page.getByRole('tab', { name: /^Lessons/ }).click()
  await expect(page.getByRole('link', { name: 'Getting Started with Warli' })).toBeVisible()
  await expect(page.getByText('Practised', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Getting Started with Warli' }).click()
  await page.getByRole('link', { name: 'Ask the Art Coach' }).click()
  await page.getByRole('button', { name: 'What should I practise next?' }).click()
  await expect(page.getByRole('log').getByText(/From Getting Started with Warli/)).toBeVisible()
})
