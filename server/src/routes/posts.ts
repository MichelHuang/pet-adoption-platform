import { FastifyInstance } from 'fastify';
import prisma from '../utils/prisma';
import { requireAuth, optionalAuth } from '../plugins/auth';
import { getBannedReason } from '../utils/contentFilter';
import { createNotification } from './notifications';
import '../types';

export async function postRoutes(app: FastifyInstance) {
  // GET /api/posts/favorites — 我收藏的帖子
  app.get('/favorites', { preHandler: requireAuth }, async (req, reply) => {
    const userId = req.user.userId;
    // 先取收藏的 postId 列表，再查帖子详情（避免 (prisma as any) 嵌套 _count 兼容性问题）
    let favs: any[] = [];
    try {
      favs = await (prisma as any).postFavorite.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { postId: true },
      });
    } catch {
      return reply.send([]);
    }
    if (favs.length === 0) return reply.send([]);

    const postIds = favs.map((f: any) => f.postId);
    const posts = await prisma.post.findMany({
      where: { id: { in: postIds } },
      include: {
        user:   { select: { id: true, nickname: true, avatar: true } },
        _count: { select: { likes: true, comments: true } },
      },
    });
    // 保持收藏顺序
    const ordered = postIds
      .map(id => posts.find((p: any) => p.id === id))
      .filter(Boolean)
      .map((p: any) => ({
        ...p,
        likeCount:    p._count.likes,
        commentCount: p._count.comments,
        isFavorited:  true,
        _count:       undefined,
      }));
    return reply.send(ordered);
  });

  // GET /api/posts — 帖子列表
  app.get<{
    Querystring: {
      tab?: string;       // latest | following | nearby
      sort?: string;      // newest | hot | likes | comments
      category?: string;
      search?: string;
      adcode?: string;
      page?: string;
      pageSize?: string;
    };
  }>('/', { preHandler: optionalAuth }, async (req, reply) => {
    const {
      tab = 'latest',
      sort = 'newest',
      category,
      search,
      adcode,
      page = '1',
      pageSize = '20',
    } = req.query;
    const skip = (Number(page) - 1) * Number(pageSize);
    const userId: number | undefined = (req as any).user?.userId;

    const where: any = {
      ...(category && category !== 'all' ? { category } : {}),
      ...(search ? {
        OR: [
          { title:   { contains: search } },
          { content: { contains: search } },
        ],
      } : {}),
    };

    // 关注 tab：只看我关注的人
    if (tab === 'following' && userId) {
      const follows = await prisma.follow.findMany({
        where: { followerId: userId },
        select: { followingId: true },
      });
      const ids = follows.map((f: any) => f.followingId);
      where.userId = { in: ids.length ? ids : [-1] };
    }

    // 同城 tab：按 adcode 过滤
    if (tab === 'nearby' && adcode) {
      where.adcode = adcode;
    }

    // 排序
    let orderBy: any;
    if (sort === 'newest') {
      orderBy = { createdAt: 'desc' };
    } else {
      // 其余排序需要 count，先查全量再在 JS 中排序（数据量可控）
      orderBy = { createdAt: 'desc' }; // 占位，后面会重排
    }

    const [total, raw] = await Promise.all([
      prisma.post.count({ where }),
      prisma.post.findMany({
        where,
        skip: sort === 'newest' ? skip : 0,
        take:  sort === 'newest' ? Number(pageSize) : undefined,
        orderBy,
        include: {
          user:     { select: { id: true, nickname: true, avatar: true } },
          _count:   { select: { comments: true, likes: true } },
          ...(userId ? { likes: { where: { userId }, select: { id: true } } } : {}),
        },
      }),
    ]);

    let list = raw.map((p: any) => ({
      ...p,
      likeCount:    p._count.likes,
      commentCount: p._count.comments,
      isLiked:      userId ? (p.likes?.length > 0) : false,
      _count:       undefined,
      likes:        undefined,
    }));

    // 非 newest 排序在 JS 内完成，再分页
    if (sort !== 'newest') {
      if (sort === 'hot') {
        list.sort((a: any, b: any) => (b.likeCount + b.commentCount * 2) - (a.likeCount + a.commentCount * 2));
      } else if (sort === 'likes') {
        list.sort((a: any, b: any) => b.likeCount - a.likeCount);
      } else if (sort === 'comments') {
        list.sort((a: any, b: any) => b.commentCount - a.commentCount);
      }
      list = list.slice(skip, skip + Number(pageSize));
    }

    return reply.send({ total, page: Number(page), list });
  });

  // GET /api/posts/search — 搜索（关键词 + 分类）
  app.get<{
    Querystring: { q?: string; category?: string; page?: string };
  }>('/search', { preHandler: optionalAuth }, async (req, reply) => {
    const { q = '', category, page = '1' } = req.query;
    const skip = (Number(page) - 1) * 20;
    const userId: number | undefined = (req as any).user?.userId;

    if (!q.trim() && !category) return reply.send({ total: 0, page: 1, list: [] });

    const where: any = {
      ...(category && category !== 'all' ? { category } : {}),
      ...(q.trim() ? {
        OR: [
          { title:   { contains: q } },
          { content: { contains: q } },
        ],
      } : {}),
    };

    const [total, raw] = await Promise.all([
      prisma.post.count({ where }),
      prisma.post.findMany({
        where,
        skip,
        take: 20,
        orderBy: { createdAt: 'desc' },
        include: {
          user:   { select: { id: true, nickname: true, avatar: true } },
          _count: { select: { comments: true, likes: true } },
          ...(userId ? { likes: { where: { userId }, select: { id: true } } } : {}),
        },
      }),
    ]);

    const list = raw.map((p: any) => ({
      ...p,
      likeCount:    p._count.likes,
      commentCount: p._count.comments,
      isLiked:      userId ? (p.likes?.length > 0) : false,
      _count:       undefined,
      likes:        undefined,
    }));

    return reply.send({ total, page: Number(page), list });
  });

  // GET /api/posts/:id — 帖子详情
  app.get<{ Params: { id: string } }>('/:id', { preHandler: optionalAuth }, async (req, reply) => {
    const userId: number | undefined = (req as any).user?.userId;
    const post = await prisma.post.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        user:     { select: { id: true, nickname: true, avatar: true } },
        comments: {
          where:   { parentId: null },          // 只取顶层评论
          orderBy: { createdAt: 'asc' },
          include: {
            user:     { select: { id: true, nickname: true, avatar: true } },
            children: {
              orderBy: { createdAt: 'asc' },
              include: { user: { select: { id: true, nickname: true, avatar: true } } },
            },
          },
        },
        _count: { select: { likes: true, comments: true } },
        ...(userId ? {
          likes:         { where: { userId }, select: { id: true } },
          postFavorites: { where: { userId }, select: { id: true } },
        } : {}),
      },
    });
    if (!post) return reply.code(404).send({ error: '帖子不存在' });

    // 本人查看不增加浏览量
    if (!userId || userId !== post.userId) {
      if (!userId || userId !== post.userId) {
      await prisma.post.update({ where: { id: post.id }, data: { viewCount: { increment: 1 } } });
    }
    }

    return reply.send({
      ...post,
      likeCount:       (post as any)._count.likes,
      commentCount:    (post as any)._count.comments,
      favoriteCount:   await (prisma as any).postFavorite.count({ where: { postId: post.id } }),
      isLiked:         userId ? ((post as any).likes?.length > 0) : false,
      isFavorited:     userId ? ((post as any).postFavorites?.length > 0) : false,
      _count:          undefined,
      likes:           undefined,
      postFavorites:   undefined,
    });
  });

  // POST /api/posts/:id/favorite — 收藏/取消
  app.post<{ Params: { id: string } }>('/:id/favorite', { preHandler: requireAuth }, async (req, reply) => {
    const postId = Number(req.params.id);
    const userId = req.user.userId;
    const existing = await (prisma as any).postFavorite.findUnique({
      where: { userId_postId: { userId, postId } },
    });
    if (existing) {
      await (prisma as any).postFavorite.delete({ where: { userId_postId: { userId, postId } } });
      return reply.send({ favorited: false });
    } else {
      await (prisma as any).postFavorite.create({ data: { userId, postId } });
      const post = await prisma.post.findUnique({ where: { id: postId }, select: { userId: true } });
      if (post) createNotification(post.userId, userId, 'favorite_post', postId);
      return reply.send({ favorited: true });
    }
  });

  // POST /api/posts — 发帖
  app.post<{
    Body: { title: string; content: string; images?: string[]; category?: string; adcode?: string; locationName?: string; tags?: string[]; allowComment?: boolean };
  }>('/', { preHandler: requireAuth }, async (req, reply) => {
    const reason = getBannedReason(`${req.body.title} ${req.body.content}`);
    if (reason) return reply.code(400).send({ error: `内容审核未通过：${reason}` });

    const { title, content, images, category, adcode, locationName, tags, allowComment = true } = req.body;
    const post = await prisma.post.create({
      data: { title, content, images, category, adcode, locationName, tags: tags ?? [], allowComment, userId: req.user.userId },
    });
    return reply.code(201).send(post);
  });

  // DELETE /api/posts/:id
  app.delete<{ Params: { id: string } }>('/:id', { preHandler: requireAuth }, async (req, reply) => {
    const post = await prisma.post.findUnique({ where: { id: Number(req.params.id) } });
    if (!post) return reply.code(404).send({ error: '帖子不存在' });
    if (post.userId !== req.user.userId) return reply.code(403).send({ error: '无权操作' });
    await prisma.post.delete({ where: { id: Number(req.params.id) } });
    return reply.code(204).send();
  });

  // POST /api/posts/:id/comments — 评论（支持 parentId 回复）
  app.post<{
    Params: { id: string };
    Body: { content: string; parentId?: number };
  }>('/:id/comments', { preHandler: requireAuth }, async (req, reply) => {
    const post = await prisma.post.findUnique({ where: { id: Number(req.params.id) }, select: { id: true, userId: true, allowComment: true } });
    if (!post) return reply.code(404).send({ error: '帖子不存在' });
    if (!post.allowComment) return reply.code(403).send({ error: '作者已关闭评论' });

    const reason = getBannedReason(req.body.content ?? '');
    if (reason) return reply.code(400).send({ error: reason, blocked: true });

    const comment = await prisma.comment.create({
      data: {
        postId:   Number(req.params.id),
        userId:   req.user.userId,
        content:  req.body.content,
        parentId: req.body.parentId ?? null,
      },
      include: {
        user:     { select: { id: true, nickname: true, avatar: true } },
        children: { include: { user: { select: { id: true, nickname: true, avatar: true } } } },
      },
    });
    // 通知帖子作者（非自评）
    createNotification(post.userId, req.user.userId, 'comment_post', post.id);
    return reply.code(201).send(comment);
  });

  // DELETE /api/posts/:postId/comments/:commentId — 删除评论（评论作者或帖子作者）
  app.delete<{ Params: { id: string; commentId: string } }>(
    '/:id/comments/:commentId',
    { preHandler: requireAuth },
    async (req, reply) => {
      const commentId = Number(req.params.commentId);
      const userId    = req.user.userId;

      const comment = await prisma.comment.findUnique({
        where:   { id: commentId },
        include: { post: { select: { userId: true } } },
      });
      if (!comment) return reply.code(404).send({ error: '评论不存在' });

      const isCommentAuthor = comment.userId === userId;
      const isPostOwner     = (comment.post as any).userId === userId;
      if (!isCommentAuthor && !isPostOwner)
        return reply.code(403).send({ error: '无权删除此评论' });

      await prisma.comment.delete({ where: { id: commentId } });
      return reply.code(204).send();
    }
  );

  // POST /api/posts/:id/like — 点赞/取消
  app.post<{ Params: { id: string } }>('/:id/like', { preHandler: requireAuth }, async (req, reply) => {
    const postId = Number(req.params.id);
    const userId = req.user.userId;
    const existing = await prisma.like.findUnique({ where: { postId_userId: { postId, userId } } });
    if (existing) {
      await prisma.like.delete({ where: { postId_userId: { postId, userId } } });
      return reply.send({ liked: false });
    } else {
      await prisma.like.create({ data: { postId, userId } });
      const post = await prisma.post.findUnique({ where: { id: postId }, select: { userId: true } });
      if (post) createNotification(post.userId, userId, 'like_post', postId);
      return reply.send({ liked: true });
    }
  });
}
