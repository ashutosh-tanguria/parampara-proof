import { expect, test } from '@playwright/test'
import { collectProblems, expectNoHorizontalOverflow, skipSplash } from './helpers'

const ARTIFACTS = '/home/ashutosh-tanguria/.gemini/antigravity-cli/brain/8d1782c0-284b-4fab-8d21-df88c60cf75b'

const ALL_PAGES: Array<[string, string, string | null]> = [
  ['homepage', '/', null],
  ['visual-arts', '/art-forms', `${ARTIFACTS}/audit_visual_arts.png`],
  ['art-studio', '/interactive-studio', null],
  ['analyse', '/analyse', null],
  ['bharatanatyam', '/dance/bharatanatyam', null],
  ['mudra-encyclopedia', '/dance/bharatanatyam/mudras', `${ARTIFACTS}/audit_mudra_encyclopedia.png`],
  ['mudra-detail', '/dance/bharatanatyam/mudras/pathaka', `${ARTIFACTS}/audit_mudra_detail.png`],
  ['mudra-studio', '/dance/bharatanatyam/studio', null],
  ['dance-learn', '/dance/bharatanatyam/learn', null],
  ['dance-practice', '/dance/bharatanatyam/practice', null],
  ['dance-coach', '/chat?domain=dance', null],
  ['my-learning', '/portfolio', `${ARTIFACTS}/audit_my_learning.png`],
  ['courses', '/courses', `${ARTIFACTS}/audit_courses.png`],
  ['practitioners', '/artisans', null],
  ['credits', '/credits', null],
]

const AUDIT_VIEWPORTS: Array<[number, number]> = [
  [360, 800],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
]

test.describe('Phase 10 15-Page Console, Network & 7-Viewport Responsive Audit', () => {
  test.beforeEach(({ page: _page }, testInfo) => {
    void _page
    test.skip(testInfo.project.name !== 'desktop')
  })

  test('all 15 pages render cleanly on desktop with zero console errors, zero failed requests, and zero horizontal overflow', async ({ page }) => {
    await skipSplash(page)
    await page.setViewportSize({ width: 1366, height: 768 })

    for (const [name, route, shotPath] of ALL_PAGES) {
      const problems = collectProblems(page)
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('h1').first(), `Missing h1 on ${name}`).toBeVisible()
      await expectNoHorizontalOverflow(page)
      if (shotPath) {
        await page.screenshot({ path: shotPath, fullPage: false })
      }
      expect(problems, `Console/network problems on ${name} (${route})`).toEqual([])
    }
  })

  test('key multi-domain pages have zero horizontal overflow across all 7 representative viewports', async ({ page }) => {
    await skipSplash(page)
    const keyRoutes = ['/', '/art-forms', '/dance/bharatanatyam', '/dance/bharatanatyam/mudras', '/dance/bharatanatyam/studio', '/portfolio']

    for (const [w, h] of AUDIT_VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h })
      for (const route of keyRoutes) {
        await page.goto(route)
        await page.waitForLoadState('networkidle')
        await expect(page.locator('h1').first(), `${route} @ ${w}x${h}`).toBeVisible()
        await expectNoHorizontalOverflow(page)
      }
    }
  })
})
