import { readFileSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
for (const name of readdirSync('.ts-build').filter(name=>name.endsWith('.js'))) {
    assert.equal(readFileSync('frontend/js/'+name,'utf8').replace(/\r\n/g,'\n'),
        readFileSync('.ts-build/'+name,'utf8').replace(/\r\n/g,'\n'),
        'Generated module drift: '+name+'; run npm run build:types');
}
console.log('Strict TypeScript and generated browser modules match.');
