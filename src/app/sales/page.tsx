import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toNumber } from "@/lib/format";
import { AppShell } from "@/components/AppShell";
import { SalesHistory, type SaleListItem } from "@/components/SalesHistory";

export const dynamic = "force-dynamic";

export default async function SalesPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const sales = await prisma.sale.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      cashier: { select: { name: true } },
      items: { select: { quantity: true } },
    },
  });

  const serialized: SaleListItem[] = sales.map((s) => ({
    id: s.id,
    invoiceNumber: s.invoiceNumber,
    customerName: s.customerName,
    paymentMethod: s.paymentMethod,
    subtotal: toNumber(s.subtotal),
    discountAmount: toNumber(s.discountAmount),
    totalAmount: toNumber(s.totalAmount),
    createdAt: s.createdAt.toISOString(),
    cashierName: s.cashier.name,
    itemCount: s.items.reduce((sum, item) => sum + item.quantity, 0),
  }));

  return (
    <AppShell user={user}>
      <SalesHistory initialSales={serialized} />
    </AppShell>
  );
}
