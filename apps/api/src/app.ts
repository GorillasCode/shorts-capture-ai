import path from 'path';
import Fastify from 'fastify';
import staticFiles from '@fastify/static';

import { config } from './config/env';
import { registerErrorHandler } from './shared/middleware/error-handler';

// Plugins
import mongodbPlugin from './plugins/mongodb.plugin';
import redisPlugin from './plugins/redis.plugin';
import corsPlugin from './plugins/cors.plugin';
import multipartPlugin from './plugins/multipart.plugin';
import authPlugin from './plugins/auth.plugin';

// Infrastructure
import { createStorageService } from './infrastructure/storage';
import { QueueService } from './infrastructure/queue/queue.service';

// Repos
import { VideosRepo } from './features/videos/videos.repo';
import { JobsRepo } from './features/jobs/jobs.repo';
import { ClipsRepo } from './features/clips/clips.repo';

// Services
import { VideosService } from './features/videos/videos.service';
import { ClipsService } from './features/clips/clips.service';
import { JobsService } from './features/jobs/jobs.service';

// Routes
import { healthRoutes } from './features/health/health.route';
import { authRoutes } from './features/auth/auth.route';
import { videosRoutes } from './features/videos/videos.route';
import { clipsRoutes } from './features/clips/clips.route';
import { jobsRoutes } from './features/jobs/jobs.route';

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: config.NODE_ENV === 'production' ? 'info' : 'debug',
      transport:
        config.NODE_ENV !== 'production'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
    },
  });

  // ── Plugins ────────────────────────────────────────────────────────────────
  await app.register(corsPlugin);
  await app.register(multipartPlugin);
  await app.register(mongodbPlugin, { uri: config.MONGO_URI });
  await app.register(redisPlugin, { host: config.REDIS_HOST, port: config.REDIS_PORT });
  await app.register(authPlugin);

  // Serve local storage files in development
  if (config.STORAGE_DRIVER === 'local') {
    await app.register(staticFiles, {
      root: path.resolve(config.STORAGE_LOCAL_BASE_PATH),
      prefix: '/storage/',
      decorateReply: false,
    });
  }

  // ── Error handler ──────────────────────────────────────────────────────────
  registerErrorHandler(app);

  // ── Dependency wiring ──────────────────────────────────────────────────────
  // All dependencies constructed once and shared via routes opts
  // (simple manual DI — no container needed at this scale)
  const storage = createStorageService(config);
  const queue = new QueueService(app.redis);

  const videosRepo = new VideosRepo(app.db);
  const jobsRepo = new JobsRepo(app.db);
  const clipsRepo = new ClipsRepo(app.db);

  const videosService = new VideosService(videosRepo, jobsRepo, storage, queue);
  const clipsService = new ClipsService(clipsRepo, videosRepo);
  const jobsService = new JobsService(jobsRepo, videosRepo, queue, storage);

  // ── Routes ────────────────────────────────────────────────────────────────
  await app.register(healthRoutes);
  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(videosRoutes, { prefix: '/videos', videosService, clipsRepo });
  await app.register(clipsRoutes, { prefix: '/clips', clipsService });
  await app.register(jobsRoutes, { prefix: '/jobs', jobsService });

  // Clean up the queue connection on shutdown
  app.addHook('onClose', async () => {
    await queue.close();
  });

  return app;
}
