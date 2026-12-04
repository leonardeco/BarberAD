import Link from "next/link";
import { redirect } from "next/navigation";
import { Crown, Package } from "lucide-react";
import { EmptyState, PageTitle, Stat, buttonClass, cardClass } from "@/components/ui";
import { listProducts, shopIsPro } from "@/server/inventory";
import { formatCop } from "@/server/money";
import { getShopContext } from "@/server/session";
import { ProductActions } from "./product-actions";
import { ProductForm } from "./product-form";

export const metadata = { title: "Inventario" };

export default async function InventoryPage() {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const [pro, products] = await Promise.all([shopIsPro(ctx), listProducts(ctx)]);
  const active = products.filter((item) => item.active);
  const low = active.filter((item) => item.stock <= item.minStock);
  const value = products.reduce((sum, item) => sum + item.stock * item.costPrice, 0);

  return (
    <>
      <PageTitle title="Inventario" detail="Los productos que vendes y lo que se gasta en la silla. Las ventas descuentan solas." />

      {!pro ? (
        <section className={`${cardClass} mb-6 border-[#D97706]/40 p-5`}>
          <p className="flex items-center gap-2 font-semibold">
            <Crown aria-hidden="true" className="text-[#FBBF24]" size={18} /> Inventario es del plan Pro
          </p>
          <p className="mt-1 text-sm text-[#CBD5E1]">
            Vende ceras, aceites y más desde Cobrar, con alerta cuando algo se acaba y la ganancia de cada producto en Reportes.
            {products.length ? " Tus productos se guardan; vuelven a venderse cuando renueves." : ""}
          </p>
          <Link className={`${buttonClass} mt-4`} href="/plan">
            Pasarme a Pro
          </Link>
        </section>
      ) : null}

      {products.length > 0 ? (
        <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Productos" value={active.length} />
          <Stat label="Por acabarse" value={low.length} detail={low.length ? "Revisa abajo" : "Todo bien"} />
          <div className="col-span-2 sm:col-span-1">
            <Stat label="Valor a costo" value={formatCop(value)} detail="Lo que tienes en estantería" />
          </div>
        </section>
      ) : null}

      {pro ? <ProductForm /> : null}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Tus productos</h2>
        {products.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              icon={<Package aria-hidden="true" size={22} strokeWidth={1.75} />}
              title="Todavía no hay productos"
              detail={pro ? "Agrega el primero arriba con las unidades que tienes." : undefined}
            />
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {products.map((product) => {
              const isLow = product.active && product.stock <= product.minStock;
              return (
                <li key={product.id} className={`${cardClass} p-4 ${product.active ? "" : "opacity-60"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{product.name}</p>
                      <p className="text-sm text-[#94A3B8]">
                        {product.brand ? `${product.brand} · ` : ""}
                        {formatCop(product.salePrice)}
                        {product.costPrice ? ` · costo ${formatCop(product.costPrice)}` : ""}
                        {product.commissionPercent !== null ? ` · comisión ${product.commissionPercent}%` : ""}
                        {product.active ? "" : " · no disponible"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`text-2xl font-semibold tabular-nums ${isLow ? "text-[#FBBF24]" : ""}`}>{product.stock}</p>
                      <p className={`text-xs ${isLow ? "text-[#FBBF24]" : "text-[#94A3B8]"}`}>{isLow ? "por acabarse" : "unidades"}</p>
                    </div>
                  </div>
                  {pro ? <ProductActions product={product} /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
