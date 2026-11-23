import { getAllProducts } from "@/lib/db";
import ProductOrderClient from "@/components/ProductOrderClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const products = await getAllProducts();
  return <ProductOrderClient initialProducts={products} />;
}
