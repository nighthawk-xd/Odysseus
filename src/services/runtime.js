const mongoose = require('mongoose');
const {once} = require('node:events');
const {expireHolds,retryCancellations} = require('./inventory');
const {reconcile} = require('./promotions');

async function cleanup() {
  await retryCancellations();
  await expireHolds();
}

async function initialize() {
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
}

// One cold-start connection per process, shared by simultaneous requests.
// The MongoDB driver handles transient network reconnects after the first open.
function hostedDatabase(connect) {
  let opening, nextSweep = 0;
  async function prepare() {
    await connect();
    await initialize();
  }
  async function maintain() {
    const now = Date.now();
    if (now < nextSweep) return;
    nextSweep = now + 60000;
    // A single atomic claim per minute, even when multiple functions wake up.
    const jobs = mongoose.connection.db.collection('maintenance');
    let previous;
    try {
      previous = await jobs.findOneAndUpdate({_id:'inventory',until:{$not:{$gt:new Date(now)}}},
        {$set:{until:new Date(nextSweep)}},{upsert:true,returnDocument:'before',includeResultMetadata:false});
    } catch (error) {
      if (error.code === 11000) return; // Another instance owns this minute.
      throw error;
    }
    await cleanup();
    if (!previous?.reconciled || now - previous.reconciled >= 86400000) {
      await reconcile();
      await jobs.updateOne({_id:'inventory'},{$set:{reconciled:new Date()}});
    }
  }
  return async (req,res,next) => {
    try {
      if (!opening) opening = prepare().catch(error => { opening = null; throw error; });
      await opening;
      // A suspended function can miss heartbeats even when Atlas is reachable.
      // Confirm a stale heartbeat with the driver before rejecting the request.
      if (req.path === '/health' || mongoose.connection.readyState !== 1) {
        await mongoose.connection.db.command({ping:1},{timeoutMS:5000});
      }
    } catch {
      console.error('Database unavailable. Check connection, credentials and indexes.');
      return res.status(503).set({'Cache-Control':'no-store','Retry-After':'10'}).json({status:'Unavailable'});
    }
    try { await maintain(); }
    catch (error) { console.error('Inventory maintenance failed',error.name); }
    next();
  };
}


async function serve(app,port,host) {
  await initialize();
  await reconcile();
  await cleanup();
  const server = app.listen(port,host);
  await once(server,'listening');

  let pending;
  const timer = setInterval(() => {
    if (pending) return;
    pending = cleanup()
      .catch(error => console.error('Inventory cleanup failed',error.name))
      .finally(() => { pending = null; });
  },60000);
  timer.unref();

  let closing;
  function close() {
    if (!closing) {
      app.locals.draining = true;
      clearInterval(timer);
      closing = Promise.all([
        new Promise(resolve => server.close(resolve)),
        pending
      ]).then(() => mongoose.disconnect());
    }
    return closing;
  }
  return {server,close};
}

module.exports = {serve,hostedDatabase};
