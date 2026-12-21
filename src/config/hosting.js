const hosted = process.env.VERCEL === '1' && process.env.VERCEL_ENV !== 'development';
const preview = hosted && process.env.VERCEL_ENV !== 'production';

function siteURL() {
  if (!hosted) return process.env.SITE_URL;
  // Never use the incoming Host header to generate links or approve writes.
  if (preview) return process.env.VERCEL_URL && 'https://' + process.env.VERCEL_URL;
  const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return process.env.SITE_URL || (domain && 'https://' + domain);
}

module.exports = {hosted,preview,siteURL};
