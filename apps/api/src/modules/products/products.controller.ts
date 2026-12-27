import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiSuccessResponse,
  CategoryDto,
  PaginatedResponse,
  ProductDetailDto,
  ProductQueryDto,
  productQuerySchema,
  ProductSummaryDto,
} from '@sunbun/shared';
import { Public } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ProductsService } from './products.service';

@ApiTags('Catalog')
@Controller()
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Public()
  @Get('categories')
  @ApiOperation({ summary: 'List active sunscreen categories' })
  async listCategories(): Promise<ApiSuccessResponse<CategoryDto[]>> {
    const data = await this.productsService.listCategories();
    return { success: true, data };
  }

  @Public()
  @Get('products')
  @ApiOperation({ summary: 'Filter, search, sort, and paginate Sunbun sunscreens' })
  async listProducts(
    @Query(new ZodValidationPipe(productQuerySchema)) query: ProductQueryDto,
  ): Promise<ApiSuccessResponse<PaginatedResponse<ProductSummaryDto>>> {
    const data = await this.productsService.listProducts(query);
    return { success: true, data };
  }

  @Public()
  @Get('products/:slugOrId')
  @ApiOperation({ summary: 'Retrieve full sunscreen details, variants, SPF/PA & ingredients' })
  async getProduct(
    @Param('slugOrId') slugOrId: string,
  ): Promise<ApiSuccessResponse<ProductDetailDto>> {
    const data = await this.productsService.getProductBySlugOrId(slugOrId);
    return { success: true, data };
  }
}
