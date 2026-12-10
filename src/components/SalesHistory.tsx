"use client";

import { useState } from "react";
import Link from "next/link";
import { Printer, Receipt, Search } from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/format";

export interface SaleListItem {
  id: string;
  invoiceNumber: string;
  customerName: string | null;
  paymentMethod: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  createdAt: string;
  cashierName: string;
  itemCount: number;
}

interface SalesHistoryProps {
  initialSales: SaleListItem[];
}

export function SalesHistory({ initialSales }: SalesHistoryProps) {
  const [search, setSearch] = useState("");

  const filtered = initialSales.filter((sale) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      sale.invoiceNumber.toLowerCase().includes(q) ||
      (sale.customerName || "").toLowerCase().includes(q) ||
      sale.cashierName.toLowerCase().includes(q) ||
      sale.paymentMethod.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Sales &amp; Receipts
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Look up completed transactions and reprint 80mm thermal receipts.
          </p>
        </div>

        <Link
          href="/pos"
          className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm shadow-xs"
        >
          New Sale in POS
        </Link>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice #, customer, cashier, or payment..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Date &amp; Time</th>
                <th className="py-3 px-4">Customer / Vehicle</th>
                <th className="py-3 px-4">Cashier</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4 text-right">Items</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-12 text-center text-slate-500 text-sm"
                  >
                    <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    No sales transactions found.
                  </td>
                </tr>
              ) : (
                filtered.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {sale.invoiceNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(sale.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {sale.customerName || (
                        <span className="text-slate-400">Walk-in</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {sale.cashierName}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {sale.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700">
                      {sale.itemCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(sale.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/sales/${sale.id}/receipt`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Receipt</span>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
