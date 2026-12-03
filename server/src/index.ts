import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import websocket from '@fastify/websocket';

import { authRoutes } from './routes/auth';
import { petRoutes } from './routes/pets';
import { postRoutes } from './routes/posts';
import { messageRoutes } from './routes/messages';
import { notificationRoutes } from './routes/notifications';
import { userRoutes } from './routes/users';
import { applicationRoutes } from './routes/applications';
import { feedbackRoutes } from './routes/feedback';
import { humanSessionRoutes } from './routes/humanSessions';

async function bootstrap() {
  const app = Fastify({ logger: true, bodyLimit: 6 * 1024 * 1024 }); // 6MB for base64 images

  // 插件
  await app.register(cors, { origin: '*', methods: ['GET','POST','PATCH','PUT','DELETE','OPTIONS'] });
  await app.register(jwt, { secret: process.env['JWT_SECRET'] ?? 'fallback_secret' });
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB
  await app.register(websocket);

  // 路由
  await app.register(authRoutes,    { prefix: '/api/auth' });
  await app.register(userRoutes,    { prefix: '/api/users' });
  await app.register(petRoutes,     { prefix: '/api/pets' });
  await app.register(postRoutes,    { prefix: '/api/posts' });
  await app.register(messageRoutes,      { prefix: '/api/messages' });
  await app.register(notificationRoutes,  { prefix: '/api/notifications' });
  await app.register(applicationRoutes,  { prefix: '/api/applications' });
  await app.register(feedbackRoutes,       { prefix: '/api/feedback' });
  await app.register(humanSessionRoutes,   { prefix: '/api/human-sessions' });

  // 健康检查
  app.get('/health', async () => ({ status: 'ok' }));

  const port = Number(process.env['PORT'] ?? 3000);
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`🚀 Server running at http://localhost:${port}`);
}

bootstrap().catch(err => {
  console.error(err);
  process.exit(1);
});
