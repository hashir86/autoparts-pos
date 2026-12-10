import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { serializeProduct } from "@/lib/product-serializer";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId")?.trim() || "";
    const type = searchParams.get("type")?.trim() || "";

    const [products, movements] = await Promise.all([
      prisma.product.findMany({
        where: { isActive: true },
        orderBy: [{ stockQuantity: "asc" }, { name: "asc" }],
      }),
      prisma.stockMovement.findMany({
        where: {
          ...(productId ? { productId } : {}),
          ...(type && type !== "ALL"
            ? {
                type: type as
                  | "INITIAL"
                  | "SALE"
                  | "RESTOCK"
                  | "ADJUSTMENT"
                  | "RETURN",
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
          product: {
            select: { id: true, name: true, sku: true },
          },
          user: {
            select: { id: true, name: true, role: true },
          },
          sale: {
            select: { id: true, invoiceNumber: true },
          },
        },
      }),
    ]);

    const serializedProducts = products.map((p) =>
      serializeProduct(p, auth.user.role)
    );
    const lowStockProducts = serializedProducts.filter((p) => p.isLowStock);

    return NextResponse.json({
      products: serializedProducts,
      lowStockProducts,
      movements: movements.map((m) => ({
        id: m.id,
        type: m.type,
        quantityChange: m.quantityChange,
        previousStock: m.previousStock,
        newStock: m.newStock,
        reason: m.reason,
        createdAt: m.createdAt.toISOString(),
        product: m.product,
        user: m.user,
        sale: m.sale,
      })),
    });
  } catch (error) {
    console.error("Failed to fetch inventory data:", error);
    return NextResponse.json(
      { error: "Failed to load inventory data." },
      { status: 500 }
    );
  }
}
