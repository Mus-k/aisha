import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAllProducts, isMysqlConfigured, listAllOrders } from "@/lib/db";
import AdminDashboardClient from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const authenticated = await isAdminAuthenticated();
  const storageMode = isMysqlConfigured() ? "mysql" : "local";

  const [orders, products] = authenticated
    ? await Promise.all([listAllOrders(), getAllProducts()])
    : [[], []];

  return (
    <AdminDashboardClient
      initialAuthenticated={authenticated}
      initialOrders={orders}
      products={products}
      storageMode={storageMode}
    />
  );
}
