import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toNumber } from "@/lib/format";
import { AppShell } from "@/components/AppShell";
import { ThermalReceipt } from "@/components/ThermalReceipt";

export const dynamic = "force-dynamic";

interface ReceiptPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ autoprint?: string }>;
}

export default async function SaleReceiptPage({
  params,
  searchParams,
}: ReceiptPageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const query = await searchParams;

  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      cashier: { select: { name: true } },
      items: true,
    },
  });

  if (!sale) {
    notFound();
  }

  const receiptSale = {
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
      productName: item.productName,
      productSku: item.productSku,
      quantity: item.quantity,
      unitPrice: toNumber(item.unitPrice),
      lineTotal: toNumber(item.lineTotal),
    })),
  };

  return (
    <AppShell user={user}>
      <ThermalReceipt
        sale={receiptSale}
        storeName={
          process.env.NEXT_PUBLIC_STORE_NAME || "Apex Auto Spare Parts"
        }
        storeAddress={
          process.env.NEXT_PUBLIC_STORE_ADDRESS ||
          "124 Industrial Blvd, Auto District"
        }
        storePhone={
          process.env.NEXT_PUBLIC_STORE_PHONE || "+1 (555) 234-5678"
        }
        autoPrint={query.autoprint === "1"}
      />
    </AppShell>
  );
}
