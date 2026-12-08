import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { expect, test, type APIResponse, type Browser, type Page } from '@playwright/test'
import { analyseSample, expectNoHorizontalOverflow, SAMPLES, skipSplash } from './helpers'

const root = '/api/research'
const run = process.env.PP_RESEARCH_DEMO === '1' && Boolean(process.env.PP_RESEARCH_E2E_DATA)
const takeDir = process.env.PP_RESEARCH_EVIDENCE
type Workspace = { participant: string; artworks: { id: string }[]; demo: boolean }
type Review = { id: string; kind: string; status: string; version: number; rubric: Record<string, string> }
type Study = { id: string; title: string; stage: string }

async function json<T>(response: APIResponse, status = 200): Promise<T> {
  expect(response.status(), await response.text()).toBe(status)
  return response.json() as Promise<T>
}

async function actor(browser: Browser, template: Page, name: string) {
  const viewport = template.viewportSize()
  const context = await browser.newContext({ baseURL: new URL(template.url()).origin, ...(viewport ? { viewport } : {}) })
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  await skipSplash(page)
  const username = 'test-' + randomUUID() + '@example.invalid'
  await json(await page.request.post('/api/auth/signup', { data: { username, password: randomUUID(), display_name: name } }), 201)
  return { context, page, username }
}

function workspace(page: Page) {
  return page.request.get(root + '/workspace').then((res) => json<Workspace>(res))
}

test('isolated review, study, export and cultural correction', async ({ page, browser }, info) => {
  test.skip(!run, 'Requires an explicitly isolated Phase 4 demo database')
  test.setTimeout(180_000)
  await page.goto('/')
  const learner = await actor(browser, page, 'Synthetic learner')
  const practitioner = await actor(browser, page, 'Synthetic practitioner')
  const second = await actor(browser, page, 'Synthetic second reviewer')
  const coordinator = await actor(browser, page, 'Synthetic coordinator')
  const { page: l } = learner
  const { page: p } = practitioner
  const { page: c } = coordinator
  const screenshot = async (target: Page, name: string) => {
    await expectNoHorizontalOverflow(target)
    if (!takeDir) return
    await mkdir(takeDir, { recursive: true })
    await target.screenshot({ path: path.join(takeDir, info.project.name + '-' + name + '.png'), fullPage: true, animations: 'disabled' })
  }
  try {
    expect((await workspace(c)).demo).toBe(true)
    execFileSync(process.env.PYTHON ?? 'python', ['-m', 'scripts.research_staff', 'grant', coordinator.username], {
      cwd: path.resolve('..'), env: { ...process.env, DATA_DIR: process.env.PP_RESEARCH_E2E_DATA },
    })
    await p.goto('/research?view=practitioner')
    await p.getByLabel('Professional display name').fill('Synthetic practitioner')
    await p.getByLabel('Warli', { exact: true }).check()
    await p.getByLabel('Artistic or teaching experience').fill('Synthetic teaching example for this test.')
    await p.getByLabel('Preferred languages, separated by commas').fill('English')
    await p.getByLabel('Availability for reviews').fill('Test session')
    await p.getByRole('checkbox', { name: /I agree to participate/ }).check()
    await p.getByRole('button', { name: 'Submit practitioner application' }).click()
    await expect(p.getByRole('status').filter({ hasText: 'Application submitted' })).toBeVisible()
    await c.goto('/research?view=coordinator')
    await expect(c.getByRole('heading', { name: 'Evidence dashboard' })).toBeVisible()
    await screenshot(c, 'research-dashboard')
    const practitionerCode = (await workspace(p)).participant
    const verify = { status: 'approved', traditions: ['warli'], notes: 'Synthetic verifier evidence' }
    await c.getByRole('button', { name: 'Practitioners', exact: true }).click()
    const applicant = c.locator('details').filter({ has: c.getByText('Synthetic practitioner · Pending', { exact: true }) }).filter({ hasText: practitionerCode })
    await applicant.locator('summary').click()
    await applicant.getByLabel('Verification decision').selectOption('approved')
    await applicant.getByLabel('Warli', { exact: true }).check()
    await applicant.getByLabel('Internal verification evidence and notes').fill('Synthetic browser verification')
    await applicant.getByRole('button', { name: 'Record verification' }).click()
    await expect(c.getByRole('status').filter({ hasText: 'Verification decision recorded' })).toBeVisible()
    await json(await second.page.request.post(root + '/practitioners', { data: { name: 'Synthetic second reviewer', traditions: ['warli'],
      experience: 'Synthetic comparison reviewer', biography: '', languages: ['English'], availability: 'Test', agreed: true } }))
    const secondCode = (await workspace(second.page)).participant
    await json(await c.request.post(root + '/staff/practitioners/' + secondCode, { data: verify }))

    await analyseSample(l, 'warli', 'Warli')
    const analysisId = l.url().split('/').at(-1)
    await l.getByRole('link', { name: 'Request practitioner feedback' }).click()
    await l.getByLabel('What did you practise?').fill('Connect geometric figures')
    await l.getByRole('checkbox', { name: /I own the rights/ }).check()
    await l.getByRole('checkbox', { name: /Keep a private copy/ }).check()
    await l.getByRole('button', { name: 'Save private research copy' }).click()
    await expect(l.getByRole('status').filter({ hasText: 'Private research copy saved' })).toBeVisible()
    const artwork = (await workspace(l)).artworks[0].id
    await l.getByRole('button', { name: 'Grant artwork review consent' }).click()
    await expect(l.getByRole('button', { name: 'Withdraw artwork review consent' })).toBeVisible()
    await screenshot(l, 'consent')
    await l.getByRole('button', { name: 'Request artwork review' }).click()
    await expect(l.getByRole('status').filter({ hasText: 'Practitioner feedback requested' })).toBeVisible()
    const queue = await json<Review[]>(await l.request.get(root + '/queue'))
    const review = queue.find((r) => r.kind === 'artwork')!
    expect((await second.page.request.get(root + '/reviews/' + review.id + '/image')).status()).toBe(404)
    expect((await p.request.get('/api/analysis/' + analysisId)).status()).toBe(404)
    await json(await c.request.post(root + '/staff/reviews/' + review.id + '/assign', { data: { practitioner: practitionerCode } }))
    await p.goto('/research?view=practitioner')
    await expect(p.getByRole('heading', { name: 'Assigned reviews' })).toBeVisible()
    await screenshot(p, 'practitioner-portal')
    await p.getByRole('link', { name: 'Open review' }).first().click()
    await expect(p.getByRole('heading', { name: 'Warli · Artwork review' })).toBeVisible()
    await expect(p.getByText('Original AI evidence')).toHaveCount(0)
    await screenshot(p, 'artwork-review')
    const reviewState = await json<Review>(await p.request.get(root + '/reviews/' + review.id))
    for (const criterion of Object.values(reviewState.rubric)) await p.getByLabel(criterion, { exact: true }).selectOption('developing')
    await p.getByLabel('Feature to add').selectOption('geometric_figure_construction')
    await p.getByRole('button', { name: 'Add feature' }).click()
    await p.getByLabel('Observation').selectOption('present')
    await p.getByLabel('Feature description or location').fill('Connected figure in the centre')
    const drawing = p.getByAltText('Warli artwork submitted for the assigned exercise')
    await drawing.scrollIntoViewIfNeeded()
    const box = await drawing.boundingBox()
    expect(box).not.toBeNull()
    if (box) {
      await p.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.28)
      await p.mouse.down()
      await p.mouse.move(box.x + box.width * 0.50, box.y + box.height * 0.62, { steps: 5 })
      await p.mouse.up()
    }
    await expect(p.getByRole('button', { name: 'Remove region 1' })).toBeVisible()
    await p.getByLabel('Recommended next practice').fill('Vary the pose while using the same shapes.')
    await screenshot(p, 'annotation')
    await p.getByRole('button', { name: 'Save draft' }).click()
    await expect(p.getByText(/Version 1 · Independent · Draft/)).toHaveCount(1)
    await p.reload()
    await expect(p.getByLabel('Recommended next practice')).toHaveValue('Vary the pose while using the same shapes.')
    await p.getByRole('button', { name: 'Submit review', exact: true }).click()
    await expect(p.getByRole('button', { name: 'Open AI-feedback audit' })).toBeVisible()
    await p.getByRole('button', { name: 'Open AI-feedback audit' }).click()
    await expect(p.getByText('Original AI evidence')).toBeVisible()

    const extra = await json<{ id: string }>(await c.request.post(root + '/staff/reviews/' + review.id + '/assign', { data: { practitioner: secondCode } }))
    const independent = await json<Review>(await second.page.request.get(root + '/reviews/' + extra.id))
    await json(await second.page.request.post(root + '/reviews/' + extra.id + '/revisions', { data: {
      expected_version: independent.version, action: 'submit', rubric: Object.fromEntries(Object.keys(independent.rubric).map((key) => [key, 'demonstrated'])),
      annotations: [{ feature: 'geometric_figure_construction', status: 'partially_present', applicability: 'applicable' }],
    } }))
    await l.goto('/research/reviews/' + review.id)
    await expect(l.getByRole('heading', { name: 'Practitioner feedback' })).toBeVisible()
    await expect(l.getByText('Vary the pose while using the same shapes.')).toBeVisible()
    const grant = async (purpose: string, scope: string, granted = true) => json(await l.request.post(root + '/consents', { data: { purpose, scope, granted } }))
    await grant('dataset', artwork)
    await grant('model_development', artwork)
    const exportPayload = { purpose: 'model_development', artworks: [artwork], privacy_checked: true }
    const archive = await c.request.post(root + '/staff/exports', { data: exportPayload })
    expect(archive.status()).toBe(200)
    expect((await archive.body()).subarray(0, 2).toString()).toBe('PK')
    await grant('artwork_review', artwork, false)
    expect((await p.request.get(root + '/reviews/' + review.id + '/image')).status()).toBe(404)
    expect((await c.request.post(root + '/staff/exports', { data: exportPayload })).status()).toBe(403)

    const study = await json<Study>(await c.request.post(root + '/staff/studies', { data: { title: 'Synthetic figure pilot ' + info.project.name,
      lesson: 'l-3', protocol_version: '1.0', primary: 'technique', objective: 'Connect geometric components into a figure.',
      rubric: { technique: 'Join the figure components' }, assignment: 'manual', synthetic: true } }), 201)
    const staffStudy = root + '/staff/studies/' + study.id
    await json(await c.request.patch(staffStudy + '/status?status=open'))
    await l.goto('/research')
    const panel = l.locator('article').filter({ has: l.getByRole('heading', { name: 'Synthetic figure pilot ' + info.project.name }) })
    await panel.getByLabel('Previous practice experience').selectOption('none')
    await panel.getByLabel('I confirm that I am at least 18 years old.').check()
    await panel.getByRole('checkbox', { name: /I choose to join/ }).check()
    await panel.getByRole('button', { name: 'Join pilot' }).click()
    await expect(panel.getByText('A coordinator will assign your study group.')).toBeVisible()
    const learnerCode = (await workspace(l)).participant
    await json(await c.request.post(staffStudy + '/participants/' + learnerCode + '/assignment', { data: { arm: 'tutorial_only' } }))
    await l.goto('/chat')
    await expect(l.getByRole('heading', { name: 'Tutorial-only pilot activity' })).toBeVisible()
    expect((await l.request.post('/api/chat', { data: { message: 'A lesson question' } })).status()).toBe(403)
    await l.goto('/research')
    await expect(panel.getByRole('heading', { name: 'Baseline assessment' })).toBeVisible()
    await screenshot(l, 'learner-assessment')
    const complete = async (phase: string) => {
      await panel.getByLabel('Practice artwork (JPEG, PNG or WebP)').setInputFiles(path.join(SAMPLES, 'sample-warli.jpg'))
      await panel.getByLabel('How did you approach the exercise?').fill('Synthetic practice reflection for ' + phase)
      await panel.getByRole('button', { name: 'Submit ' + phase + ' assessment' }).click()
    }
    await complete('baseline')
    await expect(panel.getByRole('link', { name: 'Open assigned lesson' })).toBeVisible()
    await panel.getByRole('link', { name: 'Open assigned lesson' }).click()
    await l.getByRole('button', { name: 'Mark lesson complete' }).click()
    await expect(l.getByRole('link', { name: 'Ask the Art Coach' })).toHaveCount(0)
    await l.getByRole('button', { name: 'Mark practice complete' }).click()
    await l.goto('/research')
    await panel.getByRole('button', { name: 'Record learning activity' }).click()
    await expect(panel.getByRole('heading', { name: 'Followup assessment' })).toBeVisible()
    await complete('followup')
    await expect(panel.getByRole('img', { name: 'Followup practice submission' })).toBeVisible()
    const assessments = await json<{ artwork: string }[]>(await l.request.get(root + '/studies/' + study.id + '/assessments'))
    expect(assessments).toHaveLength(2)
    for (const item of assessments) await grant('artwork_review', item.artwork)
    await panel.getByRole('button', { name: 'Request both independent reviews' }).click()
    await expect(panel.getByRole('status').filter({ hasText: 'Independent assessment requests recorded' })).toBeVisible()

    const documents = await json<{ document_id: string; art_form: string }[]>(await p.request.get(root + '/knowledge'))
    const doc = documents.filter((d) => d.art_form === 'warli')[info.project.name === 'desktop' ? 0 : 1]
    const correction = await json<{ id: string }>(await p.request.post(root + '/knowledge/' + doc.document_id + '/review'), 201)
    const correctionText = 'Synthetic vocabulary verification used only in isolated Phase 4 browser tests.'
    await json(await p.request.post(root + '/reviews/' + correction.id + '/revisions', { data: { expected_version: 0, action: 'submit',
      knowledge_status: 'reviewed_with_corrections', correction: correctionText } }))
    await json(await c.request.post(root + '/staff/knowledge/' + correction.id + '/moderate', { data: { approve: true, notes: 'Synthetic provenance check' } }))
    const refreshed = await json<{ content: string; document_id: string }[]>(await p.request.get(root + '/knowledge'))
    expect(refreshed.find((d) => d.document_id === doc.document_id)?.content).toBe(correctionText)
  } finally {
    await Promise.all([learner, practitioner, coordinator, second].map(({ context }) => context.close()))
  }
})
