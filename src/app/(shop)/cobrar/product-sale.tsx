"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowLeftRight, Banknote, Check, CreditCard } from "lucide-react";
import { sellAction } from "./actions";
import { ProductPicker, cartItems, cartTotal, type Cart, type PickableProduct } from "./product-picker";
import { Notice, buttonClass, cardClass, quietButtonClass } from "@/components/ui";
import { formatCop } from "@/server/money";

const methods = [
  { id: "cash", label: "Efectivo", icon: Banknote },
  { id: "transfer", label: "Transferencia", icon: ArrowLeftRight },
  { id: "card", label: "Tarjeta", icon: CreditCard },
] as const;

// Vender productos sin corte: productos, quién vendió (si es el dueño) y cómo pagó.
export function ProductSale({
  products,
  barbers,
  selfId,
  onBack,
}: {
  products: PickableProduct[];
  barbers?: { id: string; name: string }[];
  selfId?: string;
  onBack: () => void;
}) {
  const router = useRouter();
  const [cart, setCart] = useState<Cart>({});
  const [method, setMethod] = useState<(typeof methods)[number]["id"]>("cash");
  const [memberId, setMemberId] = useState(selfId ?? "");
  const [clientKey, setClientKey] = useState(() => crypto.randomUUID());
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState<{ total: number; commission: number; lines: { productName: string; qty: number }[] } | null>(null);
  const items = cartItems(cart);
  const total = cartTotal(cart, products);

  async function confirm() {
    setPending(true);
    setMessage("");
    try {
      const result = await sellAction({ items, paymentMethod: method, clientKey, memberId: memberId || null });
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setDone(result);
      router.refresh();
    } catch {
      setMessage("No hay conexión con el servidor. Revisa la señal y toca Confirmar venta otra vez: no se cobra dos veces.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <section className={`${cardClass} p-6 text-center`}>
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#14532D] text-[#BBF7D0]">
          <Check aria-hidden="true" size={28} strokeWidth={2.5} />
        </span>
        <p className="mt-4 text-sm text-[#CBD5E1]">{done.lines.map((line) => `${line.qty} × ${line.productName}`).join(", ")}</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{formatCop(done.total)}</p>
        {done.commission ? <p className="mt-2 text-sm text-[#CBD5E1]">Comisión {formatCop(done.commission)}</p> : null}
        <div className="mt-6 flex flex-col gap-2">
          <button
            className={buttonClass}
            onClick={() => {
              setDone(null);
              setCart({});
              setClientKey(crypto.randomUUID());
            }}
            type="button"
          >
            Vender otro
          </button>
          <button className={`${quietButtonClass} w-full`} onClick={onBack} type="button">
            Cobrar un corte
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <button
          aria-label="Volver a los servicios"
          className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/10 text-[#CBD5E1]"
          onClick={onBack}
          type="button"
        >
          <ArrowLeft aria-hidden="true" size={20} />
        </button>
        <h2 className="text-lg font-semibold">Vender productos</h2>
      </div>
      <ProductPicker cart={cart} onChange={setCart} products={products} />
      {barbers && barbers.length > 1 ? (
        <div>
          <p className="mb-2 text-sm text-[#CBD5E1]">¿Quién vendió?</p>
          <div className="flex flex-wrap gap-2">
            {barbers.map((item) => (
              <button
                key={item.id}
                aria-pressed={memberId === item.id}
                className={`h-11 cursor-pointer rounded-xl border px-4 text-sm ${
                  memberId === item.id ? "border-[#D97706] bg-[#D97706] font-semibold text-[#0F172A]" : "border-white/10 text-[#CBD5E1]"
                }`}
                onClick={() => setMemberId(item.id)}
                type="button"
              >
                {item.id === selfId ? `${item.name} (yo)` : item.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div>
        <p className="mb-2 text-sm text-[#CBD5E1]">¿Cómo pagó?</p>
        <div className="grid grid-cols-3 gap-2">
          {methods.map((item) => {
            const Icon = item.icon;
            const active = method === item.id;
            return (
              <button
                key={item.id}
                aria-pressed={active}
                className={`flex h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border text-sm transition ${
                  active ? "border-[#D97706] bg-[#D97706] font-semibold text-[#0F172A]" : "border-white/10 text-[#CBD5E1] hover:border-white/25"
                }`}
                onClick={() => setMethod(item.id)}
                type="button"
              >
                <Icon aria-hidden="true" size={22} strokeWidth={1.75} />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className={`${cardClass} flex items-center justify-between p-4`}>
        <span className="text-sm text-[#CBD5E1]">Total</span>
        <span className="text-xl font-semibold tabular-nums">{formatCop(total)}</span>
      </div>
      {message ? <Notice tone="error">{message}</Notice> : null}
      <button className={buttonClass} disabled={pending || items.length === 0} onClick={confirm} type="button">
        {pending ? "Guardando…" : items.length === 0 ? "Agrega un producto" : "Confirmar venta"}
      </button>
    </div>
  );
}
