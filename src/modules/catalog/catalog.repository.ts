import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { categories, products } from '../../db/schema.js';

export const listCategories = (db: Db, outlet: string) =>
  db.select().from(categories).where(eq(categories.outletId, outlet)).orderBy(asc(categories.sortOrder), asc(categories.name)).limit(500);
export const listProducts = (db: Db, outlet: string) =>
  db.select().from(products).where(eq(products.outletId, outlet)).orderBy(asc(products.name)).limit(500);
export const addCategory = (db: Db, values: typeof categories.$inferInsert) =>
  db.insert(categories).values(values).returning();
export const findCategory = (db: Db, outlet: string, id: string) =>
  db.select({ id: categories.id }).from(categories).where(and(eq(categories.id, id), eq(categories.outletId, outlet)));
export const addProduct = (db: Db, values: typeof products.$inferInsert) =>
  db.insert(products).values(values).returning();
export const updateProduct = (db: Db, outlet: string, id: string, values: Partial<typeof products.$inferInsert>) =>
  db.update(products).set(values).where(and(eq(products.id, id), eq(products.outletId, outlet))).returning();
