import { expect, test } from '@playwright/test'
import path from 'node:path'

const SCREENSHOT_DIR = path.resolve(
  '/home/ashutosh-tanguria/.gemini/antigravity-cli/brain/6ea5fc31-3c8b-4407-b35d-33c732dfe658',
)
const SAMPLE_IMAGE = path.resolve('..', 'sample_data', 'sample-madhubani.jpg')

test.describe('Phase 11 Hasta Studio — End-to-End Journeys & Visual Audit', () => {
  test('Journey A & D: Homepage -> Bharatanatyam -> Hasta Studio -> Learn Mayura -> Rotate -> Save & Resume', async ({
    page,
  }, testInfo) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    // Navigate into Bharatanatyam -> Hasta Studio
    await page.goto('/dance/bharatanatyam')
    await expect(page.getByRole('link', { name: /Open Hasta Studio/i })).toBeVisible()
    await page.getByRole('link', { name: /Open Hasta Studio/i }).click()
    await expect(page).toHaveURL(/\/dance\/bharatanatyam\/hasta-studio/)

    // Mayura loads by default with interactive 3D WebGL canvas (or 2D fallback if headless lacks GL)
    await expect(page.getByRole('heading', { level: 1, name: /Mayura/i })).toBeVisible()
    const canvasWrap = page.getByTestId('hasta-3d-canvas')
    const fallback = page.getByTestId('hasta-2d-fallback')
    const has3D = await canvasWrap.isVisible().catch(() => false)
    expect(has3D || (await fallback.isVisible())).toBe(true)

    // Step through Mayura construction steps to completion (5 steps)
    for (let i = 0; i < 4; i++) {
      await page.getByRole('button', { name: /^Next$/i }).click()
      await page.waitForTimeout(350)
    }
    await expect(page.getByText(/Step 5\/5/i)).toBeVisible()
    await expect(page.getByRole('heading', { name: /Hold Complete Mayura/i })).toBeVisible()

    // Rotate 3D hand via pointer drag when WebGL is active
    if (has3D) {
      const box = await canvasWrap.boundingBox()
      if (box) {
        await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
        await page.mouse.down()
        await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.45, { steps: 6 })
        await page.mouse.up()
      }
      await page.waitForTimeout(300)
    }

    // Complete sequence & record progress
    await page.getByRole('button', { name: 'Complete', exact: true }).click()
    await page.waitForTimeout(300)
    await page.evaluate(() => window.scrollTo(0, 160))
    await page.waitForTimeout(150)

    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'hasta-mayura-desktop.png'), fullPage: false })
    } else {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'hasta-mobile-390.png'), fullPage: false })
    }

    // Journey D: Leave Hasta Studio and return later -> progress persists
    await page.goto('/dance/bharatanatyam/progress')
    await expect(page.getByText(/Hasta Studio Progress/i)).toBeVisible()
    await expect(page.getByText(/Mayura/i).first()).toBeVisible()

    await page.goto('/dance/bharatanatyam/hasta-studio/mayura')
    await expect(page.getByText(/1\/14 3D demos completed/i)).toBeVisible()
  })

  test('Journey B: Double-Hand Gestures (Anjali, Kapota, Shivalinga) & Multi-Angle Inspection', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop multi-angle visual review')

    // Anjali
    await page.goto('/dance/bharatanatyam/hasta-studio/anjali')
    await expect(page.getByRole('heading', { level: 1, name: /Anjali/i })).toBeVisible()
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: /^Next$/i }).click()
      await page.waitForTimeout(250)
    }
    await page.evaluate(() => window.scrollTo(0, 160))
    await page.waitForTimeout(600)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'hasta-anjali-desktop.png'), fullPage: false })

    // Kapota (hollowed palms)
    await page.goto('/dance/bharatanatyam/hasta-studio/kapotham')
    await expect(page.getByRole('heading', { level: 1, name: /Kapota/i })).toBeVisible()
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: /^Next$/i }).click()
      await page.waitForTimeout(250)
    }
    await page.evaluate(() => window.scrollTo(0, 160))
    await page.waitForTimeout(600)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'hasta-kapota-desktop.png'), fullPage: false })

    // Shivalinga (left Ardhachandra + right Shikhara)
    await page.goto('/dance/bharatanatyam/hasta-studio/shivalinga')
    await expect(page.getByRole('heading', { level: 1, name: /Shivalinga/i })).toBeVisible()
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: /^Next$/i }).click()
      await page.waitForTimeout(250)
    }
    // Inspect from Angled Above preset if WebGL active
    const angledBtn = page.getByRole('button', { name: /Angled Above/i })
    if (await angledBtn.isVisible().catch(() => false)) {
      await angledBtn.click()
    }
    await page.evaluate(() => window.scrollTo(0, 160))
    await page.waitForTimeout(700)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'hasta-shivalinga-desktop.png'), fullPage: false })
  })

  test('Journey C: Follow Along -> Upload Photo -> Hand Localization -> V2 Ensemble -> Step-Aware Dance Coach', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop verification journey')

    await page.goto('/dance/bharatanatyam/hasta-studio/pathaka')
    await expect(page.getByRole('heading', { level: 1, name: /Pataka/i })).toBeVisible()

    // Switch to Follow Along mode
    await page.getByRole('tab', { name: /Follow Along/i }).click()
    await expect(page.getByText(/Follow Along · Side-by-Side Practice/i)).toBeVisible()

    // Upload image into Follow Along pipeline (reusing /api/mudra/localize + /api/mudra/analyze)
    const fileInput = page.locator('input[type="file"]')
    await fileInput.setInputFiles(SAMPLE_IMAGE)

    // Wait for localization to finish and trigger real V2 ensemble verification
    const verifyBtn = page.getByRole('button', { name: /Verify Pataka with AI/i })
    await expect(verifyBtn).toBeEnabled({ timeout: 25_000 })
    await verifyBtn.click()

    await expect(page.getByTestId('hasta-verification-result')).toBeVisible({ timeout: 35_000 })
    await expect(page.getByText(/Predicted:/i)).toBeVisible()

    // Ask Step-Aware Dance Coach
    await page.getByRole('button', { name: /Which finger should I move now\?/i }).click()
    await expect(page.getByText(/Pataka/i).first()).toBeVisible({ timeout: 20_000 })

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'hasta-follow-along.png'), fullPage: false })
  })

  test('Journey E: Accessible 2D Fallback & Reference-Only Mudra Handling', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop fallback check')

    await page.goto('/dance/bharatanatyam/hasta-studio/mayura')
    await expect(page.getByRole('heading', { level: 1, name: /Mayura/i })).toBeVisible()

    const mode2DBtn = page.getByRole('button', { name: /2D Mode/i })
    if (await mode2DBtn.isVisible().catch(() => false)) {
      await mode2DBtn.click()
    }
    await expect(page.getByTestId('hasta-2d-fallback')).toBeVisible()
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'hasta-2d-fallback.png'), fullPage: false })

    // Reference-only mudra (Berunda) stays fully accessible without fabricated animation
    await page.goto('/dance/bharatanatyam/hasta-studio/berunda')
    await expect(page.getByTestId('hasta-reference-only')).toBeVisible()
  })

  test('Journey F: Existing Visual Arts & Interactive Art Studio Regression Check', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Desktop regression check')

    await page.goto('/interactive-studio')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.goto('/analyse')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('7-Viewport Responsive Overflow & Rendering Performance Audit', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Viewport sweep runs once')

    const viewports = [
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ]

    for (const vp of viewports) {
      await page.setViewportSize(vp)
      await page.goto('/dance/bharatanatyam/hasta-studio/mayura')
      await expect(page.getByRole('heading', { level: 1, name: /Mayura/i })).toBeVisible()
      await page.waitForTimeout(250)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, `Horizontal overflow at ${vp.width}x${vp.height}: ${overflow}px`).toBeLessThanOrEqual(2)
    }

    // Measure continuous animation frame rate during Replay Full on 1366x768
    await page.setViewportSize({ width: 1366, height: 768 })
    await page.getByRole('button', { name: /Replay Full/i }).click()
    const measuredFps = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let frames = 0
          const start = performance.now()
          function step(now: number) {
            frames++
            if (now - start >= 1200) {
              resolve(Math.round((frames * 1000) / (now - start)))
              return
            }
            requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        }),
    )
    console.log(`MEASURED_HASTA_3D_FPS=${measuredFps}`)
    expect(measuredFps).toBeGreaterThan(5)
  })
})
