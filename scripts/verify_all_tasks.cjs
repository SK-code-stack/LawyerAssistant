const puppeteer = require('d:/ai-wakeel-assistant/node_modules/puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUTPUT_DIR = 'C:\\Users\\Talha\\.gemini\\antigravity\\brain\\3210fdc4-c0a0-4e3f-a124-0b30d4645360\\screenshots';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  console.log('Launching browser...');
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  const page = await browser.newPage();

  async function capture(filename) {
    const fullPath = path.join(OUTPUT_DIR, filename);
    await page.screenshot({ path: fullPath, fullPage: false });
    console.log(`Saved screenshot: ${filename}`);
  }

  // 1. Trigger confirmation
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
  await delay(800);

  await page.evaluate(() => {
    window.__triggerConfirmation('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(1000);

  // Click "Approve ➔" button
  console.log('Clicking Approve button...');
  const buttons = await page.$$('button');
  for (const btn of buttons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text && text.includes('Approve')) {
      await btn.click();
      break;
    }
  }
  await delay(1200);

  // In WorkFloor, click "Skip to Review ➔"
  console.log('Clicking Skip to Review button in WorkFloor...');
  const skipButtons = await page.$$('button');
  for (const btn of skipButtons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text && text.includes('Skip to Review')) {
      await btn.click();
      break;
    }
  }
  await delay(1500);

  // 2. Capture Language Selection Step
  await capture('reel-language-choice-step.png');

  // 3. Click "Urdu Voiceover"
  console.log('Clicking Urdu Voiceover button...');
  const urduButtons = await page.$$('button');
  for (const btn of urduButtons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text && text.includes('Urdu Voiceover')) {
      await btn.click();
      break;
    }
  }
  // Wait for synthesis progress bar (takes ~1.8s) + transition to preview
  await delay(3200);
  await capture('preview-urdu-voiceover.png');

  // 4. Click "English Voiceover" in Preview to switch
  console.log('Clicking English Voiceover switcher...');
  const enButtons = await page.$$('button');
  for (const btn of enButtons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text && text.includes('English Voiceover')) {
      await btn.click();
      break;
    }
  }
  await delay(1500);
  await capture('preview-english-voiceover.png');

  console.log('Verification finished!');
  await browser.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
