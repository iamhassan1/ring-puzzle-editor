// Puts src/ together into the one file the site serves: node build.mjs [output]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), read = f => fs.readFileSync(path.join(here, 'src', f), 'utf8');
const art = JSON.parse(read('art.json')), safe = s => s.replace(/<\/script/gi, '<\\/script');
const style = read('style.css').replace(/@@([\w-]+)@@/g, (_, k) => art[k]);
const pictures = JSON.stringify(Object.fromEntries(Object.entries(art).filter(([, v]) => v.startsWith('data:image'))));
const rules = read('rules.head.js').replace('//@@SOLVER@@', () => read('solver.js'));
const app = "(function () {\n'use strict';\n" + ['core', 'draw', 'check', 'play', 'build', 'guide', 'ui', 'design', 'legacy-files', 'tutorial', 'boot'].map(f => read(`app/${f}.js`)).join('\n') + '\n})();\n';
const fill = { STYLE: style, ART: pictures, EXAMPLES: read('examples.json'), CURVE: read('curve.json'), RULES: rules, APP: app };
const html = read('page.html').replace(/\/\*@@(\w+)@@\*\//g, (_, k) => (k === 'STYLE' ? fill[k] : safe(fill[k])));
const out = path.resolve(here, process.argv[2] || 'index.html'); fs.writeFileSync(out, html); new Function(app); console.log(out, Math.round(html.length / 1024) + ' KB');
