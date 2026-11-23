"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Database,
  ExternalLink,
  FileDown,
  ImagePlus,
  Lock,
  LogOut,
  PackageCheck,
  RefreshCw,
  Trash2,
  User,
} from "lucide-react";
import type { OrderRecord, ProductItem } from "@/lib/storage";
import ProductManager from "./ProductManager";

interface AdminDashboardClientProps {
  initialAuthenticated: boolean;
  initialOrders: OrderRecord[];
  products: ProductItem[];
  storageMode: "mysql" | "local";
}

export default function AdminDashboardClient({
  initialAuthenticated,
  initialOrders,
  products,
  storageMode,
}: AdminDashboardClientProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);
  const [productList, setProductList] = useState<ProductItem[]>(products);
  const [currentStorageMode, setCurrentStorageMode] = useState(storageMode);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showProducts, setShowProducts] = useState(false);

  const productMap = useMemo(
    () => new Map(productList.map((p) => [p.id, p])),
    [productList]
  );

  const totalPiecesAllOrders = useMemo(
    () =>
      orders.reduce(
        (sum, order) =>
          sum +
          Object.values(order.quantities).reduce((s, qty) => s + qty, 0),
        0
      ),
    [orders]
  );

  const fetchOrders = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/orders", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
        if (Array.isArray(data.products)) setProductList(data.products);
        if (data.storageMode) setCurrentStorageMode(data.storageMode);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Invalid login credentials.");
        return;
      }
      setAuthenticated(true);
      setPassword("");
      await fetchOrders();
    } catch {
      setLoginError("Network error while signing in.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
    setOrders([]);
  };

  const handleDeleteOrder = async (id: string) => {
    if (!window.confirm("Delete this order permanently? This cannot be undone.")) {
      return;
    }
    const res = await fetch(
      `/api/admin/orders?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
  };

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-6 shadow-lg sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-extrabold text-stone-900">
              Aicha Shop Admin
            </h1>
            <p className="mt-1 text-xs text-stone-500">
              Sign in to view customer order results and download PDFs.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-username"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Email
              </label>
              <input
                id="admin-username"
                type="email"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                required
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
              />
            </div>

            {loginError && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full rounded-xl bg-brand-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              {isLoggingIn ? "Signing In…" : "Sign In"}
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-900"
            >
              Back to Store
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-sm font-extrabold text-white">
              A
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold text-stone-900 sm:text-lg">
                  Admin Orders
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    currentStorageMode === "mysql"
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-stone-100 text-stone-600"
                  }`}
                >
                  <Database className="h-3 w-3" />
                  {currentStorageMode === "mysql" ? "Hostinger DB" : "Local JSON"}
                </span>
              </div>
              <p className="text-xs text-stone-500">
                {orders.length} customer submission
                {orders.length === 1 ? "" : "s"} •{" "}
                {totalPiecesAllOrders.toLocaleString()} total pieces
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/admin/orders/pdf"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700"
            >
              <FileDown className="h-4 w-4" />
              Download All PDF
            </a>

            <button
              type="button"
              onClick={() => setShowProducts((prev) => !prev)}
              aria-expanded={showProducts}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                showProducts
                  ? "border-stone-900 bg-stone-900 text-white"
                  : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Products
            </button>

            <button
              type="button"
              onClick={fetchOrders}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Store
              <ExternalLink className="h-3 w-3" />
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 pt-6 sm:px-6">
        {showProducts && (
          <ProductManager
            products={productList}
            onProductsChange={setProductList}
            onUnauthorized={() => setAuthenticated(false)}
          />
        )}

        {orders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
            <PackageCheck className="mx-auto mb-3 h-10 w-10 text-stone-400" />
            <h2 className="text-base font-bold text-stone-900">
              No customer submissions yet
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              When the customer enters piece quantities and taps Submit on the
              storefront, the order appears here ready for PDF download.
            </p>
          </div>
        ) : (
          orders.map((order) => {
            const items = Object.entries(order.quantities)
              .filter(([, qty]) => qty > 0)
              .map(([productId, quantity]) => ({
                productId,
                quantity,
                product: productMap.get(productId),
              }));
            const totalPieces = items.reduce((sum, i) => sum + i.quantity, 0);

            return (
              <section
                key={order.id}
                className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 bg-stone-50/70 px-5 py-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-stone-600 ring-1 ring-stone-200">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-stone-900 sm:text-base">
                        {order.customerName.trim() || "Walk-in / Unnamed Customer"}
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-stone-500">
                        {order.customerPhone && (
                          <span>Phone: {order.customerPhone}</span>
                        )}
                        <span className="font-mono text-[11px]">
                          ID: {order.id}
                        </span>
                        {order.createdAt && (
                          <span>
                            {new Date(order.createdAt).toLocaleString()}
                          </span>
                        )}
                      </div>
                      {order.notes?.trim() && (
                        <p className="mt-1 whitespace-pre-line text-xs text-stone-700">
                          Notes: {order.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
                      {totalPieces.toLocaleString()} pcs ({items.length}{" "}
                      {items.length === 1 ? "item" : "items"})
                    </span>

                    <a
                      href={`/api/admin/orders/${encodeURIComponent(order.id)}/pdf`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Download PDF
                    </a>

                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(order.id)}
                      aria-label={`Delete order ${order.id}`}
                      className="rounded-xl border border-stone-200 bg-white p-2 text-stone-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
                    {items.map(({ productId, quantity, product }) => (
                      <div
                        key={productId}
                        className="flex items-center gap-3 rounded-2xl border border-stone-200 p-2.5"
                      >
                        {product ? (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="h-12 w-12 shrink-0 rounded-lg border border-stone-100 object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-[10px] text-stone-400">
                            Img
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-stone-900">
                            {product?.name ?? productId}
                          </p>
                          <p className="truncate text-[11px] text-stone-500">
                            {product?.category ?? "Product"}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-800">
                          {quantity.toLocaleString()} pcs
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })
        )}
      </main>
    </div>
  );
}
