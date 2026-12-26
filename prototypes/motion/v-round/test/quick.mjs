// One question to the page. usage: node test/quick.mjs '<expression>' [--start '#/x'] [--w --h]
import { chromium, phone, opt } from './lib.mjs';
setTimeout(() => process.exit(2), 40000).unref();
const b = await chromium.launch(), t = await phone(b, { w: +opt('w', 390), h: +opt('h', 844), start: opt('start', '') });
console.log(JSON.stringify(await t.page.evaluate(process.argv[2]), null, 1), t.errors.join(' | ')); await b.close(); process.exit(0);
