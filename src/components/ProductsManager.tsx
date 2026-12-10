"use client";

import { useState, useEffect, useCallback, type FormEvent } from "react";
import {
  Plus,
  Search,
  Pencil,
  AlertTriangle,
  Package,
  X,
  CheckCircle2,
  Lock,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import type { SerializedProduct } from "@/lib/product-serializer";
import { formatCurrency } from "@/lib/format";

interface ProductsManagerProps {
  user: SessionUser;
  initialProducts: SerializedProduct[];
}

interface ProductFormState {
  name: string;
  sku: string;
  barcode: string;
  partNumber: string;
  brand: string;
  category: string;
  costPrice: string;
  sellingPrice: string;
  stockQuantity: string;
  minStockLevel: string;
}

const EMPTY_FORM: ProductFormState = {
  name: "",
  sku: "",
  barcode: "",
  partNumber: "",
  brand: "",
  category: "",
  costPrice: "",
  sellingPrice: "",
  stockQuantity: "0",
  minStockLevel: "5",
};

const SUGGESTED_CATEGORIES = [
  "Brakes",
  "Filters",
  "Ignition",
  "Fluids & Oils",
  "Electrical",
  "Engine & Belts",
  "Suspension",
  "Lighting",
  "Cooling",
  "Body & Trim",
];

export function ProductsManager({
  user,
  initialProducts,
}: ProductsManagerProps) {
  const isAdmin = user.role === "ADMIN";
  const [products, setProducts] = useState<SerializedProduct[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] =
    useState<SerializedProduct | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState("");

  const categories = Array.from(
    new Set(initialProducts.concat(products).map((p) => p.category))
  ).sort();

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (categoryFilter !== "ALL") params.set("category", categoryFilter);
      if (lowStockOnly) params.set("lowStock", "true");

      const res = await fetch(`/api/products?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setProducts(data.products || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, lowStockOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProducts();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchProducts]);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(""), 3500);
  }

  function openCreateModal() {
    if (!isAdmin) return;
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(product: SerializedProduct) {
    setEditingProduct(product);
    setForm({
      name: product.name,
      sku: product.sku,
      barcode: product.barcode,
      partNumber: product.partNumber,
      brand: product.brand,
      category: product.category,
      costPrice:
        product.costPrice !== null ? String(product.costPrice) : "",
      sellingPrice: String(product.sellingPrice),
      stockQuantity: String(product.stockQuantity),
      minStockLevel: String(product.minStockLevel),
    });
    setFormError("");
    setModalOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setSaving(true);

    try {
      const isEditing = editingProduct !== null;
      const url = isEditing
        ? `/api/products/${editingProduct.id}`
        : "/api/products";
      const method = isEditing ? "PATCH" : "POST";

      // Build payload carefully: never send costPrice for receptionists
      const payload: Record<string, unknown> = {
        name: form.name,
        sku: form.sku,
        barcode: form.barcode,
        partNumber: form.partNumber,
        brand: form.brand,
        category: form.category,
        sellingPrice: Number(form.sellingPrice),
        minStockLevel: Number(form.minStockLevel),
      };

      if (isAdmin) {
        payload.costPrice = Number(form.costPrice);
        if (!isEditing) {
          payload.stockQuantity = Number(form.stockQuantity);
        }
      }

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        setFormError(data.error || "Could not save product.");
        return;
      }

      setModalOpen(false);
      await fetchProducts();
      showToast(
        isEditing
          ? `Updated "${data.product.name}".`
          : `Added "${data.product.name}" to catalog.`
      );
    } catch {
      setFormError("Network error while saving product.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Product Catalog
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Search and manage automotive spare parts, SKUs, barcodes, and
            pricing.
          </p>
        </div>

        {isAdmin ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Spare Part</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 px-3 py-2 rounded-lg">
            <Lock className="w-3.5 h-3.5 text-slate-500" />
            <span>Receptionist mode: cost prices & new items restricted to Admin</span>
          </div>
        )}
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, barcode, part number, or brand..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        >
          <option value="ALL">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 cursor-pointer select-none hover:bg-slate-50">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
            className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
          />
          <span>Low stock only</span>
        </label>
      </div>

      {/* Product Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Part / Brand</th>
                <th className="py-3 px-4">SKU / Barcode</th>
                <th className="py-3 px-4">Part #</th>
                <th className="py-3 px-4">Category</th>
                {isAdmin && <th className="py-3 px-4 text-right">Cost</th>}
                <th className="py-3 px-4 text-right">Selling Price</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {products.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 8 : 7}
                    className="py-12 text-center text-slate-500"
                  >
                    <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    {loading
                      ? "Searching catalog..."
                      : "No matching spare parts found."}
                  </td>
                </tr>
              ) : (
                products.map((product) => {
                  const outOfStock = product.stockQuantity <= 0;
                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {product.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {product.brand}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        <div className="font-semibold text-slate-800">
                          {product.sku}
                        </div>
                        <div className="text-slate-500">{product.barcode}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        {product.partNumber}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                          {product.category}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right font-mono text-slate-600">
                          {product.costPrice !== null
                            ? formatCurrency(product.costPrice)
                            : "—"}
                        </td>
                      )}
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900">
                        {formatCurrency(product.sellingPrice)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <span
                            className={`font-mono font-semibold ${
                              outOfStock
                                ? "text-red-600"
                                : product.isLowStock
                                ? "text-amber-600"
                                : "text-slate-900"
                            }`}
                          >
                            {product.stockQuantity}
                          </span>
                          <span className="text-xs text-slate-400">
                            / min {product.minStockLevel}
                          </span>
                        </div>
                        {outOfStock ? (
                          <div className="text-[11px] font-semibold text-red-600">
                            Out of stock
                          </div>
                        ) : product.isLowStock ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600">
                            <AlertTriangle className="w-3 h-3" />
                            <span>Low stock</span>
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(product)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-900">
                {editingProduct ? "Edit Spare Part" : "Add New Spare Part"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Front Ceramic Brake Pads Set"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    SKU *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="BRK-PAD-001"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Barcode *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.barcode}
                    onChange={(e) =>
                      setForm({ ...form, barcode: e.target.value })
                    }
                    placeholder="8901001000011"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Manufacturer Part Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.partNumber}
                    onChange={(e) =>
                      setForm({ ...form, partNumber: e.target.value })
                    }
                    placeholder="BP-CER-4420"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Brand *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.brand}
                    onChange={(e) =>
                      setForm({ ...form, brand: e.target.value })
                    }
                    placeholder="Brembo, Bosch, Denso..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <input
                    type="text"
                    required
                    list="auto-part-categories"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                    placeholder="Brakes, Filters, Ignition..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <datalist id="auto-part-categories">
                    {SUGGESTED_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Minimum Stock Level *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.minStockLevel}
                    onChange={(e) =>
                      setForm({ ...form, minStockLevel: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {isAdmin && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Cost Price * (Admin only)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={form.costPrice}
                      onChange={(e) =>
                        setForm({ ...form, costPrice: e.target.value })
                      }
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Selling Price *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={form.sellingPrice}
                    onChange={(e) =>
                      setForm({ ...form, sellingPrice: e.target.value })
                    }
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {!editingProduct && isAdmin && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Opening Stock *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={form.stockQuantity}
                      onChange={(e) =>
                        setForm({ ...form, stockQuantity: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                )}
              </div>

              {editingProduct && (
                <p className="text-xs text-slate-500 bg-slate-50 rounded-lg p-3 border border-slate-200">
                  Current stock is{" "}
                  <strong className="font-mono text-slate-800">
                    {editingProduct.stockQuantity}
                  </strong>
                  . To change stock quantities, use the{" "}
                  <strong>Inventory</strong> page so every stock adjustment is
                  logged in the movement history.
                </p>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving
                    ? "Saving..."
                    : editingProduct
                    ? "Save Changes"
                    : "Create Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
