const assert = require('node:assert/strict');
const calls = [];
let token = 'session-token';
Object.assign(globalThis,{ window:{location:{href:'https://axis.test/views/index.php',origin:'https://axis.test'}},
    document:{querySelector:()=>token ? {content:token} : null}, fetch:(...args)=>{calls.push(args);return Promise.resolve({ok:true});}});
const { AxisAPI: client } = require('../resources/js/shared/api-client.js');
for (const method of ['POST','PUT','PATCH','DELETE']) {
    client.fetch('../core/sync.php',{method,headers:{'Content-Type':'application/json'}});
    assert.equal(calls.at(-1)[1].headers['X-CSRF-Token'],token);
    assert.equal(calls.at(-1)[1].headers['Content-Type'],'application/json');
}
client.fetch('../api/csrf.php');
assert.equal(calls.at(-1)[1].headers,undefined);
assert.throws(()=>client.fetch('https://evil.test/',{method:'POST'}));
assert.throws(()=>client.fetch('//evil.test/',{method:'POST'}));
token = null;
assert.throws(()=>client.fetch('../core/sync.php',{method:'POST'}));
assert.equal(calls.length,5);
console.log('PASS: cliente central envia CSRF nas mutações e não vaza token para outra origem');
