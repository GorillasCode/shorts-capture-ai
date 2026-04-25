import { config } from './config/env';
import { buildApp } from './app';

async function main() {
  const app = await buildApp();

  const address = await app.listen({
    port: config.API_PORT,
    host: config.API_HOST,
  });

  app.log.info(`API server listening at ${address}`);

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal} — shutting down`);
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  // eslint-disable-next-line no-console
  console.error('Fatal startup error:', err);
  process.exit(1);
});
