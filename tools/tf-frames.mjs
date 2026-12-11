import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const [w,h] = (process.argv[2]||'1440x900').split('x').map(Number);
const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type()==='error' && console.log('CERR', m.text()));
await p.goto('http://127.0.0.1:4321/transformation/' + (process.argv[3]||''), { waitUntil: 'load' });
await p.waitForTimeout(1500);
const top = await p.evaluate(() => document.querySelector('.tf').offsetTop);
const H = await p.evaluate(() => document.querySelector('.tf').offsetHeight - innerHeight);
for (const q of [0.05, 0.3, 0.5, 0.72, 0.97]) {
  await p.evaluate(y => window.scrollTo(0, y), top + H * q);
  await p.waitForTimeout(1600);
  await p.screenshot({ path: `/tmp/r/tf-${w}-${q}.png` });
}
await b.close();
