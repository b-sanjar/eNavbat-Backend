import { createApp } from './app';
import { connectDatabase } from './config/db';
import { env } from './config/env';

const start = async () => {
  try {
    await connectDatabase();
    const app = createApp();
    app.listen(env.port, () => {
      console.log(`API running on port ${env.port}`);
    });
  } catch (error) {
    console.error('Failed to start server', error);
    process.exit(1);
  }
};

start();
