import { redirect } from "next/navigation";
import { Package } from "lucide-react";
import { EmptyState, PageTitle, Stat, cardClass } from "@/components/ui";
import { listProducts, type Product } from "@/server/inventory";
import { formatCop } from "@/server/money";
import { getShopContext } from "@/server/session";
import { ProductActions } from "./product-actions";
import { ProductForm } from "./product-form";

export const metadata = { title: "Inventario" };

export default async function InventoryPage() {
  const ctx = await getShopContext();
  if (!ctx) redirect("/salir");
  const products = await listProducts(ctx);
  const active = products.filter((item) => item.active);
  const low = active.filter((item) => item.stock <= item.minStock);
  const value = products.reduce((sum, item) => sum + item.stock * item.costPrice, 0);

  return (
    <>
      <PageTitle title="Inventario" detail="Lo que vendes y lo que se gasta en la silla. Las ventas descuentan solas y las compras de insumos cuentan como gasto." />

      {products.length > 0 ? (
        <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Productos" value={active.length} />
          <Stat label="Por acabarse" value={low.length} detail={low.length ? "Revisa abajo" : "Todo bien"} />
          <div className="col-span-2 sm:col-span-1">
            <Stat label="Valor a costo" value={formatCop(value)} detail="Lo que tienes en estantería" />
          </div>
        </section>
      ) : null}

      <ProductForm />

      <ProductList
        empty="Todavía no hay productos para vender."
        products={products.filter((item) => item.kind === "venta")}
        title="Para vender"
      />
      <ProductList
        empty="Todavía no hay insumos. Agrega cuchillas, talco, toallas y lo que gastas en la silla."
        products={products.filter((item) => item.kind === "insumo")}
        title="Insumos (se gastan)"
      />
    </>
  );
}

function ProductList({ title, products, empty }: { title: string; products: Product[]; empty: string }) {
  return (
    <>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{title}</h2>
        {products.length === 0 ? (
          <div className="mt-3">
            <EmptyState icon={<Package aria-hidden="true" size={22} strokeWidth={1.75} />} title={empty} />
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
                        {product.kind === "venta" ? formatCop(product.salePrice) : null}
                        {product.costPrice ? `${product.kind === "venta" ? " · " : ""}costo ${formatCop(product.costPrice)}` : ""}
                        {product.commissionPercent !== null ? ` · comisión ${product.commissionPercent}%` : ""}
                        {product.active ? "" : product.kind === "venta" ? " · no disponible" : " · ya no lo uso"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`text-2xl font-semibold tabular-nums ${isLow ? "text-[#FBBF24]" : ""}`}>{product.stock}</p>
                      <p className={`text-xs ${isLow ? "text-[#FBBF24]" : "text-[#94A3B8]"}`}>{isLow ? "por acabarse" : "unidades"}</p>
                    </div>
                  </div>
                  <ProductActions product={product} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
