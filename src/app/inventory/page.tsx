import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { serializeProduct } from "@/lib/product-serializer";
import { AppShell } from "@/components/AppShell";
import {
  InventoryManager,
  type StockMovementRow,
} from "@/components/InventoryManager";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const [products, movements] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ stockQuantity: "asc" }, { name: "asc" }],
    }),
    prisma.stockMovement.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        product: { select: { id: true, name: true, sku: true } },
        user: { select: { id: true, name: true, role: true } },
        sale: { select: { id: true, invoiceNumber: true } },
      },
    }),
  ]);

  const serializedProducts = products.map((p) =>
    serializeProduct(p, user.role)
  );
  const serializedMovements: StockMovementRow[] = movements.map((m) => ({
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
  }));

  return (
    <AppShell user={user}>
      <InventoryManager
        user={user}
        initialProducts={serializedProducts}
        initialMovements={serializedMovements}
      />
    </AppShell>
  );
}
