// Legacy seed accounts had public passwords. Never authorize them in production.
const demoEmails = new Set([
  "admin@odysseus.com",
  "owner@royalcaribbean.com",
  "owner@celebrity.com",
  "customer@example.com",
  "alice@example.com"
]);
module.exports = email => process.env.NODE_ENV === 'production' && demoEmails.has(email.trim().toLowerCase());
