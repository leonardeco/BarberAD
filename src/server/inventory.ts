import { withShop, type ShopTx } from "./db";
import { ShopError, messageFromDatabase } from "./errors";
import { commissionAmount, wholePesos } from "./money";
import type { PaymentMethod, ShopContext } from "./types";
import { cleanName } from "./validation";

// Inventario: productos para vender e insumos que se gastan en la silla. Las existencias salen de los movimientos:
// nadie las escribe directo, y un movimiento nunca se edita.

function guard(error: unknown): never {
  if (error instanceof ShopError) throw error;
  const message = messageFromDatabase(error);
  if (message) throw new ShopError(message);
  throw error;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_UNITS = 100_000;

function ownerOnly(ctx: ShopContext) {
  if (ctx.role !== "owner") throw new ShopError("Solo el dueño puede manejar el inventario.");
}

function units(value: number, label: string, max = MAX_UNITS) {
  if (!Number.isInteger(value) || value < 1 || value > max) throw new ShopError(`${label} debe ser un número entero entre 1 y ${max}.`);
  return value;
}

function reasonText(value: string) {
  const text = value.trim();
  if (!text) throw new ShopError("Escribe el motivo.");
  if (text.length > 120) throw new ShopError("El motivo es demasiado largo (máximo 120 caracteres).");
  return text;
}

// ---------- Productos ----------

// Un producto de venta tiene precio y comisión. Un insumo (cuchillas, talco, toallas) solo se compra y se gasta.
export type ProductKind = "venta" | "insumo";

export type ProductInput = {
  kind?: ProductKind;
  name: string;
  brand: string;
  salePrice: number;
  costPrice: number;
  minStock: number;
  commissionPercent: number | null;
};

// El barbero recibe los productos sin costo ni margen.
export type SellableProduct = { id: string; name: string; brand: string; salePrice: number; stock: number };
export type Product = SellableProduct & {
  kind: ProductKind;
  costPrice: number;
  minStock: number;
  commissionPercent: number | null;
  active: boolean;
};

function checkProduct(input: ProductInput) {
  const kind = input.kind ?? "venta";
  if (kind !== "venta" && kind !== "insumo") throw new ShopError("Elige si es para vender o un insumo.");
  const name = cleanName(input.name, "el nombre del producto");
  const brand = input.brand.trim();
  if (brand.length > 60) throw new ShopError("La marca es demasiado larga (máximo 60 caracteres).");
  // Un insumo no se vende: sin precio de venta ni comisión.
  if (kind === "insumo") input = { ...input, salePrice: 0, commissionPercent: null };
  wholePesos(input.salePrice, "El precio de venta");
  wholePesos(input.costPrice, "El costo");
  if (!Number.isInteger(input.minStock) || input.minStock < 0 || input.minStock > MAX_UNITS) {
    throw new ShopError("El mínimo debe ser un número entero de unidades.");
  }
  if (input.commissionPercent !== null && (!Number.isInteger(input.commissionPercent) || input.commissionPercent < 0 || input.commissionPercent > 100)) {
    throw new ShopError("La comisión debe estar entre 0 y 100.");
  }
  return { ...input, kind, name, brand };
}

export async function listProducts(ctx: ShopContext): Promise<Product[]> {
  ownerOnly(ctx);
  return withShop(ctx, (tx) => tx<Product[]>`
    select id, kind, name, brand, sale_price as "salePrice", cost_price as "costPrice", stock,
           min_stock as "minStock", commission_percent as "commissionPercent", active
    from products
    where shop_id = ${ctx.shopId}::uuid and deleted_at is null
    order by kind, active desc, name
  `);
}

// Lo que se puede vender ahora: productos de venta activos y con existencias. Los insumos no se venden.
export async function sellableProducts(ctx: ShopContext): Promise<SellableProduct[]> {
  return withShop(ctx, async (tx) => {
    const rows = await tx<SellableProduct[]>`
      select id, name, brand, sale_price as "salePrice", stock
      from products
      where shop_id = ${ctx.shopId}::uuid and kind = 'venta' and active and deleted_at is null and stock > 0
      order by name
    `;
    return [...rows];
  });
}

export async function lowStockCount(ctx: ShopContext) {
  if (ctx.role !== "owner") return 0;
  return withShop(ctx, async (tx) => {
    const [row] = await tx<{ low: number }[]>`
      select count(*)::int as low from products
      where shop_id = ${ctx.shopId}::uuid and active and deleted_at is null and stock <= min_stock
    `;
    return row?.low ?? 0;
  });
}

export async function createProduct(ctx: ShopContext, input: ProductInput & { stock: number }) {
  ownerOnly(ctx);
  const clean = checkProduct(input);
  if (!Number.isInteger(input.stock) || input.stock < 0 || input.stock > MAX_UNITS) {
    throw new ShopError("Las existencias deben ser un número entero de unidades.");
  }
  try {
    return await withShop(ctx, async (tx) => {
      const [product] = await tx<{ id: string }[]>`
        insert into products (shop_id, kind, name, brand, sale_price, cost_price, min_stock, commission_percent)
        values (${ctx.shopId}::uuid, ${clean.kind}, ${clean.name}, ${clean.brand}, ${clean.salePrice}, ${clean.costPrice},
                ${clean.minStock}, ${clean.commissionPercent})
        returning id
      `;
      if (input.stock > 0) {
        await tx`
          insert into stock_movements (shop_id, product_id, kind, qty, unit_cost, reason, member_id)
          values (${ctx.shopId}::uuid, ${product.id}::uuid, 'entrada', ${input.stock}, ${clean.costPrice},
                  'Existencias iniciales', ${ctx.memberId}::uuid)
        `;
      }
      return product.id;
    });
  } catch (error) {
    guard(error);
  }
}

// El tipo no se cambia: manda el que ya tiene el producto.
export async function updateProduct(ctx: ShopContext, productId: string, input: Omit<ProductInput, "kind"> & { active: boolean }) {
  ownerOnly(ctx);
  if (!uuid.test(productId)) throw new ShopError("Ese producto no existe.");
  try {
    await withShop(ctx, async (tx) => {
      const [current] = await tx<{ kind: ProductKind }[]>`
        select kind from products where id = ${productId}::uuid and shop_id = ${ctx.shopId}::uuid and deleted_at is null
      `;
      if (!current) throw new ShopError("Ese producto no existe.");
      const clean = checkProduct({ ...input, kind: current.kind });
      const rows = await tx`
        update products
        set name = ${clean.name}, brand = ${clean.brand}, sale_price = ${clean.salePrice}, cost_price = ${clean.costPrice},
            min_stock = ${clean.minStock}, commission_percent = ${clean.commissionPercent}, active = ${input.active}
        where id = ${productId}::uuid and shop_id = ${ctx.shopId}::uuid and deleted_at is null
        returning id
      `;
      if (!rows[0]) throw new ShopError("Ese producto no existe.");
    });
  } catch (error) {
    guard(error);
  }
}

// Sale del inventario; sus ventas y movimientos se quedan.
export async function deleteProduct(ctx: ShopContext, productId: string) {
  ownerOnly(ctx);
  if (!uuid.test(productId)) throw new ShopError("Ese producto no existe.");
  const rows = await withShop(ctx, (tx) => tx`
    update products set active = false, deleted_at = now()
    where id = ${productId}::uuid and shop_id = ${ctx.shopId}::uuid and deleted_at is null
    returning id
  `);
  if (!rows[0]) throw new ShopError("Ese producto no existe.");
}

export type MovementKind = "entrada" | "ajuste" | "uso_interno";

// Entrada de mercancía (suma), ajuste (suma o resta, con motivo) o uso interno (resta, con motivo).
export async function moveStock(
  ctx: ShopContext,
  productId: string,
  input: { kind: MovementKind; qty: number; reason: string; unitCost?: number | null },
) {
  ownerOnly(ctx);
  if (!uuid.test(productId)) throw new ShopError("Ese producto no existe.");
  let qty: number;
  let reason = "";
  let unitCost: number | null = null;
  if (input.kind === "entrada") {
    qty = units(input.qty, "La cantidad");
    reason = input.reason.trim().slice(0, 120);
    if (input.unitCost !== null && input.unitCost !== undefined) unitCost = wholePesos(input.unitCost, "El costo");
  } else if (input.kind === "uso_interno") {
    qty = -units(input.qty, "La cantidad");
    reason = reasonText(input.reason);
  } else if (input.kind === "ajuste") {
    if (!Number.isInteger(input.qty) || input.qty === 0 || Math.abs(input.qty) > MAX_UNITS) {
      throw new ShopError("El ajuste debe sumar o restar unidades enteras.");
    }
    qty = input.qty;
    reason = reasonText(input.reason);
  } else {
    throw new ShopError("Movimiento no válido.");
  }
  try {
    await withShop(ctx, async (tx) => {
      const [product] = await tx<{ name: string; stock: number; kind: ProductKind; cost_price: number }[]>`
        select name, stock, kind, cost_price from products
        where id = ${productId}::uuid and shop_id = ${ctx.shopId}::uuid and deleted_at is null
        for update
      `;
      if (!product) throw new ShopError("Ese producto no existe.");
      if (product.stock + qty < 0) {
        throw new ShopError(`De ${product.name} solo hay ${product.stock} ${product.stock === 1 ? "unidad" : "unidades"}.`);
      }
      await tx`
        insert into stock_movements (shop_id, product_id, kind, qty, unit_cost, reason, member_id)
        values (${ctx.shopId}::uuid, ${productId}::uuid, ${input.kind}, ${qty}, ${unitCost}, ${reason}, ${ctx.memberId}::uuid)
      `;
      // Si la mercancía llegó a otro costo, ese es el costo de aquí en adelante.
      if (unitCost !== null) {
        await tx`update products set cost_price = ${unitCost} where id = ${productId}::uuid and shop_id = ${ctx.shopId}::uuid`;
      }
      // Lo que se compra de un insumo es un gasto del local, con el costo de esa compra.
      if (input.kind === "entrada" && product.kind === "insumo") {
        const total = qty * (unitCost ?? product.cost_price);
        if (total > 100_000_000) throw new ShopError("Esa compra es demasiado grande. Registra menos unidades.");
        if (total > 0) {
          await tx`
            insert into expenses (shop_id, business_date, category, description, amount, created_by_member_id)
            values (${ctx.shopId}::uuid, (now() at time zone ${ctx.timezone})::date, 'insumos',
                    ${`Compra de ${product.name} (${qty})`.slice(0, 120)}, ${total}, ${ctx.memberId}::uuid)
          `;
        }
      }
    });
  } catch (error) {
    guard(error);
  }
}

// ---------- Venta ----------

export type SaleItem = { productId: string; qty: number };
export type SoldLine = { productName: string; qty: number; total: number; commission: number };

export function cleanItems(items: SaleItem[] | undefined) {
  const merged = new Map<string, number>();
  for (const item of items ?? []) {
    if (!uuid.test(item.productId)) throw new ShopError("Ese producto no existe.");
    units(item.qty, "La cantidad", 1000);
    merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.qty);
  }
  if (merged.size > 30) throw new ShopError("Son demasiados productos en una venta.");
  return [...merged].map(([productId, qty]) => ({ productId, qty }));
}

// Guarda las líneas de una venta y descuenta las existencias, dentro de la transacción de quien la llama.
// La comisión es la del producto para un barbero; lo que vende el dueño es todo de la barbería.
export async function insertSaleLines(
  tx: ShopTx,
  ctx: ShopContext,
  sale: {
    memberId: string;
    checkoutId: string | null;
    saleKey: string;
    day: string;
    paymentMethod: PaymentMethod;
    items: SaleItem[];
  },
): Promise<SoldLine[]> {
  if (sale.items.length === 0) return [];
  const [member] = await tx<{ role: string }[]>`
    select role from shop_members where id = ${sale.memberId}::uuid and shop_id = ${ctx.shopId}::uuid
  `;
  if (!member) throw new ShopError("Ese barbero no existe.");
  const lines: SoldLine[] = [];
  // En orden fijo, para que dos ventas al tiempo no se bloqueen entre sí. El barbero no puede bloquear la fila
  // (no tiene permiso de editar productos): la revisión de aquí da el mensaje claro, y el movimiento, que sí
  // bloquea y nunca deja las existencias en negativo, es el que manda si dos ventas llegan a la vez.
  for (const item of [...sale.items].sort((a, b) => a.productId.localeCompare(b.productId))) {
    const [product] = await tx<{ name: string; sale_price: number; cost_price: number; stock: number; commission_percent: number | null }[]>`
      select name, sale_price, cost_price, stock, commission_percent from products
      where id = ${item.productId}::uuid and shop_id = ${ctx.shopId}::uuid and kind = 'venta' and active and deleted_at is null
    `;
    if (!product) throw new ShopError("Ese producto ya no está disponible.");
    if (item.qty > product.stock) {
      throw new ShopError(`De ${product.name} solo quedan ${product.stock} ${product.stock === 1 ? "unidad" : "unidades"}.`);
    }
    const total = item.qty * product.sale_price;
    wholePesos(total, "El total de los productos");
    const percent = member.role === "owner" ? 0 : (product.commission_percent ?? 0);
    const commission = commissionAmount(total, percent);
    const [line] = await tx<{ id: string }[]>`
      insert into product_sales (
        shop_id, member_id, checkout_id, sale_key, business_date, product_id, product_name,
        qty, unit_price, unit_cost, total, commission_percent, commission_amount, currency, payment_method
      ) values (
        ${ctx.shopId}::uuid, ${sale.memberId}::uuid, ${sale.checkoutId}::uuid, ${sale.saleKey}::uuid, ${sale.day}::date,
        ${item.productId}::uuid, ${product.name}, ${item.qty}, ${product.sale_price}, ${product.cost_price}, ${total},
        ${percent}, ${commission}, ${ctx.currency}, ${sale.paymentMethod}
      )
      returning id
    `;
    await tx`
      insert into stock_movements (shop_id, product_id, kind, qty, member_id, sale_id)
      values (${ctx.shopId}::uuid, ${item.productId}::uuid, 'venta', ${-item.qty}, ${ctx.memberId}::uuid, ${line.id}::uuid)
    `;
    lines.push({ productName: product.name, qty: item.qty, total, commission });
  }
  return lines;
}

// Anula las líneas vivas de una venta (o las de un cobro) y devuelve las unidades al inventario.
export async function voidSaleLines(tx: ShopTx, ctx: ShopContext, where: { checkoutId?: string; saleKey?: string }, reason: string) {
  // Sin un cobro o una venta concretos no se anula nada.
  if (!where.checkoutId && !where.saleKey) return 0;
  const lines = await tx<{ id: string; product_id: string; qty: number }[]>`
    select id, product_id, qty from live_product_sales
    where shop_id = ${ctx.shopId}::uuid
      and (${where.checkoutId ?? null}::uuid is null or checkout_id = ${where.checkoutId ?? null}::uuid)
      and (${where.saleKey ?? null}::uuid is null or (sale_key = ${where.saleKey ?? null}::uuid and checkout_id is null))
    order by product_id
  `;
  if (lines.length === 0) return 0;
  const paid = await tx`select 1 from payout_product_items where sale_id = any(${tx.array(lines.map((l) => l.id))}::uuid[])`;
  if (paid.length) throw new ShopError("La comisión de esos productos ya se le pagó al barbero; no se puede anular.");
  for (const line of lines) {
    await tx`
      insert into product_sale_voids (sale_id, shop_id, reason, voided_by_member_id)
      values (${line.id}::uuid, ${ctx.shopId}::uuid, ${reason}, ${ctx.memberId}::uuid)
    `;
    await tx`
      insert into stock_movements (shop_id, product_id, kind, qty, reason, member_id, sale_id)
      values (${ctx.shopId}::uuid, ${line.product_id}::uuid, 'anulacion', ${line.qty}, ${reason}, ${ctx.memberId}::uuid, ${line.id}::uuid)
    `;
  }
  return lines.length;
}
