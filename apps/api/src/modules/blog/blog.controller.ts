import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiSuccessResponse,
  BlogPostDto,
  BlogQueryDto,
  blogQuerySchema,
  PaginatedResponse,
  slugSchema,
} from '@sunbun/shared';
import { Public } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BlogService } from './blog.service';

@ApiTags('Blog')
@Controller('blog')
export class BlogController {
  constructor(private readonly blogService: BlogService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List published Sun Safety blog articles' })
  async listPosts(
    @Query(new ZodValidationPipe(blogQuerySchema)) query: BlogQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<BlogPostDto>>> {
    const data = await this.blogService.listPublishedPosts(query);
    return { success: true, data };
  }

  @Public()
  @Get(':slug')
  @ApiOperation({ summary: 'Get a published Sun Safety blog post by slug' })
  async getPost(
    @Param('slug', new ZodValidationPipe(slugSchema)) slug: string,
  ): Promise<ApiSuccessResponse<BlogPostDto>> {
    const data = await this.blogService.getPublishedPostBySlug(slug);
    return { success: true, data };
  }
}
