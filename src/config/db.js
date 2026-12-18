const mongoose = require('mongoose');

module.exports = function connectDB() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('Set MONGODB_URI before starting the application.');
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
};
