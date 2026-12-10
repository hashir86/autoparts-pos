import { NextRequest, NextResponse } from "next/server";
import { StockMovementType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { createSaleSchema } from "@/lib/validation";
import { calculateSaleTotals } from "@/lib/pricing";
import { generateInvoiceNumber } from "@/lib/invoice";
import { toNumber } from "@/lib/format";

class SaleValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim() || "";
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(searchParams.get("limit") || "50", 10) || 50)
    );

    const sales = await prisma.sale.findMany({
      where: query
        ? {
            OR: [
              { invoiceNumber: { contains: query, mode: "insensitive" } },
              { customerName: { contains: query, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        cashier: {
          select: { id: true, name: true, role: true },
        },
        items: true,
      },
    });

    return NextResponse.json({
      sales: sales.map((sale) => ({
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        customerName: sale.customerName,
        paymentMethod: sale.paymentMethod,
        subtotal: toNumber(sale.subtotal),
        discountAmount: toNumber(sale.discountAmount),
        totalAmount: toNumber(sale.totalAmount),
        amountTendered:
          sale.amountTendered !== null ? toNumber(sale.amountTendered) : null,
        changeDue: sale.changeDue !== null ? toNumber(sale.changeDue) : null,
        notes: sale.notes,
        createdAt: sale.createdAt.toISOString(),
        cashier: sale.cashier,
        items: sale.items.map((item) => ({
          id: item.id,
          productId: item.productId,
          productName: item.productName,
          productSku: item.productSku,
          quantity: item.quantity,
          unitPrice: toNumber(item.unitPrice),
          lineTotal: toNumber(item.lineTotal),
        })),
      })),
    });
  } catch (error) {
    console.error("Failed to fetch sales:", error);
    return NextResponse.json(
      { error: "Failed to load sales history." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createSaleSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid sale payload.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    // Merge duplicate productIds in the cart payload safely
    const quantityByProductId = new Map<string, number>();
    for (const item of parsed.data.items) {
      quantityByProductId.set(
        item.productId,
        (quantityByProductId.get(item.productId) || 0) + item.quantity
      );
    }

    const productIds = Array.from(quantityByProductId.keys());

    // Execute validation, pricing, sale creation, stock deduction, and stock movement logging
    // inside a single atomic PostgreSQL transaction.
    const completedSale = await prisma.$transaction(async (tx) => {
      const dbProducts = await tx.product.findMany({
        where: {
          id: { in: productIds },
          isActive: true,
        },
      });

      if (dbProducts.length !== productIds.length) {
        throw new SaleValidationError(
          "One or more products in the cart could not be found or are inactive.",
          404
        );
      }

      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      // Verify stock availability and prepare authoritative backend pricing input
      const pricingInput = productIds.map((productId) => {
        const product = productMap.get(productId)!;
        const requestedQty = quantityByProductId.get(productId)!;

        if (product.stockQuantity < requestedQty) {
          throw new SaleValidationError(
            `Insufficient stock for "${product.name}" (${product.sku}). Available: ${product.stockQuantity}, requested: ${requestedQty}.`,
            409
          );
        }

        return {
          productId: product.id,
          productName: product.name,
          productSku: product.sku,
          quantity: requestedQty,
          unitPrice: toNumber(product.sellingPrice),
          costPrice: toNumber(product.costPrice),
        };
      });

      // Authoritative backend price and total calculation
      let priced;
      try {
        priced = calculateSaleTotals({
          items: pricingInput,
          discountAmount: parsed.data.discountAmount,
          amountTendered: parsed.data.amountTendered,
        });
      } catch (err) {
        throw new SaleValidationError(
          err instanceof Error ? err.message : "Invalid sale totals.",
          400
        );
      }

      const invoiceNumber = await generateInvoiceNumber(tx);

      // 1. Create Sale and SaleItems first
      const sale = await tx.sale.create({
        data: {
          invoiceNumber,
          cashierId: auth.user.userId,
          customerName: parsed.data.customerName || null,
          paymentMethod: parsed.data.paymentMethod,
          subtotal: priced.totals.subtotal,
          discountAmount: priced.totals.discountAmount,
          totalAmount: priced.totals.totalAmount,
          amountTendered: priced.totals.amountTendered,
          changeDue: priced.totals.changeDue,
          notes: parsed.data.notes || null,
          items: {
            create: priced.items.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              productSku: item.productSku,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              costPrice: item.costPrice,
              lineTotal: item.lineTotal,
            })),
          },
        },
        include: {
          cashier: {
            select: { id: true, name: true, role: true },
          },
          items: true,
        },
      });

      // 2. Atomically deduct stock with oversell guard & record StockMovement ledger entries
      for (const item of priced.items) {
        const product = productMap.get(item.productId)!;

        const deduction = await tx.product.updateMany({
          where: {
            id: item.productId,
            stockQuantity: { gte: item.quantity },
          },
          data: {
            stockQuantity: { decrement: item.quantity },
          },
        });

        // If another cashier sold the remaining stock concurrently, abort and roll back everything
        if (deduction.count !== 1) {
          throw new SaleValidationError(
            `Stock changed while completing checkout for "${product.name}". Please review cart quantities and try again.`,
            409
          );
        }

        const updatedProduct = await tx.product.findUniqueOrThrow({
          where: { id: item.productId },
          select: { stockQuantity: true },
        });

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            userId: auth.user.userId,
            saleId: sale.id,
            type: StockMovementType.SALE,
            quantityChange: -item.quantity,
            previousStock: updatedProduct.stockQuantity + item.quantity,
            newStock: updatedProduct.stockQuantity,
            reason: `Sale ${sale.invoiceNumber}`,
          },
        });
      }

      return sale;
    });

    return NextResponse.json(
      {
        sale: {
          id: completedSale.id,
          invoiceNumber: completedSale.invoiceNumber,
          customerName: completedSale.customerName,
          paymentMethod: completedSale.paymentMethod,
          subtotal: toNumber(completedSale.subtotal),
          discountAmount: toNumber(completedSale.discountAmount),
          totalAmount: toNumber(completedSale.totalAmount),
          amountTendered:
            completedSale.amountTendered !== null
              ? toNumber(completedSale.amountTendered)
              : null,
          changeDue:
            completedSale.changeDue !== null
              ? toNumber(completedSale.changeDue)
              : null,
          notes: completedSale.notes,
          createdAt: completedSale.createdAt.toISOString(),
          cashier: completedSale.cashier,
          items: completedSale.items.map((item) => ({
            id: item.id,
            productId: item.productId,
            productName: item.productName,
            productSku: item.productSku,
            quantity: item.quantity,
            unitPrice: toNumber(item.unitPrice),
            lineTotal: toNumber(item.lineTotal),
          })),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof SaleValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("Failed to complete sale:", error);
    return NextResponse.json(
      { error: "Unable to complete sale. No stock was deducted." },
      { status: 500 }
    );
  }
}
