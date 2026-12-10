import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin, requireApiAuth } from "@/lib/auth";
import { updateProductSchema } from "@/lib/validation";
import { serializeProduct } from "@/lib/product-serializer";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const product = await prisma.product.findUnique({ where: { id } });

  if (!product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  return NextResponse.json({
    product: serializeProduct(product, auth.user.role),
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const rawBody = await request.json();

    // Enforce strict RBAC: receptionists must never modify costPrice
    if (
      auth.user.role !== "ADMIN" &&
      Object.prototype.hasOwnProperty.call(rawBody, "costPrice")
    ) {
      return NextResponse.json(
        { error: "Receptionists are not allowed to modify product cost prices." },
        { status: 403 }
      );
    }

    // Prevent direct stock overwrites through product edits; use Stock Adjustments instead
    if (Object.prototype.hasOwnProperty.call(rawBody, "stockQuantity")) {
      return NextResponse.json(
        {
          error:
            "Stock quantity cannot be edited directly here. Use Inventory Stock Adjustments.",
        },
        { status: 400 }
      );
    }

    const parsed = updateProductSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid product update.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const updateData: Prisma.ProductUpdateInput = {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.sku !== undefined
        ? { sku: parsed.data.sku.toUpperCase() }
        : {}),
      ...(parsed.data.barcode !== undefined
        ? { barcode: parsed.data.barcode }
        : {}),
      ...(parsed.data.partNumber !== undefined
        ? { partNumber: parsed.data.partNumber }
        : {}),
      ...(parsed.data.brand !== undefined ? { brand: parsed.data.brand } : {}),
      ...(parsed.data.category !== undefined
        ? { category: parsed.data.category }
        : {}),
      ...(parsed.data.sellingPrice !== undefined
        ? { sellingPrice: parsed.data.sellingPrice }
        : {}),
      ...(parsed.data.minStockLevel !== undefined
        ? { minStockLevel: parsed.data.minStockLevel }
        : {}),
      ...(parsed.data.isActive !== undefined && auth.user.role === "ADMIN"
        ? { isActive: parsed.data.isActive }
        : {}),
      ...(parsed.data.costPrice !== undefined && auth.user.role === "ADMIN"
        ? { costPrice: parsed.data.costPrice }
        : {}),
    };

    const updated = await prisma.product.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      product: serializeProduct(updated, auth.user.role),
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json(
          { error: "Product not found." },
          { status: 404 }
        );
      }
      if (error.code === "P2002") {
        return NextResponse.json(
          { error: "Another product already uses this SKU or barcode." },
          { status: 409 }
        );
      }
    }

    console.error("Failed to update product:", error);
    return NextResponse.json(
      { error: "Failed to update product." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    await prisma.product.update({
      where: { id },
      data: { isActive: false },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }
    console.error("Failed to archive product:", error);
    return NextResponse.json(
      { error: "Failed to archive product." },
      { status: 500 }
    );
  }
}
