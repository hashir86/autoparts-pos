import type { Product, UserRole } from "@prisma/client";
import { toNumber } from "@/lib/format";

export interface SerializedProduct {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  partNumber: string;
  brand: string;
  category: string;
  costPrice: number | null;
  sellingPrice: number;
  stockQuantity: number;
  minStockLevel: number;
  isActive: boolean;
  isLowStock: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Serializes a Prisma Product record for JSON responses.
 * Cost price is only exposed to ADMIN users; RECEPTIONIST users always receive null.
 */
export function serializeProduct(
  product: Product,
  role: UserRole
): SerializedProduct {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    barcode: product.barcode,
    partNumber: product.partNumber,
    brand: product.brand,
    category: product.category,
    costPrice: role === "ADMIN" ? toNumber(product.costPrice) : null,
    sellingPrice: toNumber(product.sellingPrice),
    stockQuantity: product.stockQuantity,
    minStockLevel: product.minStockLevel,
    isActive: product.isActive,
    isLowStock: product.stockQuantity <= product.minStockLevel,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}
