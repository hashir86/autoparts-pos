"use client";

import { useState, useRef, useEffect, type FormEvent } from "react";
import Link from "next/link";
import {
  ScanBarcode,
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  CheckCircle2,
  AlertCircle,
  Printer,
  RotateCcw,
  CreditCard,
  Banknote,
  Landmark,
} from "lucide-react";
import type { SerializedProduct } from "@/lib/product-serializer";
import { formatCurrency } from "@/lib/format";

interface PosTerminalProps {
  initialProducts: SerializedProduct[];
}

interface CartItem {
  product: SerializedProduct;
  quantity: number;
}

interface CompletedSaleSummary {
  id: string;
  invoiceNumber: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  amountTendered: number | null;
  changeDue: number | null;
  paymentMethod: string;
  createdAt: string;
  itemCount: number;
}

export function PosTerminal({ initialProducts }: PosTerminalProps) {
  const [products, setProducts] = useState<SerializedProduct[]>(initialProducts);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);

  const [customerName, setCustomerName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CARD" | "TRANSFER">("CASH");
  const [discountInput, setDiscountInput] = useState("0");
  const [amountTenderedInput, setAmountTenderedInput] = useState("");
  const [notes, setNotes] = useState("");

  const [scanStatus, setScanStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [checkoutError, setCheckoutError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [completedSale, setCompletedSale] =
    useState<CompletedSaleSummary | null>(null);

  const barcodeRef = useRef<HTMLInputElement>(null);

  // Keep USB barcode scanner input focused on mount and with F2 shortcut
  useEffect(() => {
    barcodeRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        barcodeRef.current?.focus();
        barcodeRef.current?.select();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function showScanFeedback(type: "success" | "error", message: string) {
    setScanStatus({ type, message });
  }

  async function refreshProducts() {
    const res = await fetch("/api/products");
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products || []);
    }
  }

  function addProductToCart(product: SerializedProduct) {
    setCheckoutError("");

    if (product.stockQuantity <= 0) {
      showScanFeedback("error", `Out of stock: ${product.name} (${product.sku}).`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity + 1 > product.stockQuantity) {
          showScanFeedback(
            "error",
            `Only ${product.stockQuantity} unit(s) available for ${product.name}.`
          );
          return prev;
        }
        showScanFeedback(
          "success",
          `Updated ${product.name} quantity to ${existing.quantity + 1}.`
        );
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, product, quantity: item.quantity + 1 }
            : item
        );
      }

      showScanFeedback("success", `Added ${product.name} (${product.sku}) to cart.`);
      return [...prev, { product, quantity: 1 }];
    });
  }

  async function handleBarcodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;

    setCheckoutError("");
    try {
      const response = await fetch(
        `/api/products?barcode=${encodeURIComponent(code)}`
      );
      if (!response.ok) {
        showScanFeedback("error", "Could not look up barcode right now.");
        return;
      }

      const data = await response.json();
      const matched: SerializedProduct | null = data.product;

      if (!matched) {
        showScanFeedback(
          "error",
          `No spare part found for barcode or SKU "${code}".`
        );
        barcodeRef.current?.select();
        return;
      }

      addProductToCart(matched);
      setBarcodeInput("");
      barcodeRef.current?.focus();
    } catch {
      showScanFeedback("error", "Network error while looking up barcode.");
    }
  }

  function updateQuantity(productId: string, nextQuantity: number) {
    setCheckoutError("");
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          if (nextQuantity <= 0) return null;
          if (nextQuantity > item.product.stockQuantity) {
            showScanFeedback(
              "error",
              `Maximum available stock for ${item.product.name} is ${item.product.stockQuantity}.`
            );
            return { ...item, quantity: item.product.stockQuantity };
          }
          return { ...item, quantity: nextQuantity };
        })
        .filter((item): item is CartItem => item !== null)
    );
  }

  function removeItem(productId: string) {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }

  function clearCart() {
    setCart([]);
    setDiscountInput("0");
    setAmountTenderedInput("");
    setCustomerName("");
    setNotes("");
    setCheckoutError("");
    setScanStatus(null);
    barcodeRef.current?.focus();
  }

  // Frontend preview totals (authoritative totals are always recalculated on backend!)
  const subtotal = Number(
    cart
      .reduce((sum, item) => sum + item.product.sellingPrice * item.quantity, 0)
      .toFixed(2)
  );
  const parsedDiscount = Math.max(0, Number(discountInput) || 0);
  const validDiscount = Math.min(parsedDiscount, subtotal);
  const grandTotal = Number((subtotal - validDiscount).toFixed(2));
  const tenderedNumber =
    amountTenderedInput.trim() === "" ? null : Number(amountTenderedInput);
  const changePreview =
    tenderedNumber !== null && !Number.isNaN(tenderedNumber)
      ? Number((tenderedNumber - grandTotal).toFixed(2))
      : null;

  async function handleCompleteSale() {
    if (cart.length === 0) {
      setCheckoutError("Add at least one spare part before completing checkout.");
      return;
    }

    if (parsedDiscount > subtotal) {
      setCheckoutError("Discount cannot exceed the subtotal.");
      return;
    }

    if (
      paymentMethod === "CASH" &&
      tenderedNumber !== null &&
      tenderedNumber < grandTotal
    ) {
      setCheckoutError("Amount tendered is less than the total due.");
      return;
    }

    setCheckoutError("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
          })),
          discountAmount: parsedDiscount,
          paymentMethod,
          customerName: customerName.trim(),
          amountTendered:
            paymentMethod === "CASH" && tenderedNumber !== null
              ? tenderedNumber
              : null,
          notes: notes.trim(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setCheckoutError(data.error || "Could not complete sale.");
        // Refresh catalog in case stock changed concurrently
        await refreshProducts();
        return;
      }

      setCompletedSale({
        id: data.sale.id,
        invoiceNumber: data.sale.invoiceNumber,
        subtotal: data.sale.subtotal,
        discountAmount: data.sale.discountAmount,
        totalAmount: data.sale.totalAmount,
        amountTendered: data.sale.amountTendered,
        changeDue: data.sale.changeDue,
        paymentMethod: data.sale.paymentMethod,
        createdAt: data.sale.createdAt,
        itemCount: data.sale.items.reduce(
          (sum: number, i: { quantity: number }) => sum + i.quantity,
          0
        ),
      });

      clearCart();
      await refreshProducts();
    } catch {
      setCheckoutError("Network error while completing sale.");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredProducts = products.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q) ||
      p.partNumber.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Point of Sale</h1>
          <p className="text-sm text-slate-500">
            Scan a barcode with a USB scanner or pick spare parts below to build
            a sale.
          </p>
        </div>
        <div className="text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
          Press <kbd className="font-mono font-semibold text-slate-800">F2</kbd>{" "}
          anytime to focus scanner
        </div>
      </div>

      {/* Main Split Checkout Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Barcode Scanner + Product Picker */}
        <div className="xl:col-span-7 space-y-4">
          {/* USB Barcode Scanner Input */}
          <form
            onSubmit={handleBarcodeSubmit}
            className="bg-slate-900 text-white rounded-xl p-4 shadow-sm space-y-3"
          >
            <div className="flex items-center justify-between">
              <label
                htmlFor="barcode-scanner-input"
                className="flex items-center gap-2 text-sm font-semibold text-amber-400"
              >
                <ScanBarcode className="w-4 h-4" />
                <span>USB Barcode Scanner Input</span>
              </label>
              <span className="text-xs text-slate-400">
                Scan barcode or type SKU + Enter
              </span>
            </div>

            <div className="flex gap-2">
              <input
                id="barcode-scanner-input"
                ref={barcodeRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Ready for scan (e.g. 8901001000011)..."
                autoComplete="off"
                className="flex-1 bg-slate-800 border border-slate-700 text-white placeholder:text-slate-400 rounded-lg px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer shrink-0"
              >
                Scan / Add
              </button>
            </div>

            {scanStatus && (
              <div
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                  scanStatus.type === "success"
                    ? "bg-emerald-500/20 text-emerald-200 border border-emerald-500/30"
                    : "bg-red-500/20 text-red-200 border border-red-500/30"
                }`}
              >
                {scanStatus.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{scanStatus.message}</span>
              </div>
            )}
          </form>

          {/* Product Quick Search */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Quick filter parts by name, SKU, barcode, part #, or brand..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
              {filteredProducts.map((product) => {
                const inCart =
                  cart.find((c) => c.product.id === product.id)?.quantity || 0;
                const outOfStock = product.stockQuantity <= 0;
                const atLimit = inCart >= product.stockQuantity;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={outOfStock || atLimit}
                    onClick={() => addProductToCart(product)}
                    className={`text-left rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-2 ${
                      outOfStock || atLimit
                        ? "bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed"
                        : "bg-white border-slate-200 hover:border-amber-500 hover:shadow-xs cursor-pointer"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-900 leading-snug">
                          {product.name}
                        </span>
                        <span className="font-mono font-bold text-sm text-slate-900 shrink-0">
                          {formatCurrency(product.sellingPrice)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {product.brand} &middot; {product.category}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                      <span className="font-mono text-slate-500 truncate">
                        {product.barcode}
                      </span>
                      <span
                        className={`font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                          outOfStock
                            ? "bg-red-100 text-red-700"
                            : product.isLowStock
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {outOfStock
                          ? "Out of stock"
                          : `${product.stockQuantity} in stock`}
                      </span>
                    </div>
                  </button>
                );
              })}

              {filteredProducts.length === 0 && (
                <div className="sm:col-span-2 py-10 text-center text-sm text-slate-500">
                  No spare parts match &ldquo;{searchQuery}&rdquo;.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Active Cart & Payment */}
        <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-slate-700" />
              <h2 className="font-bold text-slate-900">Current Sale</h2>
              <span className="text-xs font-semibold bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full">
                {cart.reduce((sum, i) => sum + i.quantity, 0)} items
              </span>
            </div>

            {cart.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {/* Cart Items List */}
          <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
            {cart.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                <ShoppingCart className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                Cart is empty. Scan a barcode or click any spare part to begin.
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.product.id}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {item.product.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {item.product.sku} &middot;{" "}
                      {formatCurrency(item.product.sellingPrice)} each
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(item.product.id, item.quantity - 1)
                      }
                      className="w-7 h-7 rounded-md border border-slate-300 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={item.product.stockQuantity}
                      value={item.quantity}
                      onChange={(e) =>
                        updateQuantity(
                          item.product.id,
                          Number.parseInt(e.target.value, 10) || 1
                        )
                      }
                      className="w-12 text-center py-1 border border-slate-300 rounded-md text-sm font-mono font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(item.product.id, item.quantity + 1)
                      }
                      disabled={item.quantity >= item.product.stockQuantity}
                      className="w-7 h-7 rounded-md border border-slate-300 flex items-center justify-center hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-right w-20 shrink-0 font-mono text-sm font-semibold text-slate-900">
                    {formatCurrency(item.product.sellingPrice * item.quantity)}
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(item.product.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Checkout Controls & Totals */}
          <div className="p-5 bg-slate-50 border-t border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Customer / Vehicle (optional)
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in / 2019 Camry"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Discount Amount ($)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            {/* Payment Method */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "CASH", label: "Cash", icon: Banknote },
                    { id: "CARD", label: "Card", icon: CreditCard },
                    { id: "TRANSFER", label: "Transfer", icon: Landmark },
                  ] as const
                ).map((method) => {
                  const Icon = method.icon;
                  const active = paymentMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setPaymentMethod(method.id)}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{method.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {paymentMethod === "CASH" && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Cash Tendered (optional, calculates change)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amountTenderedInput}
                  onChange={(e) => setAmountTenderedInput(e.target.value)}
                  placeholder={grandTotal.toFixed(2)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            )}

            {/* Totals Breakdown */}
            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span className="font-mono text-emerald-700">
                  -{formatCurrency(validDiscount)}
                </span>
              </div>
              <div className="flex justify-between text-lg font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total Due</span>
                <span className="font-mono">{formatCurrency(grandTotal)}</span>
              </div>
              {paymentMethod === "CASH" && changePreview !== null && (
                <div
                  className={`flex justify-between text-xs font-semibold pt-1 ${
                    changePreview < 0 ? "text-red-600" : "text-emerald-700"
                  }`}
                >
                  <span>Change Due</span>
                  <span className="font-mono">
                    {formatCurrency(Math.max(0, changePreview))}
                  </span>
                </div>
              )}
            </div>

            {checkoutError && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={handleCompleteSale}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-300 disabled:text-slate-500 text-slate-950 font-bold text-sm shadow-sm transition-colors cursor-pointer"
            >
              {submitting
                ? "Processing Sale..."
                : `Complete Sale (${formatCurrency(grandTotal)})`}
            </button>
          </div>
        </div>
      </div>

      {/* Sale Completed Modal */}
      {completedSale && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-5">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                Sale Completed
              </h2>
              <p className="text-sm font-mono font-semibold text-amber-700 bg-amber-50 inline-block px-3 py-1 rounded-full border border-amber-200">
                {completedSale.invoiceNumber}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Items Sold</span>
                <span className="font-mono font-semibold">
                  {completedSale.itemCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-mono">
                  {formatCurrency(completedSale.subtotal)}
                </span>
              </div>
              {completedSale.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="font-mono">
                    -{formatCurrency(completedSale.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total Paid ({completedSale.paymentMethod})</span>
                <span className="font-mono">
                  {formatCurrency(completedSale.totalAmount)}
                </span>
              </div>
              {completedSale.changeDue !== null && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Change Due</span>
                  <span className="font-mono">
                    {formatCurrency(completedSale.changeDue)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href={`/sales/${completedSale.id}/receipt?autoprint=1`}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>Print Receipt</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setCompletedSale(null);
                  barcodeRef.current?.focus();
                }}
                className="flex-1 py-2.5 px-4 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer"
              >
                New Sale
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
