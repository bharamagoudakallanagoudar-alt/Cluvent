import mongoose from "mongoose";

export const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error("MONGO_URI environment variable is required.");
  }

  const conn = await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10_000 });
  console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  return true;
};

