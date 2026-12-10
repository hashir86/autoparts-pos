import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { toNumber } from "@/lib/format";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [todaySales, products, recentSales] = await Promise.all([
      prisma.sale.findMany({
        where: {
          createdAt: { gte: startOfToday },
        },
        select: {
          totalAmount: true,
        },
      }),
      prisma.product.findMany({
        where: { isActive: true },
        orderBy: [{ stockQuantity: "asc" }, { name: "asc" }],
      }),
      prisma.sale.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          cashier: { select: { name: true } },
          items: { select: { quantity: true } },
        },
      }),
    ]);

    const todayRevenue = Number(
      todaySales
        .reduce((sum, sale) => sum + toNumber(sale.totalAmount), 0)
        .toFixed(2)
    );
    const lowStockProducts = products.filter(
      (p) => p.stockQuantity <= p.minStockLevel
    );
    const totalUnitsInStock = products.reduce(
      (sum, p) => sum + p.stockQuantity,
      0
    );

    return NextResponse.json({
      summary: {
        todayRevenue,
        todaySaleCount: todaySales.length,
        totalProducts: products.length,
        totalUnitsInStock,
        lowStockCount: lowStockProducts.length,
      },
      lowStockProducts: lowStockProducts.slice(0, 8).map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        brand: p.brand,
        stockQuantity: p.stockQuantity,
        minStockLevel: p.minStockLevel,
      })),
      recentTransactions: recentSales.map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        customerName: s.customerName,
        paymentMethod: s.paymentMethod,
        totalAmount: toNumber(s.totalAmount),
        createdAt: s.createdAt.toISOString(),
        cashierName: s.cashier.name,
        itemCount: s.items.reduce((sum, item) => sum + item.quantity, 0),
      })),
    });
  } catch (error) {
    console.error("Failed to fetch dashboard data:", error);
    return NextResponse.json(
      { error: "Failed to load dashboard summary." },
      { status: 500 }
    );
  }
}
