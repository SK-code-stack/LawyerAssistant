const puppeteer = require('d:/ai-wakeel-assistant/node_modules/puppeteer-core');
const path = require('path');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUTPUT_DIR = 'C:\\Users\\Talha\\.gemini\\antigravity\\brain\\3210fdc4-c0a0-4e3f-a124-0b30d4645360\\screenshots';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  console.log('Launching Chrome from:', CHROME_PATH);
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-gpu',
      '--window-size=1440,900',
    ],
  });

  const page = await browser.newPage();

  async function capture(filename) {
    const fullPath = path.join(OUTPUT_DIR, filename);
    await page.screenshot({ path: fullPath, fullPage: false });
    console.log(`Saved screenshot: ${filename}`);
  }

  // ==========================================
  // 1. DESKTOP (1440 x 900)
  // ==========================================
  console.log('\n--- Capturing 1440px Desktop ---');
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle0' });
  await delay(1000);

  // 1. Idle
  await capture('1440-idle.png');

  // 2. Listening with live transcript
  await page.evaluate(() => {
    window.__triggerListening('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(800);
  await capture('1440-listening.png');

  // 3. Compact mode during Confirmation Card
  await page.evaluate(() => {
    window.__triggerConfirmation('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(1400);
  await capture('1440-confirmation-compact.png');

  // 4. Working (Work Floor active)
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const approve = buttons.find((b) => b.textContent.includes('Approve'));
    if (approve) approve.click();
  });
  await delay(2500);
  await capture('1440-working-workfloor.png');

  // 5. Done (Preview Modal active)
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const skip = buttons.find((b) => b.textContent.includes('Skip to Review'));
    if (skip) skip.click();
  });
  await delay(1200);
  await capture('1440-done-preview.png');

  // ==========================================
  // 2. MOBILE (390 x 844 iPhone Standard)
  // ==========================================
  console.log('\n--- Capturing 390px Mobile ---');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle0' });
  await delay(1000);

  // 1. Mobile Idle
  await capture('390-idle.png');

  // 2. Mobile Listening
  await page.evaluate(() => {
    window.__triggerListening('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(800);
  await capture('390-listening.png');

  // 3. Mobile Confirmation (Compact)
  await page.evaluate(() => {
    window.__triggerConfirmation('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(1400);
  await capture('390-confirmation-compact.png');

  // 4. Mobile Done (Preview)
  await page.evaluate(() => {
    window.__triggerPreview('Custody arguments note');
  });
  await delay(1200);
  await capture('390-done-preview.png');

  await browser.close();
  console.log('\nAll verification screenshots captured successfully!');
}

run().catch((err) => {
  console.error('Capture error:', err);
  process.exit(1);
});
