import { Injectable, NotFoundException } from '@nestjs/common';
import { BlogPostDto, BlogQueryDto, PaginatedResponse } from '@sunbun/shared';
import { BlogPost, Prisma } from '@prisma/client';
import { sanitizeRichHtml } from '../../common/security/sanitize.util';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class BlogService {
  constructor(private readonly prisma: PrismaService) {}

  private toDto(post: BlogPost): BlogPostDto {
    return {
      id: post.id,
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      contentHtml: sanitizeRichHtml(post.contentHtml),
      coverImageUrl: post.coverImageUrl,
      authorName: post.authorName,
      tags: post.tags,
      readTimeMinutes: post.readTimeMinutes,
      publishedAt: post.publishedAt?.toISOString() ?? null,
    };
  }

  async listPublishedPosts(query: BlogQueryDto): Promise<PaginatedResponse<BlogPostDto>> {
    const where: Prisma.BlogPostWhereInput = {
      isPublished: true,
      deletedAt: null,
      ...(query.tag ? { tags: { has: query.tag } } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { excerpt: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [total, posts] = await Promise.all([
      this.prisma.blogPost.count({ where }),
      this.prisma.blogPost.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      items: posts.map((p) => this.toDto(p)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    };
  }

  async getPublishedPostBySlug(slug: string): Promise<BlogPostDto> {
    const post = await this.prisma.blogPost.findFirst({
      where: { slug, isPublished: true, deletedAt: null },
    });
    if (!post) {
      throw new NotFoundException('Sun Safety article not found');
    }
    return this.toDto(post);
  }
}
