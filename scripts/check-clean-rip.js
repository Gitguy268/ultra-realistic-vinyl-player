// "Clean my rip" in a real browser: the bundled LvW-DeCrackle kernel compiles and cleans a file on import.
// Usage: npm run build && npm run preview, then: node scripts/check-clean-rip.js
import { BASE_URL, check, finish, openPage, wavFile } from './lib.js';

const { browser, page, errors } = await openPage();
await page.addInitScript(() => sessionStorage.setItem('ultra-vinyl.intro-seen', '1'));
await page.goto(`${BASE_URL}?debug`);
await page.waitForFunction(() => window.__deck);

await page.evaluate(() => {
  const box = document.getElementById('clean-rip');
  box.checked = true;
  box.dispatchEvent(new Event('change', { bubbles: true }));
});
const t0 = Date.now();
await page.setInputFiles('#file', wavFile('Clicky Tone.wav', 10));
await page.waitForFunction(
  () => document.querySelector('#status')?.textContent?.includes('Ready'),
  null,
  {
    timeout: 60000,
  },
);
check(`a 10 s file is cleaned and ready (${Date.now() - t0} ms)`, true);
check(
  'the setting is saved',
  await page.evaluate(() => JSON.stringify(localStorage).includes('cleanRip')),
);
await browser.close();
finish(errors);
