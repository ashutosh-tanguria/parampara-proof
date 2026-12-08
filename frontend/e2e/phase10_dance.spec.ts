import { expect, test } from '@playwright/test'
import path from 'node:path'

const SAMPLE_IMG = path.resolve(process.cwd(), '../sample_data/sample-warli.jpg')
const ARTIFACTS = '/home/ashutosh-tanguria/.gemini/antigravity-cli/brain/8d1782c0-284b-4fab-8d21-df88c60cf75b'

test.describe('Phase 10 Bharatanatyam & Multi-Domain Journeys', () => {
  test('Journey A & B: Homepage -> Dance -> Encyclopedia -> Mudra Studio -> Full-Body Manual Crop -> V2 Inference -> Coach -> Progress', async ({ page }, testInfo) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /Learn, Practise and Preserve/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /Explore Visual Arts/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /Explore Dance/i })).toBeVisible()

    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: `${ARTIFACTS}/phase10_home_desktop.png`, fullPage: false })
    }

    // Navigate to Bharatanatyam landing
    await page.getByRole('link', { name: /Explore Dance/i }).click()
    await expect(page).toHaveURL(/\/dance\/bharatanatyam/)
    await expect(page.getByRole('heading', { name: /Bharatanatyam/i }).first()).toBeVisible()

    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: `${ARTIFACTS}/phase10_dance_landing.png`, fullPage: false })
    } else {
      await page.screenshot({ path: `${ARTIFACTS}/phase10_dance_mobile.png`, fullPage: false })
    }

    // Explore 50-Mudra Encyclopedia & search alternative spelling 'Pataka'
    await page.getByRole('link', { name: /Explore All Mudras/i }).click()
    await expect(page).toHaveURL(/\/dance\/bharatanatyam\/mudras/)
    await expect(page.getByText(/Showing 50 of 50/i)).toBeVisible()
    const searchBox = page.getByPlaceholder(/Search by name, spelling/i)
    await searchBox.fill('Pataka')
    await expect(page.getByRole('link', { name: 'Pataka', exact: true })).toBeVisible()

    // Open Pataka detail page & go to Mudra Studio
    await page.getByRole('link', { name: 'Pataka', exact: true }).click()
    await expect(page).toHaveURL(/\/dance\/bharatanatyam\/mudras\/pathaka/)
    await expect(page.getByText(/Model Label: Pathaka/i)).toBeVisible()
    await page.getByRole('link', { name: /Start Practice in Mudra Studio/i }).click()
    await expect(page).toHaveURL(/\/dance\/bharatanatyam\/studio/)

    // Upload image -> Localization -> Switch to Manual Hand Crop -> Run real V2 Ensemble Inference
    const fileInput = page.locator('input[type="file"][aria-label="Upload mudra photograph"]')
    await fileInput.setInputFiles(SAMPLE_IMG)
    await expect(page.getByRole('button', { name: /Manual Hand Crop/i })).toBeVisible()
    await page.getByRole('button', { name: /Manual Hand Crop/i }).click()
    await expect(page.getByText(/Manual Crop Active/i)).toBeVisible()

    await page.getByRole('button', { name: /Analyze Gesture/i }).click()
    await expect(page.getByText(/Top-3 Supported Labels/i)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(/Actual region analyzed/i)).toBeVisible()

    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: `${ARTIFACTS}/phase10_mudra_studio.png`, fullPage: false })
    }

    // Open Side-by-Side Reference Comparison
    await page.getByRole('button', { name: /Open Side-by-Side Comparison/i }).click()
    await expect(page.getByText(/Target Reference:/i)).toBeVisible()

    // Ask AI Dance Coach inside Mudra Studio
    const coachInput = page.getByPlaceholder(/Ask about a mudra/i)
    await coachInput.fill('What is the difference between Pathaka and Tripathaka?')
    await page.getByRole('button', { name: 'Ask', exact: true }).click()
    await expect(page.getByText(/AI Coach · OpenRouter \+ Dance RAG|Grounded Local/i).first()).toBeVisible({ timeout: 30_000 })

    // Save practice note and verify Progress page
    await page.getByRole('button', { name: /Save Practice Note/i }).click()
    await expect(page.getByText(/Practice saved to your Bharatanatyam learning progress/i)).toBeVisible()

    await page.goto('/dance/bharatanatyam/progress')
    await expect(page.getByRole('heading', { name: /Bharatanatyam Progress/i })).toBeVisible()
    await expect(page.getByText(/Practice Attempt History/i)).toBeVisible()
  })

  test('Journey C & D: Camera UI handling + Practice Challenges + Recall Challenge + Curriculum', async ({ page }) => {
    // Camera open & graceful stop/fallback in headless Chromium
    await page.goto('/dance/bharatanatyam/studio?mode=recall_challenge&gesture=tripathaka')
    await expect(page.getByText(/Recall Challenge Active/i)).toBeVisible()
    await page.getByRole('button', { name: /Open Camera/i }).click()
    await expect(page.getByText(/Live Camera Capture/i)).toBeVisible()
    await page.getByRole('button', { name: /Stop Camera/i }).click()
    await expect(page.getByText(/Live Camera Capture/i)).toBeHidden()

    // Reveal reference in Recall Challenge
    await page.getByRole('button', { name: /Reveal Reference/i }).click()
    await expect(page.getByText(/ring finger/i).first()).toBeVisible()

    // Practice Challenges (Flashcards, Identify, Compare, Quiz)
    await page.goto('/dance/bharatanatyam/practice')
    await expect(page.getByRole('heading', { name: /Practice Challenges/i })).toBeVisible()
    await page.getByRole('tab', { name: /Compare Similar Gestures/i }).click()
    await expect(page.getByText(/Pataka vs. Tripataka/i)).toBeVisible()

    // Structured 6-module curriculum
    await page.goto('/dance/bharatanatyam/learn')
    await expect(page.getByRole('heading', { name: /Learn Bharatanatyam Mudras/i })).toBeVisible()
    await expect(page.getByText(/Module 1/i).first()).toBeVisible()
    await expect(page.getByText(/Module 6/i).first()).toBeVisible()
  })

  test('Journey F: Existing Visual Arts Regression + Two-Domain Model Info + Shared AI Coach', async ({ page }, testInfo) => {
    await page.goto('/art-forms')
    await expect(page.getByRole('heading', { name: /Art Forms|Explore/i }).first()).toBeVisible()

    // About & two-domain model transparency page
    await page.goto('/about')
    await expect(page.getByText(/CLIP ViT-B\/32 \+ Logistic Regression/i)).toBeVisible()
    await expect(page.getByText(/ConvNeXt-Tiny \+ EfficientNetV2-S Ensemble/i)).toBeVisible()
    await expect(page.getByText('95.74%', { exact: true })).toBeVisible()
    await expect(page.getByText('98.21%', { exact: true })).toBeVisible()

    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: `${ARTIFACTS}/phase10_about_models.png`, fullPage: false })
    }

    // Shared AI Coach domain switching
    await page.goto('/chat')
    await page.getByRole('tab', { name: /Bharatanatyam Dance Coach/i }).click()
    await expect(page.getByRole('heading', { name: /Bharatanatyam AI Dance Coach/i })).toBeVisible()
  })
})
