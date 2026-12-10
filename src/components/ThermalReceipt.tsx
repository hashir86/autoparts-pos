"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Printer, ArrowLeft, ShoppingCart } from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/format";

export interface ReceiptSaleData {
  id: string;
  invoiceNumber: string;
  customerName: string | null;
  paymentMethod: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  amountTendered: number | null;
  changeDue: number | null;
  notes: string | null;
  createdAt: string;
  cashier: { name: string };
  items: Array<{
    id: string;
    productName: string;
    productSku: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

interface ThermalReceiptProps {
  sale: ReceiptSaleData;
  storeName: string;
  storeAddress: string;
  storePhone: string;
  autoPrint?: boolean;
}

export function ThermalReceipt({
  sale,
  storeName,
  storeAddress,
  storePhone,
  autoPrint = false,
}: ThermalReceiptProps) {
  useEffect(() => {
    if (!autoPrint) return;
    const timer = setTimeout(() => {
      window.print();
    }, 350);
    return () => clearTimeout(timer);
  }, [autoPrint]);

  const totalUnits = sale.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="space-y-6">
      {/* Screen-only action bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex items-center gap-2">
          <Link
            href="/sales"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Sales History</span>
          </Link>
          <Link
            href="/pos"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Back to POS</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Print Thermal Receipt (80mm)</span>
        </button>
      </div>

      {/* Thermal Receipt Paper Preview (80mm width) */}
      <div className="flex justify-center">
        <div className="thermal-receipt w-[302px] bg-white text-black font-mono text-xs leading-relaxed p-5 rounded-lg border border-slate-300 shadow-md">
          {/* Store Header */}
          <div className="text-center pb-3 border-b border-dashed border-black">
            <div className="text-sm font-bold uppercase tracking-wide">
              {storeName}
            </div>
            <div className="text-[11px] mt-0.5">{storeAddress}</div>
            <div className="text-[11px]">Tel: {storePhone}</div>
            <div className="text-[11px] font-bold mt-2 uppercase">
              Sales Receipt
            </div>
          </div>

          {/* Invoice Metadata */}
          <div className="py-2.5 border-b border-dashed border-black space-y-1 text-[11px]">
            <div className="flex justify-between gap-2">
              <span>Invoice:</span>
              <span className="font-bold">{sale.invoiceNumber}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Date:</span>
              <span>{formatDateTime(sale.createdAt)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Cashier:</span>
              <span>{sale.cashier.name}</span>
            </div>
            {sale.customerName && (
              <div className="flex justify-between gap-2">
                <span>Customer:</span>
                <span className="text-right">{sale.customerName}</span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span>Payment:</span>
              <span className="font-bold">{sale.paymentMethod}</span>
            </div>
          </div>

          {/* Line Items */}
          <div className="py-2.5 border-b border-dashed border-black">
            <div className="flex justify-between font-bold text-[11px] pb-1 border-b border-black/30">
              <span>ITEM</span>
              <span>TOTAL</span>
            </div>
            <div className="divide-y divide-dotted divide-black/25">
              {sale.items.map((item) => (
                <div key={item.id} className="py-1.5">
                  <div className="font-semibold break-words">
                    {item.productName}
                  </div>
                  <div className="flex justify-between text-[11px] mt-0.5">
                    <span>
                      {item.quantity} x {formatCurrency(item.unitPrice)} (
                      {item.productSku})
                    </span>
                    <span className="font-semibold">
                      {formatCurrency(item.lineTotal)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Totals */}
          <div className="py-2.5 border-b border-dashed border-black space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span>Items ({totalUnits}) Subtotal:</span>
              <span>{formatCurrency(sale.subtotal)}</span>
            </div>
            {sale.discountAmount > 0 && (
              <div className="flex justify-between">
                <span>Discount:</span>
                <span>-{formatCurrency(sale.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold pt-1 border-t border-black/40">
              <span>TOTAL:</span>
              <span>{formatCurrency(sale.totalAmount)}</span>
            </div>
            {sale.amountTendered !== null && (
              <>
                <div className="flex justify-between pt-1">
                  <span>Cash Tendered:</span>
                  <span>{formatCurrency(sale.amountTendered)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Change Due:</span>
                  <span>{formatCurrency(sale.changeDue ?? 0)}</span>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="text-center pt-3 text-[10px] space-y-1">
            <div className="font-bold">Thank you for your business!</div>
            <div>Keep receipt for spare parts warranty &amp; returns.</div>
            <div className="pt-1 text-[9px] tracking-widest">
              *** {sale.invoiceNumber} ***
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
