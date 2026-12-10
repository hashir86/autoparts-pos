import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const createProductSchema = z.object({
  name: z.string().trim().min(2, "Product name is required.").max(150),
  sku: z.string().trim().min(2, "SKU is required.").max(64),
  barcode: z.string().trim().min(3, "Barcode is required.").max(64),
  partNumber: z
    .string()
    .trim()
    .min(2, "Manufacturer part number is required.")
    .max(80),
  brand: z.string().trim().min(1, "Brand is required.").max(80),
  category: z.string().trim().min(1, "Category is required.").max(80),
  costPrice: z.coerce
    .number()
    .nonnegative("Cost price must be 0 or greater."),
  sellingPrice: z.coerce
    .number()
    .positive("Selling price must be greater than 0."),
  stockQuantity: z.coerce
    .number()
    .int("Stock quantity must be a whole number.")
    .min(0, "Stock quantity cannot be negative."),
  minStockLevel: z.coerce
    .number()
    .int("Minimum stock level must be a whole number.")
    .min(0, "Minimum stock level cannot be negative."),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  sku: z.string().trim().min(2).max(64).optional(),
  barcode: z.string().trim().min(3).max(64).optional(),
  partNumber: z.string().trim().min(2).max(80).optional(),
  brand: z.string().trim().min(1).max(80).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  costPrice: z.coerce.number().nonnegative().optional(),
  sellingPrice: z.coerce.number().positive().optional(),
  minStockLevel: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const createSaleSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1, "Product ID is required."),
        quantity: z.coerce
          .number()
          .int("Quantity must be a whole number.")
          .positive("Quantity must be at least 1."),
      })
    )
    .min(1, "Add at least one product to complete a sale."),
  discountAmount: z.coerce.number().min(0).default(0),
  paymentMethod: z.enum(["CASH", "CARD", "TRANSFER"]).default("CASH"),
  customerName: z.string().trim().max(120).optional().or(z.literal("")),
  amountTendered: z.coerce.number().min(0).optional().nullable(),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

export const stockAdjustmentSchema = z.object({
  productId: z.string().min(1, "Product is required."),
  type: z.enum(["RESTOCK", "ADJUSTMENT", "RETURN"]),
  quantityChange: z.coerce
    .number()
    .int("Quantity change must be a whole number.")
    .refine((val) => val !== 0, "Quantity change cannot be zero."),
  reason: z.string().trim().min(3, "Please enter a brief reason.").max(250),
});
