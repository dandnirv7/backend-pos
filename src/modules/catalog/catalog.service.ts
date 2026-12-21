import type { z } from 'zod';
import { v7 } from 'uuid';
import type { Db } from '../../db/client.js';
import type { categories, products } from '../../db/schema.js';
import { ApiError } from '../../shared/http.js';
import { addCategory, addProduct, findCategory, listCategories, listProducts, updateProduct } from './catalog.repository.js';
import type { createProduct, patchProduct } from './catalog.schemas.js';

const categoryDto = ({ outletId: _outletId, ...row }: typeof categories.$inferSelect) => row;
const productDto = ({ outletId: _outletId, basePrice, ...row }: typeof products.$inferSelect) =>
  ({ ...row, basePrice: basePrice.toString() });

export function catalogService(db: Db) {
  const checkCategory = async (outlet: string, id: string) => {
    if (!(await findCategory(db, outlet, id)).length) throw new ApiError(404, 'CATEGORY_NOT_FOUND', 'Kategori tidak ditemukan.');
  };
  return {
    async categories(outlet: string) { return (await listCategories(db, outlet)).map(categoryDto); },
    async products(outlet: string) { return (await listProducts(db, outlet)).map(productDto); },
    async addCategory(outletId: string, name: string) {
      const [row] = await addCategory(db, { id: v7(), outletId, name });
      return categoryDto(row);
    },
    async addProduct(outletId: string, input: z.infer<typeof createProduct>) {
      await checkCategory(outletId, input.categoryId);
      const [row] = await addProduct(db, { ...input, basePrice: BigInt(input.basePrice), id: v7(), outletId });
      return productDto(row);
    },
    async updateProduct(outletId: string, id: string, input: z.infer<typeof patchProduct>) {
      const { basePrice, ...patch } = input;
      if (patch.categoryId) await checkCategory(outletId, patch.categoryId);
      const [row] = await updateProduct(db, outletId, id, { ...patch, ...(basePrice === undefined ? {} : { basePrice: BigInt(basePrice) }) });
      if (!row) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Produk tidak ditemukan.');
      return productDto(row);
    },
  };
}
export type CatalogService = ReturnType<typeof catalogService>;
