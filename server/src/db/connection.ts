import mongoose from 'mongoose';

export async function connectDB(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.warn('⚠️ MONGODB_URI is not defined in environment variables. Falling back to local storage.');
    return;
  }

  try {
    console.log('Connecting to MongoDB Atlas...');
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
      autoIndex: true
    });
    console.log('✅ MongoDB Atlas connected successfully to database:', mongoose.connection.name);
  } catch (err: any) {
    console.error('❌ MongoDB Atlas connection error:', err.message);
  }
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
