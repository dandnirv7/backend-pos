import { z } from '@hono/zod-openapi';
import { createInsertSchema, createSelectSchema } from 'drizzle-zod';
import { categories, products } from '../../db/schema.js';
import { rupiah, uuidV7 } from '../../shared/http.js';

const name = z.string().trim().min(1).max(160);
export const category = createSelectSchema(categories).omit({ outletId: true });
export const createCategory = createInsertSchema(categories, { name }).pick({ name: true });
export const product = createSelectSchema(products, { basePrice: rupiah }).omit({ outletId: true });
export const createProduct = createInsertSchema(products, { name, basePrice: rupiah, categoryId: uuidV7 })
  .pick({ categoryId: true, name: true, basePrice: true, stationTarget: true, isSoldOut: true });
export const patchProduct = createProduct.partial().extend({ active: z.boolean().optional() })
  .refine((value) => Object.keys(value).length > 0);
