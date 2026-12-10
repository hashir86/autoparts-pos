import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin } from "@/lib/auth";
import { stockAdjustmentSchema } from "@/lib/validation";
import { serializeProduct } from "@/lib/product-serializer";

class AdjustmentError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function POST(request: Request) {
  // Only ADMIN users can record manual stock adjustments / restocks
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = stockAdjustmentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Invalid stock adjustment input.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const { productId, type, quantityChange, reason } = parsed.data;

    if (type === "RESTOCK" && quantityChange < 0) {
      return NextResponse.json(
        { error: "Restock quantity must be a positive number." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: productId },
      });

      if (!product || !product.isActive) {
        throw new AdjustmentError("Product not found.", 404);
      }

      if (quantityChange < 0) {
        const deductAmount = Math.abs(quantityChange);
        const updated = await tx.product.updateMany({
          where: {
            id: productId,
            stockQuantity: { gte: deductAmount },
          },
          data: {
            stockQuantity: { decrement: deductAmount },
          },
        });

        if (updated.count !== 1) {
          throw new AdjustmentError(
            `Cannot reduce stock by ${deductAmount}. Current stock is only ${product.stockQuantity}.`,
            409
          );
        }
      } else {
        await tx.product.update({
          where: { id: productId },
          data: {
            stockQuantity: { increment: quantityChange },
          },
        });
      }

      const updatedProduct = await tx.product.findUniqueOrThrow({
        where: { id: productId },
      });

      const movement = await tx.stockMovement.create({
        data: {
          productId,
          userId: auth.user.userId,
          type,
          quantityChange,
          previousStock: updatedProduct.stockQuantity - quantityChange,
          newStock: updatedProduct.stockQuantity,
          reason,
        },
        include: {
          product: { select: { id: true, name: true, sku: true } },
          user: { select: { id: true, name: true, role: true } },
        },
      });

      return { updatedProduct, movement };
    });

    return NextResponse.json(
      {
        product: serializeProduct(result.updatedProduct, auth.user.role),
        movement: {
          id: result.movement.id,
          type: result.movement.type,
          quantityChange: result.movement.quantityChange,
          previousStock: result.movement.previousStock,
          newStock: result.movement.newStock,
          reason: result.movement.reason,
          createdAt: result.movement.createdAt.toISOString(),
          product: result.movement.product,
          user: result.movement.user,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof AdjustmentError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Failed to adjust stock:", error);
    return NextResponse.json(
      { error: "Failed to record stock adjustment." },
      { status: 500 }
    );
  }
}
