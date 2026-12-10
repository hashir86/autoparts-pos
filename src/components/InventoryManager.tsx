"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Lock,
  PackagePlus,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import type { SerializedProduct } from "@/lib/product-serializer";
import { formatDateTime } from "@/lib/format";

export interface StockMovementRow {
  id: string;
  type: "INITIAL" | "SALE" | "RESTOCK" | "ADJUSTMENT" | "RETURN";
  quantityChange: number;
  previousStock: number;
  newStock: number;
  reason: string;
  createdAt: string;
  product: { id: string; name: string; sku: string };
  user: { id: string; name: string; role: string };
  sale: { id: string; invoiceNumber: string } | null;
}

interface InventoryManagerProps {
  user: SessionUser;
  initialProducts: SerializedProduct[];
  initialMovements: StockMovementRow[];
}

const MOVEMENT_BADGE: Record<StockMovementRow["type"], string> = {
  INITIAL: "bg-slate-100 text-slate-700",
  SALE: "bg-blue-100 text-blue-800",
  RESTOCK: "bg-emerald-100 text-emerald-800",
  ADJUSTMENT: "bg-amber-100 text-amber-800",
  RETURN: "bg-purple-100 text-purple-800",
};

export function InventoryManager({
  user,
  initialProducts,
  initialMovements,
}: InventoryManagerProps) {
  const isAdmin = user.role === "ADMIN";
  const [products, setProducts] = useState<SerializedProduct[]>(initialProducts);
  const [movements, setMovements] =
    useState<StockMovementRow[]>(initialMovements);
  const [typeFilter, setTypeFilter] = useState("ALL");

  const [selectedProductId, setSelectedProductId] = useState(
    initialProducts[0]?.id || ""
  );
  const [adjustmentType, setAdjustmentType] = useState<
    "RESTOCK" | "ADJUSTMENT" | "RETURN"
  >("RESTOCK");
  const [quantityChange, setQuantityChange] = useState("10");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const lowStockProducts = products.filter((p) => p.isLowStock);

  async function refreshInventory(nextFilter = typeFilter) {
    const params = new URLSearchParams();
    if (nextFilter !== "ALL") params.set("type", nextFilter);
    const res = await fetch(`/api/inventory?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products || []);
      setMovements(data.movements || []);
    }
  }

  function prefillRestock(product: SerializedProduct) {
    setSelectedProductId(product.id);
    setAdjustmentType("RESTOCK");
    const suggested = Math.max(5, product.minStockLevel * 2 - product.stockQuantity);
    setQuantityChange(String(suggested));
    setReason(`Restock low-stock item (${product.sku})`);
    setError("");
  }

  async function handleAdjustSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;

    setError("");
    setSuccess("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProductId,
          type: adjustmentType,
          quantityChange: Number.parseInt(quantityChange, 10),
          reason,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not record stock adjustment.");
        return;
      }

      setReason("");
      setSuccess(
        `Updated "${data.product.name}" stock to ${data.product.stockQuantity} units.`
      );
      await refreshInventory();
    } catch {
      setError("Network error while recording stock adjustment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Inventory Management
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Monitor low-stock alerts, record restocks or corrections, and audit
          every stock movement.
        </p>
      </div>

      {/* Top Grid: Low Stock Alerts + Stock Adjustment Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Low Stock Alert Card */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-amber-50/70">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              <h2 className="font-bold text-slate-900">Low-Stock Products</h2>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-200/80 text-amber-900">
              {lowStockProducts.length} item(s)
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
            {lowStockProducts.length === 0 ? (
              <div className="py-10 px-6 text-center text-sm text-slate-500">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                All active spare parts are above their minimum stock levels.
              </div>
            ) : (
              lowStockProducts.map((product) => (
                <div
                  key={product.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 truncate">
                      {product.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {product.sku} &middot; {product.brand}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div
                        className={`font-mono text-sm font-bold ${
                          product.stockQuantity <= 0
                            ? "text-red-600"
                            : "text-amber-700"
                        }`}
                      >
                        {product.stockQuantity} left
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Min: {product.minStockLevel}
                      </div>
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => prefillRestock(product)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        Restock
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Stock Adjustment Form */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2 bg-slate-50">
            <PackagePlus className="w-5 h-5 text-slate-700" />
            <h2 className="font-bold text-slate-900">Record Stock Adjustment</h2>
          </div>

          {!isAdmin ? (
            <div className="p-6 text-center space-y-2">
              <Lock className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">
                Administrator Permission Required
              </p>
              <p className="text-xs text-slate-500">
                Receptionists can view low-stock alerts and stock history, but
                only Admin users can record manual stock adjustments or
                restocks.
              </p>
            </div>
          ) : (
            <form onSubmit={handleAdjustSubmit} className="p-5 space-y-4">
              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              {success && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                  {success}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Spare Part
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) — Stock: {p.stockQuantity}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Adjustment Type
                  </label>
                  <select
                    value={adjustmentType}
                    onChange={(e) =>
                      setAdjustmentType(
                        e.target.value as "RESTOCK" | "ADJUSTMENT" | "RETURN"
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="RESTOCK">Restock (+)</option>
                    <option value="ADJUSTMENT">Adjustment (+/-)</option>
                    <option value="RETURN">Customer Return (+)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quantity Change
                  </label>
                  <input
                    type="number"
                    step="1"
                    required
                    value={quantityChange}
                    onChange={(e) => setQuantityChange(e.target.value)}
                    placeholder="e.g. 10 or -2"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reason / Reference *
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Supplier delivery PO-2041 or damaged box"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !selectedProductId}
                className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-semibold cursor-pointer"
              >
                {submitting ? "Recording..." : "Save Stock Adjustment"}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Stock Movement History Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-slate-700" />
            <h2 className="font-bold text-slate-900">Stock Movement History</h2>
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              const next = e.target.value;
              setTypeFilter(next);
              refreshInventory(next);
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="ALL">All Movement Types</option>
            <option value="SALE">Sales Only</option>
            <option value="RESTOCK">Restocks Only</option>
            <option value="ADJUSTMENT">Adjustments Only</option>
            <option value="RETURN">Returns Only</option>
            <option value="INITIAL">Initial Seed</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4 text-right">Change</th>
                <th className="py-3 px-4 text-right">Stock Level</th>
                <th className="py-3 px-4">By</th>
                <th className="py-3 px-4">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-slate-500 text-sm"
                  >
                    No stock movements recorded for this filter.
                  </td>
                </tr>
              ) : (
                movements.map((m) => {
                  const positive = m.quantityChange > 0;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(m.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {m.product.name}
                        </div>
                        <div className="text-xs font-mono text-slate-500">
                          {m.product.sku}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                            MOVEMENT_BADGE[m.type]
                          }`}
                        >
                          {m.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        <span
                          className={`inline-flex items-center gap-0.5 ${
                            positive ? "text-emerald-700" : "text-red-600"
                          }`}
                        >
                          {positive ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          )}
                          {positive ? `+${m.quantityChange}` : m.quantityChange}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 whitespace-nowrap">
                        {m.previousStock} &rarr;{" "}
                        <strong className="text-slate-900">{m.newStock}</strong>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {m.user.name}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {m.sale ? (
                          <Link
                            href={`/sales/${m.sale.id}/receipt`}
                            className="text-amber-700 hover:underline font-mono font-semibold"
                          >
                            {m.sale.invoiceNumber}
                          </Link>
                        ) : (
                          m.reason
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
