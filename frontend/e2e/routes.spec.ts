import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { collectProblems, expectImagesLoaded, expectNoHorizontalOverflow, scrollThrough, skipSplash } from './helpers'

const ROUTES: Array<[string, string]> = [
  ['home', '/'],
  ['art-forms', '/art-forms'],
  ['art-form-warli', '/art-forms/warli'],
  ['art-form-pattachitra', '/art-forms/pattachitra'],
  ['learn', '/learn'],
  ['lesson', '/learn/l-3'],
  ['teachers', '/teachers'],
  ['marketplace', '/marketplace'],
  ['login', '/login'],
  ['signup', '/signup'],
  ['account', '/account'],
  ['messages', '/messages'],
  ['analyse', '/analyse'],
  ['chat', '/chat'],
  ['community', '/community'],
  ['portfolio', '/portfolio'],
  ['credits', '/credits'],
  ['about', '/about'],
  ['not-found', '/this-page-does-not-exist'],
]
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1536, 1920]
const SHOT_WIDTHS = new Set([390, 1440])
const OUT = path.resolve(import.meta.dirname, '..', '..', 'docs', 'screenshots', 'phase-1', 'routes')

test.describe('every route at every breakpoint', () => {
  // The viewport is set per test, so run this block once (desktop project) instead of twice.
  test.beforeEach(({ page: _page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop')
  })
  for (const [name, url] of ROUTES) {
    for (const width of WIDTHS) {
      test(`${name} @ ${width}px`, async ({ page }) => {
        await skipSplash(page)
        const problems = collectProblems(page)
        await page.setViewportSize({ width, height: width < 768 ? 800 : 900 })
        await page.goto(url)
        await page.waitForLoadState('networkidle')
        await expect(page.locator('h1').first()).toBeVisible()
        await scrollThrough(page)
        await expectNoHorizontalOverflow(page)
        await expectImagesLoaded(page)
        if (process.env.PP_LEGACY_ROUTE_EVIDENCE === '1' && SHOT_WIDTHS.has(width)) {
          fs.mkdirSync(OUT, { recursive: true })
          await page.screenshot({ path: path.join(OUT, `${name}-${width}.png`), fullPage: true })
        }
        expect(problems).toEqual([])
      })
    }
  }
})

test('the mobile homepage opens directly and keeps learning and analysis in reach', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile')
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 }).first()).toContainText('Carry it forward')
  const nav = page.getByRole('navigation', { name: 'Primary' })
  await expect(nav.getByRole('link', { name: 'Learn' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Analyse' })).toBeVisible()
})

test('deep link on refresh and friendly 404s', async ({ page }) => {
  await skipSplash(page)
  await page.goto('/art-forms/warli')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Warli')
  await page.goto('/art-forms/not-a-real-form')
  await expect(page.getByText('We could not find that art form')).toBeVisible()
  await page.goto('/analysis/' + '0'.repeat(32))
  await expect(page.getByText('We could not find this analysis')).toBeVisible()
  await page.goto('/totally/unknown')
  await expect(page.getByText('We could not find that page')).toBeVisible()
})

test('truthfulness: banned claims never appear in the UI text', async ({ page }) => {
  await skipSplash(page)
  const banned = [/expert-verified/i, /Crafts Council/i, /78\/100/, /\/100/, /100\+ Expert/i, /Authentic Mastercraft/i, /Ananya/, /Expert Lessons/i]
  for (const [, url] of ROUTES) {
    await page.goto(url)
    await page.waitForLoadState('networkidle')
    const text = await page.locator('body').innerText()
    for (const rx of banned) expect(text, `${url} contains ${rx}`).not.toMatch(rx)
  }
})

test('keyboard: skip link and tab order reach the main content', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop')
  await skipSplash(page)
  await page.goto('/')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to main content' })
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#main')).toBeFocused()
})

test('reduced motion and 200% zoom do not break the layout', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop')
  await skipSplash(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 640, height: 800 }) // 1280 px at 200% zoom
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await expectNoHorizontalOverflow(page)
})
