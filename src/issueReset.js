require('dotenv').config();
delete process.env.DEBUG;
const readline = require('node:readline/promises');
const mongoose = require('mongoose');
const connect = require('./config/db');
const { issue } = require('./services/recovery');

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error('Interactive terminal required.');
  const terminal = readline.createInterface({input:process.stdin,output:process.stdout});
  try {
    const email = (await terminal.question('Verified account email: ')).trim();
    if (!email || !['production','development'].includes(process.env.NODE_ENV)) throw Error();
    await connect();
    const link = await issue(email);
    if (!link) throw Error();
    process.stdout.write('Private one-use link, expires in 15 minutes. Deliver only to the verified account holder.\n' + link + '\n');
  } finally {
    terminal.close();
    await mongoose.disconnect();
  }
}
main().catch(() => {
  console.error('Could not issue a link. Check the terminal, account and database configuration.');
  process.exitCode = 1;
});
