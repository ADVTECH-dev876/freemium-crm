const MODULES = [
  { key: 'contacts', name: 'Contacts', description: 'People and customer details', entityLabel: 'Contact', fields: ['name', 'email', 'phone', 'company'] },
  { key: 'companies', name: 'Companies', description: 'Accounts and organizations', entityLabel: 'Company', fields: ['name', 'website', 'industry', 'phone'] },
  { key: 'deals', name: 'Deals & Pipeline', description: 'Track opportunities and deal value', entityLabel: 'Deal', fields: ['name', 'value', 'stage', 'closeDate'] },
  { key: 'tasks', name: 'Tasks', description: 'Follow-ups and to-do items', entityLabel: 'Task', fields: ['title', 'dueDate', 'status', 'priority'] },
  { key: 'notes', name: 'Notes', description: 'Internal notes and context', entityLabel: 'Note', fields: ['title', 'body', 'relatedTo'] },
  { key: 'activities', name: 'Activities', description: 'Calls, meetings and touchpoints', entityLabel: 'Activity', fields: ['subject', 'type', 'date', 'details'] },
  { key: 'reports', name: 'Reports', description: 'Simple sales and CRM summaries', entityLabel: 'Report', fields: ['title', 'period', 'description'] },
  { key: 'email_logs', name: 'Email Logs', description: 'Track customer email interactions', entityLabel: 'Email log', fields: ['subject', 'recipient', 'date', 'status'] },
  { key: 'documents', name: 'Documents', description: 'Track links to customer documents', entityLabel: 'Document', fields: ['title', 'url', 'category', 'notes'] },
  { key: 'integrations', name: 'Integrations', description: 'Configure external service connections', entityLabel: 'Integration', fields: ['name', 'provider', 'status', 'notes'] }
];
const FREE_MODULE_LIMIT = 5;
const FREE_RECORD_LIMIT_PER_MODULE = 25;
const PAID_PRICE_USD = 12;
module.exports = { MODULES, FREE_MODULE_LIMIT, FREE_RECORD_LIMIT_PER_MODULE, PAID_PRICE_USD };
