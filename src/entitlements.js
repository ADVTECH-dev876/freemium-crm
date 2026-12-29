const { FREE_MODULE_LIMIT, FREE_RECORD_LIMIT_PER_MODULE } = require('./config');

function canEnableModule({ planType, enabledModules, moduleKey }) {
  if (planType === 'paid') return { allowed: true };
  if (enabledModules.includes(moduleKey)) return { allowed: true };
  if (enabledModules.length >= FREE_MODULE_LIMIT) {
    return { allowed: false, code: 'MODULE_LIMIT_REACHED', message: `The free plan allows ${FREE_MODULE_LIMIT} active modules. Upgrade to Pro for $12/month to unlock all modules, or deactivate one module to free a slot.` };
  }
  return { allowed: true };
}

function canCreateRecord({ planType, currentCount }) {
  if (planType === 'paid' || currentCount < FREE_RECORD_LIMIT_PER_MODULE) return { allowed: true };
  return { allowed: false, code: 'RECORD_LIMIT_REACHED', message: `The free plan allows ${FREE_RECORD_LIMIT_PER_MODULE} records per active module. Upgrade to Pro for $12/month to remove this limit.` };
}

module.exports = { canEnableModule, canCreateRecord };
