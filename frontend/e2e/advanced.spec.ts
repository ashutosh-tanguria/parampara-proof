import { expect, test } from '@playwright/test'
import path from 'node:path'
import { analyseSample, expectNoHorizontalOverflow, SAMPLES, skipSplash } from './helpers'

test.skip(process.env.VISION_ADVANCED_FEEDBACK_ENABLED !== '1', 'Requires opt-in advanced analysis')

test.beforeEach(async ({ page }) => { await skipSplash(page) })

test('palette, credited reference, previous practice, local coach and deletion', async ({ page }) => {
  await analyseSample(page, 'warli', 'Warli')
  const first = page.url()
  await expect(page.getByRole('list', { name: 'Artwork photo palette' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sahakol41' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What to practise next' })).toBeVisible()
  await page.getByRole('link', { name: 'Ask the Art Coach' }).click()
  await expect(page.getByRole('heading', { name: 'Chat with the Parampara coach' })).toBeVisible()
  await page.getByRole('button', { name: 'What should I practise next?' }).click()
  await expect(page.getByRole('link', { name: /Human Figures/ }).last()).toBeVisible()
  await analyseSample(page, 'warli', 'Warli')
  const second = page.url()
  expect(second).not.toBe(first)
  const earlier = page.getByLabel('Earlier review')
  await earlier.selectOption({ index: 1 })
  await expect(page.getByRole('img', { name: 'Earlier practice artwork' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Current photo palette' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete private review' }).click()
  await page.waitForURL('**/portfolio')
  await page.goto(second)
  await expect(page.getByRole('heading', { name: 'We could not find this analysis' })).toBeVisible()
})

test('blank photo gives a retake step and suppresses the style and palette', async ({ page }) => {
  await page.goto('/analyse')
  await page.getByLabel('Artwork image file').setInputFiles(path.join(SAMPLES, 'junk-blank.jpg'))
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: /Warli/ }).first().click()
  await page.getByRole('button', { name: 'Analyse artwork' }).click()
  await expect(page.getByRole('heading', { name: 'Retake the artwork photo' })).toBeVisible()
  await expect(page.getByText(/Almost no detail is visible/).first()).toBeVisible()
  await expect(page.getByRole('list', { name: 'Artwork photo palette' })).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})

test('guidance for artwork outside the classifier categories', async ({ page }) => {
  await analyseSample(page, 'kalamkari', 'Kalamkari')
  await expect(page.getByRole('heading', { name: 'Guided self-review' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Plan a Textile Repeat' })).toBeVisible()
})
