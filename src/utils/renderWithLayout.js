const path = require('path');
const ejs = require('ejs');

const viewsPath = path.join(__dirname, '../views');

async function renderWithLayout(res, view, data = {}, statusCode = 200) {
  const body = await ejs.renderFile(path.join(viewsPath, `${view}.ejs`), data);
  const html = await ejs.renderFile(path.join(viewsPath, 'layout.ejs'), { ...data, body });
  return res.status(statusCode).send(html);
}

module.exports = renderWithLayout;
