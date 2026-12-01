import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { services } from './catalog.mjs';

const destination = resolve(process.argv[2] ?? '../../tmp/gptenv-x402-repos');
const host = 'https://gptenv-x402-catalog.defcronyke.workers.dev';
const json = value => JSON.stringify(value, null, 2) + '\n';
const packageTemplate = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));
const lockTemplate = JSON.parse(readFileSync(new URL('./package-lock.json', import.meta.url)));

for (const service of services) {
  const path = resolve(destination, service.slug);
  const put = (name, content) => writeFileSync(resolve(path, name), content);
  mkdirSync(path, { recursive:true });
  copyFileSync(new URL('./services/' + service.slug + '.mjs', import.meta.url), resolve(path, 'service.mjs'));
  copyFileSync(new URL('./gateway.mjs', import.meta.url), resolve(path, 'gateway.mjs'));
  put('worker.mjs', "import { createApp } from './gateway.mjs';\nimport service from './service.mjs';\n\nexport default createApp([service]);\n");
  put('package.json', json({...packageTemplate, scripts:{test:'node --test'}, name:service.slug,
    version:'1.0.0', description:service.description}));
  const lock = {...lockTemplate, name:service.slug, version:'1.0.0', packages:{
    ...lockTemplate.packages, '':{...lockTemplate.packages[''], name:service.slug, version:'1.0.0'},
  }};
  put('package-lock.json', json(lock));
  put('wrangler.jsonc', json({name:'gptenv-'+service.slug,main:'worker.mjs',
    compatibility_date:'2026-11-30',compatibility_flags:['nodejs_compat']}));
  put('.gitignore', 'node_modules/\n.wrangler/\n.dev.vars*\n.env*\n');
  put('request.schema.json', json(z.toJSONSchema(service.schema)));
  put('example.json', json({request:service.example,result:service.expected}));
  put('service.test.mjs', "import assert from 'node:assert/strict';\nimport test from 'node:test';\nimport service from './service.mjs';\n\ntest('the documented example matches the service result', () => {\n  assert.deepEqual(service.run(service.schema.parse(service.example)), service.expected);\n});\n");
  const root = host + '/' + service.slug;
  put('README.md', '# ' + service.name + '\n\n' + service.description
    + '\n\n[Live service](' + root + ') · [Free worked example](' + root + '/example) · [OpenAPI](' + root + '/openapi.json)\n'
    + '\nThe paid route accepts JSON at \x60POST ' + root + '/v1/check\x60. One successful call costs **0.04 USDC on Base**. Use the \x60request\x60 object from the example to preview the x402 V2 terms without signing a payment. Review the quote before using a funded client. Keep a successful settlement receipt before retrying an uncertain call.\n'
    + '\n## Run locally\n\nUse Node.js 22 or later. Run \x60npm ci\x60 and \x60npm test\x60. The pure operation in \x60service.mjs\x60 runs offline. Its inputs are defined in \x60request.schema.json\x60. The included Cloudflare Worker requires a \x60PAY_TO\x60 binding containing the seller’s authorized Base receiving address.\n'
    + '\nSupport: [jeremy@jeremycarter.ca](mailto:jeremy@jeremycarter.ca).\n');
}
console.log('Prepared ' + services.length + ' service repositories.');
