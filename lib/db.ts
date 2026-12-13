
import mongoose from "mongoose";

type MongooseCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache =
  global.mongooseCache ?? {
    conn: null,
    promise: null,
  };

global.mongooseCache = cached;

export async function connectDB(): Promise<typeof mongoose> {
  const MONGODB_URI = process.env.MONGO_URI;

  if (!MONGODB_URI) {
    throw new Error(
      "Please define MONGO_URI in your environment variables."
    );
  }

  console.log("[DB] connectDB called");
  console.log("[DB] ReadyState:", mongoose.connection.readyState);

  // Reuse an active connection.
  if (mongoose.connection.readyState === 1) {
    cached.conn = mongoose;
    return mongoose;
  }

  // Reuse an ongoing connection attempt.
  if (cached.promise) {
    try {
      cached.conn = await cached.promise;
      return cached.conn;
    } catch (error) {
      cached.conn = null;
      cached.promise = null;
      throw error;
    }
  }

  console.log("[DB] Creating new MongoDB connection");

  cached.conn = null;

  cached.promise = mongoose.connect(MONGODB_URI, {
    bufferCommands: false,

    // Prefer IPv4 to avoid the observed NAT64/IPv6 timeout.
    family: 4,

    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
    socketTimeoutMS: 45000,

    maxPoolSize: 10,
    minPoolSize: 0,
    maxIdleTimeMS: 30000,
  });

  try {
    cached.conn = await cached.promise;

    console.log("[DB] MongoDB connected successfully");
    console.log("[DB] ReadyState:", mongoose.connection.readyState);

    return cached.conn;
  } catch (error) {
    cached.conn = null;
    cached.promise = null;

    console.error("[DB] MongoDB connection failed:", error);

    throw error;
  }
}

export default connectDB;
