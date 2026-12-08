import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { expect, test, type APIResponse, type Browser, type Page } from '@playwright/test'
import { analyseSample, expectNoHorizontalOverflow, skipSplash } from './helpers'

const dataDir = process.env.PP_PRODUCT_E2E_DATA
const evidence = process.env.PP_PRODUCT_EVIDENCE

async function checked<T>(response: APIResponse, status = 200): Promise<T> {
  expect(response.status(), await response.text()).toBe(status)
  return response.json()
}

async function actor(browser: Browser, template: Page, displayName: string, role = 'learner') {
  const context = await browser.newContext({ baseURL: new URL(template.url()).origin, viewport: template.viewportSize() ?? undefined })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  await skipSplash(page)
  const username = `fixture-${randomUUID()}@example.invalid`
  const { user } = await checked<{ user: { id: number } }>(await page.request.post('/api/auth/signup', {
    data: { username, display_name: displayName, password: randomUUID(), role, art_form: role === 'craftsperson' ? 'warli' : null },
  }), 201)
  return { context, page, username, id: user.id }
}

test('public lesson pack, keyboard navigation and language selection', async ({ page, context }, info) => {
  await skipSplash(page)
  await page.goto('/language')
  await page.getByRole('radio', { name: 'मराठी' }).check()
  await expect(page.getByRole('heading', { name: 'इंटरफेसची भाषा' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('radio', { name: 'मराठी' })).toBeChecked()
  await page.getByRole('radio', { name: 'English' }).focus()
  await page.keyboard.press('Space')
  await page.goto('/learn')
  await page.getByRole('button', { name: 'Save public lessons offline' }).click()
  await expect(page.getByText('Public lessons are ready on this device.')).toBeVisible()
  const cached = await page.evaluate(async () => {
    const cache = await caches.open('pp-public-lessons-v1')
    return (await cache.keys()).map((request) => new URL(request.url).pathname)
  })
  expect(cached.filter((name) => name.startsWith('/api/'))).toEqual(['/api/lessons'])
  await context.setOffline(true)
  await page.getByRole('link', { name: 'Offline lessons', exact: true }).last().click()
  await expect(page.getByRole('heading', { name: 'Offline lessons' })).toBeVisible()
  await page.getByRole('link', { name: 'Getting Started with Warli' }).click()
  await expect(page.getByRole('heading', { name: 'Getting Started with Warli' })).toBeFocused()
  await expectNoHorizontalOverflow(page)
  if (evidence) {
    await mkdir(evidence, { recursive: true })
    await page.screenshot({ path: path.join(evidence, `${info.project.name}-offline-lessons.png`), fullPage: true })
  }
  await context.setOffline(false)
  await page.getByRole('link', { name: 'Parampara Proof' }).click()
  await expect(page.getByRole('button', { name: 'Save public lessons offline' })).toBeVisible()
})

test('reviewed artisan, booking, sandbox order and learner journal', async ({ page, browser }, info) => {
  test.setTimeout(120000)
  test.skip(!dataDir, 'Requires an isolated product database and local_test payment mode')
  await page.goto('/')
  const host = await actor(browser, page, `Fixture Warli host ${info.project.name}`, 'craftsperson')
  const learner = await actor(browser, page, 'Fixture learner')
  const admin = await actor(browser, page, 'Fixture operations reviewer')
  const capture = async (target: Page, name: string) => {
    await expectNoHorizontalOverflow(target)
    if (evidence) {
      await mkdir(evidence, { recursive: true })
      await target.screenshot({ path: path.join(evidence, `${info.project.name}-${name}.png`), fullPage: true, animations: 'disabled' })
    }
  }
  try {
    const { page: h } = host
    const { page: l } = learner
    const { page: a } = admin
    execFileSync(process.env.PYTHON ?? 'python', ['-m', 'scripts.product_staff', admin.username, 'administrator'], {
      cwd: path.resolve('..'), env: { ...process.env, DATA_DIR: dataDir },
    })
    await h.goto('/artisan-studio')
    await h.getByLabel('Artistic background').fill('Synthetic teaching example for the automated browser journey.')
    await h.getByLabel('Publish this profile after platform approval').check()
    await h.getByRole('button', { name: 'Save artisan profile' }).click()
    await expect(h.getByText('Artisan profile saved.')).toBeVisible()
    const al = h.locator('details').filter({ hasText: 'artisan · unsubmitted' })
    await al.locator('summary').click()
    await al.getByLabel('Private evidence and supporting links').fill('Synthetic fixture evidence for browser workflow.')
    await al.getByRole('button', { name: 'Submit artisan application' }).click()
    const seller = await checked<{ id: number }>(await h.request.post('/api/studio/applications/seller', {
      data: { evidence: 'Synthetic test evidence for the test seller only.' },
    }), 201)
    await a.goto('/operations')
    const row = a.locator('details').filter({ has: a.getByText(`Fixture Warli host ${info.project.name} · artisan · submitted`, { exact: true }) }).first()
    await row.locator('summary').click()
    await row.getByRole('combobox').selectOption('approved')
    await row.getByLabel('Decision rationale').fill('Synthetic browser test decision.')
    await row.getByRole('button', { name: 'Record decision' }).click()
    await expect(a.getByText(`Fixture Warli host ${info.project.name} · artisan · approved`, { exact: true })).toBeVisible()
    await checked(await a.request.patch(`/api/trust/operations/reviews/${seller.id}`, {
      data: { status: 'approved', reason: 'Synthetic approval for the test checkout.' },
    }))
    await capture(a, 'operations')
    const label = `Fixture Warli session ${info.project.name}`
    await checked(await h.request.post('/api/studio/workshops', { data: {
      title: label, art_form: 'warli', description: 'A synthetic session for the browser test.',
      skill: 'beginner', language: 'en', format: 'online', starts_at: new Date(Date.now() + 86400000).toISOString(),
      minutes: 45, capacity: 1, materials: 'Paper', outcomes: 'Practise a line', cancellation_policy: 'Cancel before the session.',
      meeting_url: 'https://example.org/fixture-session', publish: true,
    } }), 201)
    await l.goto('/workshops')
    const session = l.getByRole('listitem').filter({ has: l.getByRole('heading', { name: label, exact: true }) })
    await session.getByRole('button', { name: 'Book a seat' }).click()
    await expect(l.getByText('Booking confirmed.')).toBeVisible()
    await expect(l.getByRole('link', { name: 'Open meeting link' })).toHaveAttribute('href', 'https://example.org/fixture-session')
    await capture(l, 'workshops')
    const listing = await checked<{ id: number }>(await h.request.post('/api/listings', {
      data: { art_form: 'warli', title: 'Fixture practice kit', price_inr: 350 },
    }), 201)
    await checked(await h.request.put(`/api/shop/listings/${listing.id}/stock`, { data: { available: 1 } }))
    await l.goto(`/marketplace/${listing.id}`)
    await capture(l, 'marketplace')
    await l.getByRole('button', { name: 'Add to cart' }).click()
    await l.getByRole('link', { name: 'View cart' }).click()
    await l.getByRole('button', { name: 'Reserve sandbox order' }).click()
    await l.getByRole('button', { name: 'Simulate test payment' }).click()
    await expect(l.getByRole('heading', { name: /order .*sandbox paid/i })).toBeVisible()
    await capture(l, 'orders')
    await analyseSample(l, 'warli', 'Warli')
    await expect(l.getByRole('heading', { name: 'Practice plan' })).toBeVisible()
    await l.getByText('Save this plan to my journal').click()
    await l.getByLabel('Private reflection').fill('Synthetic learner reflection.')
    await l.getByRole('button', { name: 'Save practice plan' }).click()
    await expect(l.getByText('Plan saved to your portfolio.')).toBeVisible()
    await capture(l, 'hybrid-analysis')
    await l.goto('/portfolio')
    await expect(l.getByText('Synthetic learner reflection.')).toBeVisible()
  } finally {
    await Promise.all([host.context.close(), learner.context.close(), admin.context.close()])
  }
})
