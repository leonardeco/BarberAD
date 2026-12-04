"use client";

import { Minus, Plus } from "lucide-react";
import { cardClass } from "@/components/ui";
import { formatCop } from "@/server/money";

export type PickableProduct = { id: string; name: string; brand: string; salePrice: number; stock: number };
export type Cart = Record<string, number>;

export function cartItems(cart: Cart) {
  return Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([productId, qty]) => ({ productId, qty }));
}

export function cartTotal(cart: Cart, products: PickableProduct[]) {
  return products.reduce((sum, product) => sum + (cart[product.id] ?? 0) * product.salePrice, 0);
}

// Lista de productos con botones de menos y más. No deja pasar de lo que hay.
export function ProductPicker({
  products,
  cart,
  onChange,
}: {
  products: PickableProduct[];
  cart: Cart;
  onChange: (cart: Cart) => void;
}) {
  const set = (id: string, qty: number) => onChange({ ...cart, [id]: qty });
  return (
    <ul className="flex flex-col gap-2">
      {products.map((product) => {
        const qty = cart[product.id] ?? 0;
        return (
          <li key={product.id} className={`${cardClass} flex items-center gap-3 px-3 py-2 ${qty ? "border-[#D97706]/60" : ""}`}>
            <span className="min-w-0 flex-1">
              <span className="block break-words font-medium leading-snug">{product.name}</span>
              <span className="block break-words text-sm text-[#94A3B8]">
                {formatCop(product.salePrice)} · quedan {product.stock}
                {product.brand ? ` · ${product.brand}` : ""}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <button
                aria-label={`Quitar una unidad de ${product.name}`}
                className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border border-white/10 text-[#CBD5E1] disabled:cursor-not-allowed disabled:opacity-30"
                disabled={qty === 0}
                onClick={() => set(product.id, qty - 1)}
                type="button"
              >
                <Minus aria-hidden="true" size={18} />
              </button>
              <span aria-live="polite" className="w-7 text-center font-semibold tabular-nums">
                {qty}
              </span>
              <button
                aria-label={`Agregar una unidad de ${product.name}`}
                className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border border-white/10 text-[#CBD5E1] disabled:cursor-not-allowed disabled:opacity-30"
                disabled={qty >= product.stock}
                onClick={() => set(product.id, qty + 1)}
                type="button"
              >
                <Plus aria-hidden="true" size={18} />
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
