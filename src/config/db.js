const mongoose = require('mongoose');
mongoose.set('debug', false);

function checkDatabase(uri, production) {
  if (!uri) throw new Error('Set MONGODB_URI before starting the application.');
  let options;
  try { options = new mongoose.mongo.MongoClient(uri).options; }
  catch { throw new Error('Invalid MongoDB connection settings.'); }
  const local = !options.srvHost && options.hosts.length > 0 &&
    options.hosts.every(({host}) => ['localhost','127.0.0.1','::1'].includes(host));
  if ((production || !local) && (!options.tls || !options.credentials?.username ||
      !options.credentials.password || options.rejectUnauthorized === false ||
      options.tlsInsecure || options.tlsAllowInvalidCertificates || options.tlsAllowInvalidHostnames)) {
    throw new Error('MongoDB requires authentication and verified TLS.');
  }
}

module.exports = function connectDB() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  checkDatabase(uri, process.env.NODE_ENV === 'production');
  return mongoose.connect(uri, {
    serverSelectionTimeoutMS:10000,
    maxPoolSize:require('./hosting').hosted ? 5 : 20,
    minPoolSize:0,
    maxIdleTimeMS:60000
  });
};
module.exports.checkDatabase = checkDatabase;
