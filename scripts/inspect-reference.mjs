// Read-only visual inspection of the separately served reference project.
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: {width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true });
const output = new URL('../qa/',import.meta.url);
await mkdir(output,{recursive:true});
try {
  await page.goto('http://127.0.0.1:4173/?demo');
  await page.screenshot({path:new URL('reference-start.png',output).pathname,fullPage:true});
  await page.locator('#ttName').fill('確認用選手');
  await page.locator('#ttStart').click();
  await page.locator('#spinBtn').click();
  await page.waitForFunction(()=>!document.querySelector('#spinBtn').classList.contains('is-busy'));
  await page.screenshot({path:new URL('reference-reels.png',output).pathname,fullPage:true});
  await page.locator('#demoToggle').click();
  await page.locator('[data-go="fork-hs"]').click();
  await page.screenshot({path:new URL('reference-path.png',output).pathname,fullPage:true});
  await page.locator('#demoToggle').click();
  await page.locator('[data-go="result"]').click();
  await page.screenshot({path:new URL('reference-result.png',output).pathname,fullPage:true});
  await writeFile(new URL('reference-observations.json',output),JSON.stringify({title:await page.title(),body:await page.locator('body').innerText()},null,2));
  console.log('Reference title, reels, career choice, result card inspected at 390 × 844.');
} finally { await browser.close(); }
