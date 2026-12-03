import '@fastify/jwt';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { userId: number; phone: string };
    user:    { userId: number; phone: string };
  }
}
