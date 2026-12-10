import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { toNumber } from "@/lib/format";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;

  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      cashier: {
        select: { id: true, name: true, role: true },
      },
      items: true,
    },
  });

  if (!sale) {
    return NextResponse.json({ error: "Sale not found." }, { status: 404 });
  }

  return NextResponse.json({
    sale: {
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
    },
  });
}
