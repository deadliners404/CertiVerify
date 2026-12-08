import mongoose from 'mongoose';
import env from './env.js';

let memoryServer = null;

// Connect to MONGODB_URI when provided; otherwise fall back to an in-memory
// MongoDB so `npm run dev` works on a fresh machine with zero database setup.
export const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  let uri = env.mongoUri;
  let usingMemory = false;

  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    try {
      console.log('[db] no MONGODB_URI set — starting an in-memory MongoDB (first run downloads it, ~60 MB)');
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri();
      usingMemory = true;
    } catch (err) {
      console.error('\n[fatal] Could not start the in-memory MongoDB.\n');
      console.error(`  Reason: ${err.message}\n`);
      console.error('  Two ways forward:');
      console.error('   1. Connect to the internet once so the MongoDB binary can download, or');
      console.error('   2. Install MongoDB locally and set this in server/.env:');
      console.error('        MONGODB_URI=mongodb://127.0.0.1:27017/certiverify\n');
      process.exit(1);
    }
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 10 });
  console.log(`[db] connected ${usingMemory ? '(in-memory, data resets on restart)' : ''}`);
  return mongoose.connection;
};

export const isDbConnected = () => mongoose.connection.readyState === 1;
export const isMemoryDb = () => Boolean(memoryServer);

export const stopDB = async () => {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
};
