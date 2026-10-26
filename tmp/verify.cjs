const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: '/tmp/screenshot_1_overview.png' });
  console.log('Screenshot 1 captured');

  // Toggle collapse sidebar
  const collapseBtn = await page.$('button[title="Collapse Sidebar"]');
  if (collapseBtn) {
    await collapseBtn.click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: '/tmp/screenshot_2_collapsed.png' });
    console.log('Screenshot 2 (collapsed) captured');
  } else {
    console.log('Collapse button not found');
  }

  // Click Free View button
  const freeViewBtn = await page.$('button:has-text("Free View")');
  if (freeViewBtn) {
    await freeViewBtn.click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: '/tmp/screenshot_3_freeview.png' });
    console.log('Screenshot 3 (freeview) captured');
  } else {
    console.log('Free View button not found');
  }

  await browser.close();
})();
