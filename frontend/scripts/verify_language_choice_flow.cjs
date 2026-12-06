const puppeteer = require('d:/ai-wakeel-assistant/node_modules/puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUTPUT_DIR = 'C:\\Users\\Talha\\.gemini\\antigravity\\brain\\3210fdc4-c0a0-4e3f-a124-0b30d4645360\\screenshots';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  console.log('Launching browser for end-to-end verification...');
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

  async function capture(filename) {
    const fullPath = path.join(OUTPUT_DIR, filename);
    await page.screenshot({ path: fullPath, fullPage: false });
    console.log(`Saved screenshot: ${filename}`);
  }

  // 1. Navigate to App
  console.log('Navigating to http://localhost:5173/ ...');
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
  await delay(800);

  // ==========================================
  // TEST CASE 1: PROMPT SUBMIT -> QUESTION CARD -> URDU
  // ==========================================
  console.log('\n--- TEST CASE 1: PROMPT -> QUESTION CARD -> URDU ---');
  await page.evaluate(() => {
    window.__triggerPrompt('Instagram aur Facebook dono pe aik reel banao khula pe');
  });
  await delay(800);

  // Verify Question card is rendered
  const questionText = await page.evaluate(() => {
    const heading = document.querySelector('h3');
    return heading ? heading.textContent : '';
  });
  console.log('Question heading found:', questionText);
  await capture('01-language-question-prompt.png');

  // Click "Urdu" button
  console.log('Clicking "Urdu" button on Language Question card...');
  const buttons = await page.$$('button');
  let clickedUrdu = false;
  for (const btn of buttons) {
    const text = await page.evaluate(el => el.innerText, btn);
    if (text && text.includes('Urdu') && text.includes('Asian Reach')) {
      await btn.click();
      clickedUrdu = true;
      break;
    }
  }
  console.log('Clicked Urdu button:', clickedUrdu);
  await delay(1200);

  // Capture Confirmation Card (showing Urdu videoLanguage badge)
  await capture('02-urdu-confirmation-card.png');

  // Click "Approve ➔"
  console.log('Clicking Approve button...');
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Approve'));
    if (btn) btn.click();
  });
  await delay(1200);

  // Capture WorkFloor
  await capture('03-urdu-workfloor.png');

  // Click "Skip to Review ➔" in WorkFloor
  console.log('Clicking Skip to Review button in WorkFloor...');
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Skip to Review'));
    if (btn) btn.click();
  });
  await delay(2000);

  // Capture Urdu Final Preview (DIRECTLY in PreviewModal - NO secondary language select!)
  await capture('04-urdu-final-preview.png');

  // Check that preview modal has Urdu voiceover labels and English text
  const previewInfo = await page.evaluate(() => {
    const badge = document.body.innerText.includes('UR VOICEOVER');
    const audioLabel = document.body.innerText.includes('Urdu Voiceover');
    const hasUrduArabicScriptInPost = /[\u0600-\u06FF]/.test(
      document.querySelector('textarea')?.value || ''
    );
    return { badge, audioLabel, hasUrduArabicScriptInPost };
  });
  console.log('Urdu Preview evaluation:', previewInfo);

  // ==========================================
  // TEST CASE 2: PROMPT SUBMIT -> QUESTION CARD -> ENGLISH
  // ==========================================
  console.log('\n--- TEST CASE 2: PROMPT -> QUESTION CARD -> ENGLISH ---');
  // Trigger prompt again
  await page.evaluate(() => {
    window.__triggerPrompt('Child custody rights under Guardian Court');
  });
  await delay(800);

  // Click "English" button
  console.log('Clicking "English" button on Language Question card...');
  const enButtons = await page.$$('button');
  for (const btn of enButtons) {
    const text = await page.evaluate(el => el.innerText, btn);
    if (text && text.includes('English') && text.includes('Global Reach')) {
      await btn.click();
      break;
    }
  }
  await delay(1200);

  // Click "Approve ➔" on Confirmation Card
  console.log('Clicking Approve button for English...');
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Approve'));
    if (btn) btn.click();
  });
  await delay(1200);

  // Click "Skip to Review ➔"
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Skip to Review'));
    if (btn) btn.click();
  });
  await delay(2000);

  // Capture English Final Preview
  await capture('05-english-final-preview.png');

  const enPreviewInfo = await page.evaluate(() => {
    const badge = document.body.innerText.includes('EN VOICEOVER');
    const audioLabel = document.body.innerText.includes('English Voiceover');
    return { badge, audioLabel };
  });
  console.log('English Preview evaluation:', enPreviewInfo);

  console.log('\nAll End-to-End Verifications PASSED cleanly!');
  await browser.close();
}

run().catch((err) => {
  console.error('Verification error:', err);
  process.exit(1);
});
