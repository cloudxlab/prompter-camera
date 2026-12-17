// Draws the iPhone icon (1024 px, no transparency) from icon.svg: node scripts/icons.mjs
// Android's icon is the same drawing in android/app/src/main/res/drawable/ic_foreground.xml.
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const svg = readFileSync(new URL('icon.svg', import.meta.url), 'utf8');
const b = await chromium.launch(), p = await b.newPage({viewport: {width: 1024, height: 1024}});
await p.setContent(`<style>body{margin:0}svg{display:block;width:1024px}</style>${svg}`);
await p.screenshot({path: new URL('../ios/Prompter/Assets.xcassets/AppIcon.appiconset/icon.png', import.meta.url).pathname});
await b.close();
