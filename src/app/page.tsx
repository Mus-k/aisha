import { isMysqlConfigured } from "@/lib/db";
import { createEmptyOrder, listProducts } from "@/lib/storage";
import ProductOrderClient from "@/components/ProductOrderClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const products = listProducts();
  const storageMode = isMysqlConfigured() ? "mysql" : "local";
  const initialOrder = createEmptyOrder("", storageMode);

  return (
    <ProductOrderClient initialProducts={products} initialOrder={initialOrder} />
  );
}
