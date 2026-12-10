import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { serializeProduct } from "@/lib/product-serializer";
import { AppShell } from "@/components/AppShell";
import { ProductsManager } from "@/components/ProductsManager";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });

  const serialized = products.map((p) => serializeProduct(p, user.role));

  return (
    <AppShell user={user}>
      <ProductsManager user={user} initialProducts={serialized} />
    </AppShell>
  );
}
