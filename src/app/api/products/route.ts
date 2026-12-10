import { NextRequest, NextResponse } from "next/server";
import { Prisma, StockMovementType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAdmin, requireApiAuth } from "@/lib/auth";
import { createProductSchema } from "@/lib/validation";
import { serializeProduct } from "@/lib/product-serializer";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim() || "";
    const exactBarcode = searchParams.get("barcode")?.trim() || "";
    const category = searchParams.get("category")?.trim() || "";
    const lowStockOnly = searchParams.get("lowStock") === "true";
    const includeInactive = searchParams.get("includeInactive") === "true";

    // Fast exact lookup for USB barcode scanners
    if (exactBarcode) {
      const matched = await prisma.product.findFirst({
        where: {
          isActive: true,
          OR: [
            { barcode: { equals: exactBarcode, mode: "insensitive" } },
            { sku: { equals: exactBarcode, mode: "insensitive" } },
          ],
        },
      });

      return NextResponse.json({
        product: matched ? serializeProduct(matched, auth.user.role) : null,
      });
    }

    const where: Prisma.ProductWhereInput = {
      ...(includeInactive ? {} : { isActive: true }),
      ...(category && category !== "ALL" ? { category } : {}),
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { sku: { contains: query, mode: "insensitive" } },
              { barcode: { contains: query, mode: "insensitive" } },
              { partNumber: { contains: query, mode: "insensitive" } },
              { brand: { contains: query, mode: "insensitive" } },
              { category: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const products = await prisma.product.findMany({
      where,
      orderBy: [{ name: "asc" }],
    });

    const filtered = lowStockOnly
      ? products.filter((p) => p.stockQuantity <= p.minStockLevel)
      : products;

    const categories = Array.from(
      new Set(products.map((p) => p.category))
    ).sort();

    return NextResponse.json({
      products: filtered.map((p) => serializeProduct(p, auth.user.role)),
      categories,
    });
  } catch (error) {
    console.error("Failed to fetch products:", error);
    return NextResponse.json(
      { error: "Failed to load products." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  // Creating a product sets costPrice and opening stock, so it requires ADMIN role
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createProductSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid product details.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: data.name,
          sku: data.sku.toUpperCase(),
          barcode: data.barcode,
          partNumber: data.partNumber,
          brand: data.brand,
          category: data.category,
          costPrice: data.costPrice,
          sellingPrice: data.sellingPrice,
          stockQuantity: data.stockQuantity,
          minStockLevel: data.minStockLevel,
        },
      });

      if (data.stockQuantity > 0) {
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            userId: auth.user.userId,
            type: StockMovementType.INITIAL,
            quantityChange: data.stockQuantity,
            previousStock: 0,
            newStock: data.stockQuantity,
            reason: "Opening stock on product creation",
          },
        });
      }

      return product;
    });

    return NextResponse.json(
      { product: serializeProduct(created, auth.user.role) },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A product with this SKU or barcode already exists." },
        { status: 409 }
      );
    }

    console.error("Failed to create product:", error);
    return NextResponse.json(
      { error: "Failed to create product." },
      { status: 500 }
    );
  }
}
