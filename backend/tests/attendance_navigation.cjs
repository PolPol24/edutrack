// Run with a Playwright-enabled NODE_PATH against the local Atlas preview.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const base = process.env.ATLAS_PREVIEW_URL || 'https://127.0.0.1:3001';
const output = path.join(__dirname, '../../tmp/attendance-navigation');
fs.mkdirSync(output, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: process.env.ATLAS_BROWSER_CHANNEL || 'msedge', headless: true });
  let checks = 0;
  const check = (value, label) => { assert.ok(value, label); checks++; };
  const cases = {
    student: { label: 'Student', allowed: ['My Schedule'], forbidden: ['Rooms', 'Class Schedules', 'Attendance', 'Attendance Kiosk', 'Kiosk Management'], pages: ['schedule'] },
    registrar: { label: 'Registrar', allowed: ['Class Schedules', 'Attendance'], forbidden: ['Rooms', 'My Schedule', 'Attendance Kiosk', 'Kiosk Management'], pages: ['schedule', 'attendance'] },
    admin: { label: 'Administrator', allowed: ['Class Schedules', 'Attendance', 'Rooms', 'Configuration'], forbidden: ['My Schedule', 'Attendance Kiosk', 'Kiosk Management'], pages: ['schedule', 'attendance', 'rooms', 'configuration'] },
  };
  try {
    for (const [role, spec] of Object.entries(cases)) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const login = await context.request.post(`${base}/api/session`, { data: { email: `${role}@edutrack.edu`, password: 'password' } });
      assert.equal(login.status(), 200, `${role} login`);
      const page = await context.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.goto(`${base}/${role}/dashboard`);
      const nav = page.getByRole('navigation', { name: `${spec.label} navigation`, exact: true });
      for (const name of spec.allowed) check(await nav.getByRole('link', { name, exact: true }).count() === 1, `${role}: required desktop tab ${name}`);
      for (const name of spec.forbidden) check(await nav.getByRole('link', { name, exact: true }).count() === 0, `${role}: excluded desktop tab ${name}`);
      await page.screenshot({ path: path.join(output, `${role}-desktop.png`), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 }); await page.getByRole('button', { name: 'More tabs', exact: true }).click();
      const all = page.getByRole('navigation', { name: `${spec.label} all tabs`, exact: true });
      for (const name of spec.allowed) check(await all.getByRole('link', { name, exact: true }).isVisible(), `${role}: required mobile tab ${name}`);
      for (const name of spec.forbidden) check(await all.getByRole('link', { name, exact: true }).count() === 0, `${role}: excluded mobile tab ${name}`);
      await page.screenshot({ path: path.join(output, `${role}-mobile.png`), fullPage: true });
      await page.getByRole('button', { name: 'Close navigation', exact: true }).click(); await page.setViewportSize({ width: 1440, height: 1000 });
      for (const route of spec.pages) {
        const response = await page.goto(`${base}/${role}/${route}`); assert.equal(response.status(), 200);
        await page.waitForLoadState('networkidle');
        check(await page.locator('a[href="/attendance/kiosk"]').count() === 0, `${role}/${route}: no kiosk client launcher`);
      }
      if (role === 'admin') {
        await page.goto(`${base}/admin/configuration`);
        const tabs = page.getByRole('tablist', { name: 'Configuration tabs' });
        check(await tabs.getByRole('tab', { name: 'Academic Settings' }).getAttribute('aria-selected') === 'true', 'Academic Settings remains the default');
        await tabs.getByRole('tab', { name: 'Kiosk Management', exact: true }).click();
        await page.getByRole('heading', { name: 'Kiosk Management', exact: true }).waitFor();
        check(await page.getByRole('tab', { name: 'Kiosk Management', exact: true }).getAttribute('aria-selected') === 'true', 'Kiosk Management is a configuration subtab');
        check(await page.locator('a[href="/attendance/kiosk"]').count() === 0, 'Configuration does not launch kiosk client');
        await page.screenshot({ path: path.join(output, 'configuration-kiosks.png'), fullPage: true });
        await page.reload(); await page.getByRole('heading', { name: 'Kiosk Management', exact: true }).waitFor(); checks++;
        await page.getByRole('tab', { name: 'Kiosk Management', exact: true }).focus(); await page.keyboard.press('Home');
        check(await page.getByRole('tab', { name: 'Academic Settings' }).getAttribute('aria-selected') === 'true', 'Configuration tabs support keyboard navigation');
        // Exercise device controls without changing any real device authorization.
        await context.route('**/api/attendance?action=attendance_admin', async route => {
          if (route.request().method() === 'GET') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ kiosks: [{ kiosk_id: 999999, kiosk_name: 'Test-only kiosk', room: 'Test room', kiosk_status: 'active' }] }) });
          return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'Invalid secret key. Kiosk configuration access denied.' }) });
        });
        await page.getByRole('tab', { name: 'Kiosk Management', exact: true }).click(); await page.getByRole('button', { name: 'Revoke access', exact: true }).click();
        const dialog = page.getByRole('dialog'); await dialog.getByLabel('Secret key', { exact: true }).fill('invalid-test-key'); await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
        await dialog.getByText('Invalid secret key. Kiosk configuration access denied.', { exact: true }).waitFor(); checks++;
        await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      }
      check(errors.length === 0, `${role} browser errors: ${errors.join('; ')}`); await context.close();
    }
    const guest = await browser.newContext(); const page = await guest.newPage(); await page.goto(base);
    const kiosk = page.getByRole('link', { name: 'Attendance Kiosk', exact: true }); const theme = page.getByRole('button', { name: 'Switch to dark mode', exact: true });
    check(await kiosk.count() === 1, 'Login contains exactly one kiosk client launcher');
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport); const a = await kiosk.boundingBox(), b = await theme.boundingBox();
      check(a && b && Math.abs(a.y - b.y) < 4 && a.x + a.width <= b.x, 'Kiosk client is beside Dark Mode');
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Login toolbar fits viewport');
      await page.screenshot({ path: path.join(output, `login-${viewport.width}.png`), fullPage: true });
    }
    await kiosk.click(); await page.getByLabel('Secret Key', { exact: true }).waitFor(); checks++;
    console.log(`PASS: ${checks} live role-navigation, configuration, and login-placement checks.`);
    await guest.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
