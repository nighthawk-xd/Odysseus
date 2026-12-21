const {formKind,invalidField,message} = require('../../public/js/form-rules');
const { limiter } = require('./security');
const limits = {payments:limiter(60,'payments'),search:limiter(90,'search'),auth:limiter(15,'auth'),refresh:limiter(30,'refresh'),submit:limiter(30,'submit')};

module.exports = function guardForm(req, res, next) {
  if (Object.values(req.query).some(v => typeof v !== 'string' || v.length > 2048 || v.includes('\0'))) return res.sendStatus(400);
  const path = req.path.toLowerCase().replace(/\/$/, '');
  const kind = formKind(req.method,path);
  if (!kind) return req.method === 'POST' ? res.sendStatus(404) : next();
  const api = kind.startsWith('api');
  const bucket = ['pay','topup','checkout','resend'].includes(kind) ? 'payments' : (kind === 'search' || kind === 'apiCatalog') ? 'search' : ['login','register','resetPassword','passwordChange','accountDelete','role'].includes(kind) ? 'auth' : kind === 'refresh' ? 'refresh' : 'submit';
  return limits[bucket](req, res, error => {
    if (error) return next(error);
    const fields = bucket === 'search' ? req.query : (req.body ?? (kind === 'refresh' || kind === 'logout' ? {} : null));
    const field = invalidField(kind,fields,path);
    if (!field) return next();
    const explanation = message(kind,field);
    if (api || req.accepts(['html','json']) === 'json') {
      return res.status(400).json({success:false,message:explanation});
    }
    return res.status(400).set('Cache-Control','no-store').render('form-error',{layout:false,explanation});
  });
};
