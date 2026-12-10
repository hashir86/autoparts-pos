import { redirect } from "next/navigation";
import Link from "next/link";
import {
  DollarSign,
  Package,
  AlertTriangle,
  Receipt,
  ShoppingCart,
  Printer,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { formatCurrency, formatDateTime, toNumber } from "@/lib/format";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [todaySales, products, recentSales] = await Promise.all([
    prisma.sale.findMany({
      where: { createdAt: { gte: startOfToday } },
      select: { totalAmount: true },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ stockQuantity: "asc" }, { name: "asc" }],
    }),
    prisma.sale.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: {
        cashier: { select: { name: true } },
        items: { select: { quantity: true } },
      },
    }),
  ]);

  const todayRevenue = todaySales.reduce(
    (sum, s) => sum + toNumber(s.totalAmount),
    0
  );
  const totalProducts = products.length;
  const totalUnits = products.reduce((sum, p) => sum + p.stockQuantity, 0);
  const lowStockProducts = products.filter(
    (p) => p.stockQuantity <= p.minStockLevel
  );

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Operations Dashboard
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Welcome back, {user.name}. Here is today&apos;s spare parts
              overview.
            </p>
          </div>

          <Link
            href="/pos"
            className="inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold px-4 py-2.5 rounded-lg text-sm shadow-xs transition-colors"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Open POS Checkout</span>
          </Link>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Today&apos;s Sales</span>
              <DollarSign className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
              {formatCurrency(todayRevenue)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {todaySales.length} transaction(s) today
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Total Products</span>
              <Package className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
              {totalProducts}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {totalUnits} total units on shelves
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Low-Stock Alerts</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <div
              className={`text-2xl font-bold font-mono mt-2 ${
                lowStockProducts.length > 0
                  ? "text-amber-600"
                  : "text-emerald-600"
              }`}
            >
              {lowStockProducts.length}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              At or below minimum stock level
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Recent Invoices</span>
              <Receipt className="w-4 h-4 text-slate-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
              {recentSales.length}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Latest completed sales below
            </div>
          </div>
        </div>

        {/* Lower Two-Column Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Recent Transactions */}
          <div className="xl:col-span-7 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-slate-900">Recent Transactions</h2>
              <Link
                href="/sales"
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Invoice</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Cashier</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentSales.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-slate-500 text-sm"
                      >
                        No sales recorded yet. Complete your first sale in the
                        POS screen.
                      </td>
                    </tr>
                  ) : (
                    recentSales.map((sale) => (
                      <tr key={sale.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-slate-900 text-xs">
                            {sale.invoiceNumber}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {sale.items.reduce((s, i) => s + i.quantity, 0)}{" "}
                            item(s) &middot; {sale.paymentMethod}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(sale.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {sale.cashier.name}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                          {formatCurrency(toNumber(sale.totalAmount))}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Link
                            href={`/sales/${sale.id}/receipt`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print</span>
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Low-Stock Watchlist */}
          <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-amber-50/60">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <h2 className="font-bold text-slate-900">Low-Stock Products</h2>
              </div>
              <Link
                href="/inventory"
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline"
              >
                <span>Manage stock</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-slate-100">
              {lowStockProducts.length === 0 ? (
                <div className="py-10 px-6 text-center text-sm text-slate-500">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  All spare parts are well stocked.
                </div>
              ) : (
                lowStockProducts.slice(0, 8).map((part) => (
                  <div
                    key={part.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {part.name}
                      </div>
                      <div className="text-xs font-mono text-slate-500">
                        {part.sku} &middot; {part.brand}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono text-sm font-bold ${
                          part.stockQuantity <= 0
                            ? "text-red-600"
                            : "text-amber-700"
                        }`}
                      >
                        {part.stockQuantity} / {part.minStockLevel}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        stock / min
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
