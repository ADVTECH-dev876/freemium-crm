const test = require('node:test');
const assert = require('node:assert/strict');
const { canEnableModule, canCreateRecord } = require('../src/entitlements');

test('free plan can enable a module while below five active modules', () => {
  assert.deepEqual(canEnableModule({ planType:'free', enabledModules:['contacts','companies'], moduleKey:'deals' }), { allowed:true });
});
test('free plan is blocked from enabling a sixth module', () => {
  const result = canEnableModule({ planType:'free', enabledModules:['contacts','companies','deals','tasks','notes'], moduleKey:'activities' });
  assert.equal(result.allowed,false); assert.equal(result.code,'MODULE_LIMIT_REACHED'); assert.match(result.message,/\$12\/month/);
});
test('re-enabling an already enabled module does not consume another slot', () => {
  assert.equal(canEnableModule({ planType:'free', enabledModules:['a','b','c','d','e'], moduleKey:'e' }).allowed,true);
});
test('paid plan can enable all modules', () => {
  assert.equal(canEnableModule({ planType:'paid', enabledModules:['a','b','c','d','e'], moduleKey:'sixth' }).allowed,true);
});
test('free plan allows record 25 but blocks record 26', () => {
  assert.equal(canCreateRecord({ planType:'free', currentCount:24 }).allowed,true);
  const result = canCreateRecord({ planType:'free', currentCount:25 });
  assert.equal(result.allowed,false); assert.equal(result.code,'RECORD_LIMIT_REACHED');
});
test('paid plan has no per-module record cap', () => {
  assert.equal(canCreateRecord({ planType:'paid', currentCount:100000 }).allowed,true);
});
