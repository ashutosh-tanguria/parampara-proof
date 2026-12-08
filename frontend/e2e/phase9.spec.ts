import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { expectNoHorizontalOverflow, skipSplash } from './helpers'

const directory = process.env.PP_PHASE9_EVIDENCE
const database = process.env.PP_PRODUCT_E2E_DATA

async function capture(page: Page, info: TestInfo, label: string) {
  if (!directory) return
  await mkdir(directory, { recursive: true })
  await page.screenshot({ path: path.join(directory, `${info.project.name}-${label}.png`), fullPage: true, animations: 'disabled' })
}

async function signup(page: Page, name: string, role = 'learner') {
  const response = await page.request.post('/api/auth/signup', { data: {
    username: `phase9-${randomUUID()}@example.invalid`, display_name: name, password: randomUUID(),
    role, art_form: role === 'craftsperson' ? 'warli' : null,
  } })
  expect(response.status(), await response.text()).toBe(201)
  return (await response.json()).user.id as number
}

test('guided drawing, Coach, persistent colouring and offline guest studio', async ({ page, context }, info) => {
  await skipSplash(page)
  await page.goto('/interactive-studio')
  await expect(page.getByRole('heading', { name: 'Interactive Art Studio' })).toBeVisible()
  await page.getByRole('button', { name: 'Save public Studio offline' }).click()
  await expect(page.getByText('Public Studio is ready for offline guest practice on this device.')).toBeVisible()
  const publicApiPaths = await page.evaluate(async () => {
    const cache = await caches.open('pp-public-studio-v1')
    return (await cache.keys()).map((request) => new URL(request.url).pathname).filter((name) => name.startsWith('/api/'))
  })
  expect(publicApiPaths).toEqual(['/api/guided-projects'])
  await page.getByRole('link', { name: /Decorative fish motif/ }).click()
  await page.getByRole('button', { name: 'Replay demonstration' }).click()
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeEnabled()
  await capture(page, info, 'animated-guided-tutorial')
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  await page.getByRole('button', { name: 'Mark step complete' }).click()
  await page.getByRole('button', { name: 'Next step' }).click()
  await expect(page.getByRole('heading', { name: 'Add the tail and fins' })).toBeFocused()
  await page.getByText('Art Coach · Add the tail and fins').click()
  await page.getByRole('button', { name: 'Explain this step' }).click()
  await expect(page.getByRole('log').getByText(/triangle behind the joint/)).toBeVisible()
  await capture(page, info, 'step-coach')
  const drawing = page.getByRole('img', { name: 'Your practice drawing' })
  await drawing.scrollIntoViewIfNeeded()
  const bounds = (await drawing.boundingBox())!
  await page.mouse.move(bounds.x + bounds.width * .26, bounds.y + 35)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width * .62, bounds.y + 60, { steps: 14 })
  await page.mouse.up()
  await expect(page.getByText('Drawing saved on this device.')).toBeVisible()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await capture(page, info, 'drawing-canvas')
  await page.getByRole('button', { name: 'Colouring', exact: true }).click()
  await page.getByRole('button', { name: /Fill region 1/ }).click()
  await expect(page.getByText(/1 of 2 regions filled/)).toBeVisible()
  await page.getByRole('button', { name: 'Undo colour' }).click()
  await expect(page.getByText(/0 of 2 regions filled/)).toBeVisible()
  await page.getByRole('button', { name: /Fill region 1/ }).click()
  await capture(page, info, 'colouring')
  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Saved drawing restored.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Add the tail and fins' })).toBeVisible()
  await page.getByRole('button', { name: 'Colouring', exact: true }).click()
  await expect(page.getByText(/1 of 2 regions filled/)).toBeVisible()
  await page.getByRole('button', { name: 'Drawing', exact: true }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PNG' }).click()])
  expect(download.suggestedFilename()).toBe('mithila-fish.png')
  await expectNoHorizontalOverflow(page)
  await context.setOffline(false)
})

test('creator publishes illustrated paid course and reviews sandbox learner assignment', async ({ page, browser }, info) => {
  test.skip(!database, 'Requires an isolated local sandbox database.')
  const base = new URL(String(info.project.use.baseURL)).origin
  const creator = await browser.newContext({ baseURL: base, viewport: page.viewportSize() ?? undefined })
  const teacher = await creator.newPage()
  await skipSplash(teacher)
  const uid = await signup(teacher, 'Studio test instructor', 'craftsperson')
  const profile = await teacher.request.put('/api/studio/profile', { data: {
    language: 'en', specialties: ['warli'], background: 'Synthetic teaching fixture', teaching: 'Shape study', publication: true,
  } })
  expect(profile.status()).toBe(200)
  const application = await teacher.request.post('/api/studio/applications/artisan', { data: { evidence: 'Synthetic test verification' } })
  expect(application.status()).toBe(201)
  execFileSync(process.env.PYTHON ?? 'python3', ['-c',
    'import sqlite3,sys\nwith sqlite3.connect(sys.argv[1]) as db: db.execute("UPDATE product_reviews SET status=\'approved\' WHERE user_id=? AND scope=\'artisan\'", (sys.argv[2],))',
    path.join(database!, 'app.db'), String(uid)])
  await teacher.goto('/creator-studio')
  await teacher.getByRole('button', { name: 'Create course', exact: true }).click()
  await teacher.getByLabel('Course title').fill('Warli geometric figure workshop')
  await teacher.getByLabel('Short description').fill('Join triangles and build a standing figure.')
  await teacher.getByLabel('Detailed description').fill('Practise the outline, then use a sketch to explain one decision.')
  await teacher.getByLabel('Tradition').selectOption('warli')
  await teacher.getByLabel('Learning objectives').fill('Join triangles, then complete arms and legs.')
  await teacher.getByLabel(/Sandbox price/).fill('120')
  await teacher.getByLabel(/I have rights/).check()
  await teacher.getByRole('button', { name: 'Save course draft' }).click()
  await expect(teacher.getByRole('heading', { name: 'Course builder' })).toBeVisible()
  const cid = teacher.url().split('/').at(-1)!
  await teacher.getByLabel('Lesson title').fill('Shape study')
  await teacher.getByLabel('Lesson instructions').fill('Draw two triangles with their tips together.')
  await teacher.getByLabel(/Tutorial steps/).fill('Set the waist guide.\nJoin the triangles.')
  await teacher.getByLabel('Guided visual project').selectOption('warli-standing')
  await teacher.getByLabel('YouTube link').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  await teacher.getByLabel('Video title and attribution').fill('YouTube resource fixture')
  await teacher.getByLabel('Video start in seconds').fill('10')
  await teacher.getByLabel('Video end in seconds').fill('45')
  await teacher.getByLabel('Assignment prompt').fill('Describe how you kept the two triangles in balance.')
  await teacher.getByRole('button', { name: 'Save lesson', exact: true }).click()
  await expect(teacher.getByRole('link', { name: 'Preview lesson 1' })).toBeVisible()
  await capture(teacher, info, 'course-builder')
  await teacher.getByRole('button', { name: 'Publish course', exact: true }).click()
  await teacher.getByRole('button', { name: 'Confirm publish', exact: true }).click()
  await expect(teacher.getByRole('button', { name: 'Archive course' })).toBeVisible()
  await skipSplash(page)
  await signup(page, 'Studio test learner')
  await page.goto('/courses')
  await expect(page.locator(`a[href='/courses/${cid}']`).filter({ hasText: 'Warli geometric figure workshop' })).toBeVisible()
  await capture(page, info, 'course-catalogue')
  await page.goto(`/courses/${cid}`)
  await expect(page.getByRole('link', { name: 'Shape study' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Reserve sandbox course order' }).click()
  await page.getByRole('button', { name: 'Simulate test payment' }).click()
  await expect(page.getByRole('button', { name: 'Request test refund' })).toBeVisible()
  await capture(page, info, 'sandbox-course-checkout')
  await page.goto(`/courses/${cid}`)
  await page.getByRole('link', { name: 'Shape study' }).click()
  await expect(page.getByRole('heading', { name: 'Shape study' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Load video from YouTube' })).toBeVisible()
  await capture(page, info, 'course-player-youtube')
  await page.getByLabel('Private submission').fill('I marked the centre to keep both triangle tips aligned.')
  await page.getByRole('button', { name: 'Submit assignment' }).click()
  await expect(page.getByText('Assignment sent to the instructor.')).toBeVisible()
  await teacher.goto('/creator-studio')
  await teacher.getByText('Shape study · Studio test learner · Awaiting feedback').click()
  await teacher.getByLabel('Instructor feedback').fill('Repeat the exercise with one narrower base.')
  await teacher.getByRole('button', { name: 'Save feedback' }).click()
  await expect(teacher.getByText('Feedback saved for the learner.')).toBeVisible()
  await capture(teacher, info, 'assignment-review')
  await capture(teacher, info, 'creator-dashboard-earnings')
  await page.reload()
  await expect(page.getByText(/one narrower base/)).toBeVisible()
  await page.getByRole('button', { name: 'Mark lesson complete' }).click()
  await expect(page.getByText(/Lesson completed/)).toBeVisible()
  await page.getByRole('button', { name: 'Message instructor' }).click()
  await expect(page).toHaveURL(/\/messages\/\d+/)
  await page.getByPlaceholder('Type your message').fill('Could we compare the width of the second triangle?')
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText('Could we compare the width of the second triangle?')).toBeVisible()
  await capture(page, info, 'human-messaging')
  await expectNoHorizontalOverflow(page)
  await creator.close()
})

test('adult invitation and institutional completion report', async ({ page, browser }, info) => {
  test.skip(!database, 'Requires an isolated classroom database.')
  const baseURL = new URL(String(info.project.use.baseURL)).origin
  const instructor = await browser.newContext({ baseURL, viewport: page.viewportSize() ?? undefined })
  const teacher = await instructor.newPage()
  const coordinatorId = await signup(teacher, 'Studio classroom coordinator', 'craftsperson')
  const setupProfile = await teacher.request.put('/api/studio/profile', { data: {
    language: 'en', specialties: ['warli'], background: 'Synthetic classroom context', teaching: 'Studio class', publication: true,
  } })
  expect(setupProfile.status()).toBe(200)
  const application = await teacher.request.post('/api/studio/applications/artisan', { data: { evidence: 'Synthetic classroom verification' } })
  expect(application.status()).toBe(201)
  execFileSync(process.env.PYTHON ?? 'python3', ['-c',
    'import sqlite3,sys\nwith sqlite3.connect(sys.argv[1]) as db: db.execute("UPDATE product_reviews SET status=\'approved\' WHERE user_id=? AND scope=\'artisan\'", (sys.argv[2],))',
    path.join(database!, 'app.db'), String(coordinatorId)])
  const course = await teacher.request.post('/api/courses', { data: {
    title: 'Classroom line foundations', summary: 'Short practice in steady lines.', description: 'Compare horizontal and vertical lines.',
    art_form: 'warli', level: 'beginner', language: 'en', objectives: 'Make two short lines.', minutes: 10, price_minor: 0, rights_confirmed: true,
  } })
  expect(course.status()).toBe(201)
  const cid = (await course.json()).id as string
  const lesson = await teacher.request.post(`/api/courses/${cid}/lessons`, { data: {
    module: 'Foundations', position: 1, title: 'Start with two lines', instructions: 'Practise stopping at a chosen point.',
  } })
  expect(lesson.status()).toBe(201)
  expect((await teacher.request.post(`/api/courses/${cid}/state/publish`)).status()).toBe(200)
  await skipSplash(teacher)
  await teacher.goto('/classrooms')
  await teacher.getByLabel('Organization name').fill('Practice Classroom Fixture')
  await teacher.getByRole('button', { name: 'Create organization' }).click()
  await teacher.getByLabel('Group name').fill('Saturday drawing group')
  await teacher.getByRole('button', { name: 'Create learning group' }).click()
  await teacher.getByRole('link', { name: 'Saturday drawing group' }).click()

  await skipSplash(page)
  await signup(page, 'Adult classroom learner fixture')
  const learner = await page.request.get('/api/auth/me')
  const username = (await learner.json()).user.username as string
  await teacher.getByLabel('Registered username').fill(username)
  await teacher.getByRole('button', { name: 'Create one-time code' }).click()
  const invite = await teacher.getByText(/Share this 24-hour code/).locator('strong').textContent()
  expect(invite).toHaveLength(43)
  await teacher.getByLabel('Published course').selectOption(cid)
  await teacher.getByRole('button', { name: 'Assign course' }).click()
  await expect(teacher.getByText('Course assigned.')).toBeVisible()

  await page.goto('/classrooms')
  await page.getByLabel('One-time invitation code').fill(invite!)
  await page.getByLabel(/I am an adult/).check()
  await page.getByRole('button', { name: 'Join learning group' }).click()
  await page.getByRole('link', { name: 'Classroom line foundations' }).click()
  await page.getByRole('link', { name: 'Start with two lines' }).click()
  await page.getByRole('button', { name: 'Mark lesson complete' }).click()
  await expect(page.getByText(/Lesson completed/)).toBeVisible()
  await teacher.reload()
  await expect(teacher.getByText('1 of 1 lessons complete')).toBeVisible()
  await capture(teacher, info, 'institutional-portal')
  await expectNoHorizontalOverflow(page)
  await instructor.close()
})
