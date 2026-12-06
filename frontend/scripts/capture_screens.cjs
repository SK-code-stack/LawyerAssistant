const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUTPUT_DIR = 'C:\\Users\\syed2\\.gemini\\antigravity\\brain\\c0287f56-3100-41e9-a499-c6a656a021b9\\screenshots';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function runCapture() {
  console.log('Launching Chrome from:', CHROME_PATH);
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--window-size=1440,900',
    ],
  });

  const page = await browser.newPage();

  async function shot(filename) {
    const fullPath = path.join(OUTPUT_DIR, filename);
    await page.screenshot({ path: fullPath, fullPage: false });
    console.log(`Saved screenshot: ${filename}`);
  }

  // ==========================================
  // DESKTOP RUN (1440 x 900)
  // ==========================================
  console.log('\n--- Capturing Desktop (1440px) ---');
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle0' });
  await delay(800);

  // 1. Desktop Idle
  await shot('desktop-1-idle.png');

  // 2. Desktop Listening with transcript
  await page.evaluate(() => {
    window.__triggerListening('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(600);
  await shot('desktop-2-listening-transcript.png');

  // 3. Desktop Confirmation Card
  await page.evaluate(() => {
    window.__triggerConfirmation('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(1200);
  await shot('desktop-3-confirmation-card.png');

  // 4. Desktop Work Floor mid-job
  // Click "Approve" button
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const approve = buttons.find((b) => b.textContent.includes('Approve'));
    if (approve) approve.click();
  });
  await delay(3500); // 3.5 seconds into the 12s job
  await shot('desktop-4-workfloor-midjob.png');

  // 5. Desktop Final Preview
  // Wait for work floor to finish or skip
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const skip = buttons.find((b) => b.textContent.includes('Skip to Review'));
    if (skip) skip.click();
  });
  await delay(1200);
  await shot('desktop-5-final-preview.png');

  // 6. Desktop History Drawer
  await page.evaluate(() => {
    window.__openHistory();
  });
  await delay(800);
  await shot('desktop-6-history-drawer.png');

  // ==========================================
  // MOBILE RUN (390 x 844 iPhone Standard)
  // ==========================================
  console.log('\n--- Capturing Mobile (390px) ---');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle0' });
  await delay(800);

  // 1. Mobile Idle
  await shot('mobile-1-idle.png');

  // 2. Mobile Listening with transcript
  await page.evaluate(() => {
    window.__triggerListening('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(600);
  await shot('mobile-2-listening-transcript.png');

  // 3. Mobile Confirmation Card
  await page.evaluate(() => {
    window.__triggerConfirmation('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(1200);
  await shot('mobile-3-confirmation-card.png');

  // 4. Mobile Work Floor mid-job
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const approve = buttons.find((b) => b.textContent.includes('Approve'));
    if (approve) approve.click();
  });
  await delay(3500);
  await shot('mobile-4-workfloor-midjob.png');

  // 5. Mobile Final Preview
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const skip = buttons.find((b) => b.textContent.includes('Skip to Review'));
    if (skip) skip.click();
  });
  await delay(1200);
  await shot('mobile-5-final-preview.png');

  // 6. Mobile History Drawer
  await page.evaluate(() => {
    window.__openHistory();
  });
  await delay(800);
  await shot('mobile-6-history-drawer.png');

  await browser.close();
  console.log('\nAll 12 screenshots captured with precision!');
}

runCapture().catch((err) => {
  console.error('Error during capture:', err);
  process.exit(1);
});
