import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('http://127.0.0.1:4322/creative-lab/#method'); await p.waitForTimeout(1500);
await p.click('#parity-run'); await p.waitForFunction(() => document.querySelectorAll('#parity-out tr').length === 6, null, { timeout: 120000 });
console.log(await p.$$eval('#parity-out tr', rs => rs.map(r => r.innerText.replace(/\t/g,' | '))));
await b.close();
