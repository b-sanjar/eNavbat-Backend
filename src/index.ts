import { createApp } from './app';
import { connectDatabase } from './config/db';
import { env } from './config/env';
import { startMissedAppointmentsJob } from './services/missedAppointments';

const start = async () => {
  try {
    await connectDatabase();
    startMissedAppointmentsJob();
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
