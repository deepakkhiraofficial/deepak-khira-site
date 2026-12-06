import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

async function testMongo(): Promise<void> {
  const uri = process.env.MONGO_URI;

  if (!uri) {
    throw new Error("MONGO_URI missing");
  }

  try {
    const parsed = new URL(uri);

    console.log("MongoDB Host:", parsed.hostname);
    console.log("Connecting...");

    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
      bufferCommands: false,
    });

    console.log("CONNECTED:", mongoose.connection.readyState);

    console.log(
      "PING:",
      await mongoose.connection.db?.admin().ping()
    );
  } catch (error) {
    console.error("CONNECTION ERROR:", error);
  } finally {
    await mongoose.disconnect();
  }
}

void testMongo();