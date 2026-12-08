import { test, expect, type Page } from '@playwright/test'
import path from 'node:path'
import { analyseSample, expectNoHorizontalOverflow, skipSplash } from './helpers'

async function ask(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Type your message' }).fill(text)
  await page.getByRole('button', { name: 'Send message' }).click()
}

test.beforeEach(async ({ page }) => { await skipSplash(page) })

test('learn from Warli with grounded sources, follow-up, resume, rename and delete', async ({ page }, info) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Explore Art Forms', exact: true }).click()
  await page.getByRole('link', { name: /Warli/ }).first().click()
  await page.getByRole('link', { name: 'Ask the Art Coach' }).click()
  await ask(page, 'How do I draw Warli human figures?')
  const log = page.getByRole('log')
  await expect(log.getByText(/two joined triangles/)).toBeVisible()
  await log.getByText('Reading sources', { exact: true }).click()
  await expect(log.getByRole('link', { name: 'Human Figures', exact: true }).last()).toBeVisible()
  await expectNoHorizontalOverflow(page)
  if (process.env.COACH_SCREENSHOT_DIR) {
    const response = log.getByText(/two joined triangles/).first()
    await response.evaluate((node) => node.scrollIntoView({ block: 'nearest' }))
    await page.evaluate(() => window.scrollTo(0, 0))
    if (info.project.name === 'mobile') {
      const panel = page.getByRole('region', { name: 'Conversation' })
      await panel.evaluate((node) => window.scrollBy(0, node.getBoundingClientRect().top - 115))
    }
    const viewport = page.viewportSize()
    if (info.project.name === 'desktop' && viewport) await page.setViewportSize({ width: viewport.width, height: 1040 })
    await page.screenshot({
      path: path.join(process.env.COACH_SCREENSHOT_DIR, `coach-${info.project.name}.png`),
      scale: 'css', animations: 'disabled',
    })
    if (viewport && info.project.name === 'desktop') await page.setViewportSize(viewport)
  }
  await log.getByRole('link', { name: 'Human Figures', exact: true }).last().click()
  await expect(page).toHaveURL(/\/learn\/l-3$/)
  await page.goBack()
  await expect(log.getByText(/two joined triangles/)).toBeVisible()
  await ask(page, 'How do I do that?')
  await expect(log.getByText(/two joined triangles/)).toHaveCount(2)
  await page.reload()
  await expect(log.getByText(/two joined triangles/)).toHaveCount(2)
  page.once('dialog', (dialog) => dialog.accept('Figure notebook'))
  await page.getByRole('button', { name: 'Rename' }).click()
  await expect(page.getByRole('button', { name: 'Figure notebook' })).toBeVisible()
  await page.getByRole('button', { name: 'New Chat' }).click()
  await expect(log.getByText(/two joined triangles/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Figure notebook' }).click()
  await expect(log.getByText(/two joined triangles/)).toHaveCount(2)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Figure notebook' })).toHaveCount(0)
})

test('next practice accounts for lesson progress and can record completion', async ({ page }) => {
  await page.goto('/learn/l-1')
  await page.getByRole('button', { name: 'Mark lesson complete' }).click()
  await expect(page.getByRole('button', { name: 'Lesson complete' })).toBeVisible()
  await page.getByRole('link', { name: 'Ask the Art Coach' }).click()
  await page.getByRole('button', { name: 'What should I practise next?' }).click()
  const log = page.getByRole('log')
  await expect(log.getByRole('link', { name: 'Open practice: Basic Shapes and Motifs' })).toBeVisible()
  await log.getByRole('button', { name: 'Mark practised' }).click()
  await expect(log.getByRole('button', { name: 'Marked practised' })).toBeVisible()
  await ask(page, 'What should I practise next?')
  await expect(log.getByRole('link', { name: 'Open practice: Human Figures' })).toBeVisible()
})

test('Hindi and Hinglish, language override, seven-day plan and retry', async ({ page }) => {
  await page.goto('/chat')
  await ask(page, 'वारली मानव आकृति कैसे बनाएं?')
  const log = page.getByRole('log')
  await expect(log.getByText('विस्तृत पाठ और स्रोत अभी अंग्रेज़ी में हैं।')).toBeVisible()
  await ask(page, 'Madhubani mein border kaise draw karun?')
  await expect(log.getByText(/Draw two parallel outlines/)).toBeVisible()
  await page.getByText('Learning preferences', { exact: true }).click()
  await page.getByLabel('Response language').selectOption('en')
  await page.getByRole('button', { name: 'Save preferences' }).click()
  await expect(page.getByRole('button', { name: 'Save preferences' })).toBeEnabled()
  await page.route('**/api/chat', async (route) => {
    await new Promise<void>((resolve) => setTimeout(resolve, 350))
    await route.fulfill({ status: 503, json: { error: { code: 'controlled', message: 'Controlled interruption. Try again.' } } })
  }, { times: 1 })
  await ask(page, 'Make a seven-day Madhubani plan')
  await expect(log.getByText('The coach is working…')).toBeVisible()
  await expect(log.getByRole('alert')).toContainText('Controlled interruption')
  await log.getByRole('button', { name: 'Retry locally' }).click()
  await expect(log.getByText(/^Day 7/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('private artwork review gives only available observations', async ({ page }) => {
  test.skip(process.env.VISION_ADVANCED_FEEDBACK_ENABLED !== '1', 'Requires advanced review')
  await analyseSample(page, 'warli', 'Warli')
  await page.getByRole('link', { name: 'Ask the Art Coach' }).click()
  await expect(page).toHaveURL(/\/chat$/)
  await ask(page, 'What does the palette show?')
  const log = page.getByRole('log')
  await expect(log.getByText('Dominant palette · technically tested')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Your private review' })).toBeVisible()
  await ask(page, 'Explain the spiral motif observation')
  await expect(log.getByText(/cannot assess that motif or technique/)).toBeVisible()
  await ask(page, 'Show a credited reference for my artwork')
  await expect(log.getByRole('img', { name: 'Warli painting on a wall' })).toBeVisible()
})

test('different signed-in sessions cannot load conversations or reviews', async ({ page, browser }) => {
  const other = await browser.newContext()
  try {
    const credentials = (prefix: string) => ({
      username: `${prefix}-${crypto.randomUUID()}@example.com`, display_name: prefix, password: 'Coach-Test-2026', role: 'learner',
    })
    expect((await page.request.post('/api/auth/signup', { data: credentials('owner') })).status()).toBe(201)
    const base = new URL((await page.request.get('/api/health')).url()).origin
    expect((await other.request.post(`${base}/api/auth/signup`, { data: credentials('other') })).status()).toBe(201)
    const thread = crypto.randomUUID().replaceAll('-', '')
    expect((await page.request.post('/api/coach/threads', { data: { id: thread } })).status()).toBe(201)
    expect((await other.request.get(`${base}/api/coach/threads/${thread}`)).status()).toBe(404)
    await analyseSample(page, 'kalamkari', 'Kalamkari')
    const id = new URL(page.url()).pathname.split('/').at(-1)
    expect(id).toMatch(/^[a-f0-9]{32}$/)
    expect((await other.request.get(`${base}/api/analysis/${id}`)).status()).toBe(404)
  } finally {
    await other.close()
  }
})

test('optional provider rate limit falls back to local teaching', async ({ page }) => {
  test.skip(process.env.COACH_E2E_PROVIDER !== '1', 'Requires loopback provider fixture')
  await page.goto('/chat')
  await page.getByRole('checkbox', { name: /Send this question to/ }).check()
  await ask(page, 'What materials are used in Warli?')
  await expect(page.getByRole('log').getByText(/Optional provider unavailable. Answer from local notes/)).toBeVisible()
  await expect(page.getByRole('log').getByText(/thin rice paste/)).toBeVisible()
})
