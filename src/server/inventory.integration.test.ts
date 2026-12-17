import assert from "node:assert/strict";
import test from "node:test";

process.env.PG_DATABASE = "barberad_test";

test("inventario: ventas que descuentan, anulaciones que devuelven, comisión por producto e insumos que son gasto", async () => {
  const { ensureLocalPostgres } = await import("./local-postgres.ts");
  const { adminUrl } = await import("./database-url.ts");
  const { migrate } = await import("./migrate.ts");
  await ensureLocalPostgres();
  await migrate("barberad_test", { fresh: true });

  const auth = await import("./auth.ts");
  const shop = await import("./shop.ts");
  const inventory = await import("./inventory.ts");
  const reports = await import("./reports.ts");
  const { shopToday } = await import("./agenda.ts");
  const { appDb } = await import("./db.ts");
  const postgres = (await import("postgres")).default;
  const admin = postgres(adminUrl("barberad_test"), { max: 1, onnotice: () => undefined });

  try {
    const owner = await auth.createOwnerAccount({ email: "d@i.local", password: "clave-segura", ownerName: "Ana", shopName: "Navaja" });
    const other = await auth.createOwnerAccount({ email: "o@i.local", password: "clave-segura", ownerName: "Otro", shopName: "Otra" });
    await auth.addBarberAccount(owner, { email: "c@i.local", password: "clave-segura", displayName: "Camilo", commissionPercent: 50 });
    const [row] = await appDb()<{ id: string }[]>`select user_id as id from app_find_user_by_email('c@i.local')`;
    const camilo = (await auth.contextForUser(row.id))!;
    const wax = { name: "Cera mate", brand: "Rolda", salePrice: 25000, costPrice: 15000, minStock: 2, commissionPercent: 10, stock: 5 };

    assert.deepEqual(await inventory.sellableProducts(owner), []);

    await assert.rejects(() => inventory.createProduct(camilo, wax), /Solo el dueño/);
    await assert.rejects(() => inventory.createProduct(owner, { ...wax, salePrice: -1 }), /entero de pesos/);
    const waxId = (await inventory.createProduct(owner, wax))!;
    const oilId = (await inventory.createProduct(owner, { ...wax, name: "Aceite de barba", salePrice: 30000, costPrice: 18000, commissionPercent: null, stock: 1 }))!;

    // El barbero ve lo que se puede vender, sin costos.
    const forBarber = await inventory.sellableProducts(camilo);
    assert.equal(forBarber.length, 2);
    assert.ok(forBarber.every((p) => !("costPrice" in p)));
    await assert.rejects(() => inventory.listProducts(camilo), /Solo el dueño/);
    assert.deepEqual(await inventory.sellableProducts(other), []);

    // Las existencias no se escriben directo.
    await assert.rejects(() => appDb()`update products set stock = 99 where id = ${waxId}::uuid`);

    // Cobro de corte con productos: descuenta, y la comisión es la del producto.
    await shop.createService(owner, { name: "Corte", durationMin: 30, listPrice: 20000 });
    const [service] = await shop.listServices(owner, true);
    const cutKey = crypto.randomUUID();
    const charge = () =>
      shop.completeCheckout(camilo, {
        serviceId: service.id, amount: 20000, reason: "", tip: 0, paymentMethod: "cash", clientKey: cutKey,
        products: [{ productId: waxId, qty: 2 }],
      });
    const receipt = await charge();
    assert.deepEqual(receipt.products, [{ productName: "Cera mate", qty: 2, total: 50000, commission: 5000 }]);
    const again = await charge();
    assert.equal(again.id, receipt.id, "reintentar no cobra ni descuenta dos veces");
    const stockOf = async (id: string) => (await inventory.listProducts(owner)).find((p) => p.id === id)!.stock;
    assert.equal(await stockOf(waxId), 3);

    // No se vende más de lo que hay, y si falla no se guarda nada.
    await assert.rejects(
      () => shop.sellProducts(camilo, { items: [{ productId: waxId, qty: 1 }, { productId: oilId, qty: 2 }], paymentMethod: "cash", clientKey: crypto.randomUUID() }),
      /solo quedan 1 unidad/,
    );
    assert.equal(await stockOf(waxId), 3);

    // Venta suelta por transferencia, a nombre del barbero que vende. El aceite no tiene comisión.
    const sale = await shop.sellProducts(camilo, { items: [{ productId: oilId, qty: 1 }], paymentMethod: "transfer", clientKey: crypto.randomUUID() });
    assert.deepEqual({ total: sale.total, commission: sale.commission }, { total: 30000, commission: 0 });
    assert.equal(await stockOf(oilId), 0);
    assert.equal((await inventory.sellableProducts(owner)).some((p) => p.id === oilId), false, "sin existencias no se ofrece");

    // Hoy suma los productos en efectivo aparte de la transferencia.
    const today = await shop.listToday(owner);
    assert.equal(today.byMethod.cash, 20000 + 50000);
    assert.equal(today.productSales, 80000);
    assert.equal(today.productCost, 2 * 15000 + 18000, "Hoy conoce el costo para calcular lo que le queda a la barbería");
    assert.equal(today.sales.length, 2);

    // Movimientos del dueño: entrada, uso en la silla y ajuste con motivo.
    await inventory.moveStock(owner, oilId, { kind: "entrada", qty: 4, reason: "", unitCost: 17000 });
    await inventory.moveStock(owner, waxId, { kind: "uso_interno", qty: 1, reason: "se usó en la silla" });
    await assert.rejects(() => inventory.moveStock(owner, waxId, { kind: "ajuste", qty: -1, reason: " " }), /motivo/);
    await assert.rejects(() => inventory.moveStock(owner, waxId, { kind: "uso_interno", qty: 10, reason: "x" }), /solo hay 2/);
    await assert.rejects(() => inventory.moveStock(camilo, waxId, { kind: "entrada", qty: 1, reason: "" }), /Solo el dueño/);
    assert.equal(await stockOf(oilId), 4);
    assert.equal((await inventory.listProducts(owner)).find((p) => p.id === oilId)!.costPrice, 17000);
    assert.equal(await stockOf(waxId), 2);
    assert.equal(await inventory.lowStockCount(owner), 1, "la cera quedó en su mínimo");

    // Reportes y panel: margen y comisión por productos.
    const day = await shopToday(owner);
    const report = await reports.shopReport(owner, day, day);
    assert.equal(report.totals.productSales, 80000);
    assert.equal(report.totals.productCost, 2 * 15000 + 18000);
    assert.equal(report.totals.productCommission, 5000);
    assert.equal(report.totals.shopProfit, 20000 - 10000 + 80000 - 48000 - 5000);
    assert.equal(report.byMethod.transfer, 30000);
    assert.equal(report.byMethod.cash, 20000 + 50000);
    assert.deepEqual(report.byProduct.map((p) => [p.name, p.units, p.margin]), [["Cera mate", 2, 50000 - 30000 - 5000], ["Aceite de barba", 1, 12000]]);
    const line = report.byBarber.find((b) => b.memberId === camilo.memberId)!;
    assert.equal(line.commission, 10000 + 5000, "Reportes suma la comisión de productos");
    assert.equal(report.byBarber.reduce((sum, b) => sum + b.shopShare, 0), report.totals.shopProfit);
    const panel = await reports.barberReport(camilo, camilo.memberId, day, day);
    assert.equal(panel.totals.commission, 10000 + 5000);
    assert.equal(panel.totals.productUnits, 3);
    assert.equal(panel.owed.commission, 15000);
    assert.equal(panel.byDay[0].commission, 15000);

    // Anular el corte anula sus productos y devuelve las unidades. La venta suelta se anula aparte.
    await assert.rejects(() => shop.voidProductSale(owner, cutKey, "x"), /anula el cobro del corte/);
    await shop.voidCheckout(owner, receipt.id, "se cobró mal");
    assert.equal(await stockOf(waxId), 4);
    await assert.rejects(() => shop.voidProductSale(camilo, sale.saleKey, "x"), /Solo el dueño/);
    await shop.voidProductSale(owner, sale.saleKey, "devolvió el aceite");
    await assert.rejects(() => shop.voidProductSale(owner, sale.saleKey, "otra vez"), /ya estaba anulada/);
    assert.equal(await stockOf(oilId), 5);
    assert.equal((await shop.listToday(owner)).productSales, 0);

    // Liquidación: la comisión por productos se paga una sola vez.
    const paidSale = await shop.sellProducts(camilo, { items: [{ productId: waxId, qty: 1 }], paymentMethod: "cash", clientKey: crypto.randomUUID() });
    assert.equal(paidSale.commission, 2500);
    const pending = (await reports.pendingPayouts(owner)).find((p) => p.memberId === camilo.memberId)!;
    assert.deepEqual({ cuts: pending.cuts, products: pending.products, commission: pending.commission }, { cuts: 0, products: 1, commission: 2500 });
    const payout = await reports.payBarber(owner, camilo.memberId);
    assert.equal(payout.total, 2500);
    await assert.rejects(() => shop.voidProductSale(owner, paidSale.saleKey, "x"), /ya se le pagó/);
    await assert.rejects(() => reports.payBarber(owner, camilo.memberId), /nada pendiente/);

    const charge2 = () =>
      shop.completeCheckout(camilo, { serviceId: service.id, amount: 20000, reason: "", tip: 0, paymentMethod: "cash", clientKey: crypto.randomUUID() });
    // La liquidación mezcla cortes y productos.
    await charge2();
    const mixed = (await reports.pendingPayouts(owner)).find((p) => p.memberId === camilo.memberId)!;
    assert.deepEqual({ cuts: mixed.cuts, commission: mixed.commission }, { cuts: 1, commission: 10000 });

    assert.equal((await shop.listToday(owner)).byMethod.cash, 20000 + 25000);

    // Dos ventas al mismo tiempo de la última unidad: solo una pasa.
    const lastId = (await inventory.createProduct(owner, { ...wax, name: "Polvo", stock: 1, commissionPercent: null }))!;
    const race = await Promise.allSettled(
      [owner, camilo].map((ctx) =>
        shop.sellProducts(ctx, { items: [{ productId: lastId, qty: 1 }], paymentMethod: "cash", clientKey: crypto.randomUUID() }),
      ),
    );
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(await stockOf(lastId), 0);

    // La clave de un cobro no sirve para una venta suelta.
    await assert.rejects(
      () => shop.sellProducts(camilo, { items: [{ productId: waxId, qty: 1 }], paymentMethod: "cash", clientKey: cutKey }),
      /Vuelve a empezarla/,
    );

    assert.equal((await inventory.listProducts(owner)).length, 3);

    // Insumos: se compran y se gastan, no se venden. Cada compra es un gasto del local.
    const expenses = await import("./expenses.ts");
    const razor = { name: "Cuchillas", brand: "", salePrice: 5000, costPrice: 1000, minStock: 5, commissionPercent: 20, stock: 10, kind: "insumo" as const };
    const razorId = (await inventory.createProduct(owner, razor))!;
    const supply = (await inventory.listProducts(owner)).find((p) => p.id === razorId)!;
    assert.equal(supply.kind, "insumo");
    assert.equal(supply.salePrice, 0, "un insumo no tiene precio de venta");
    assert.equal(supply.commissionPercent, null, "ni comisión");
    assert.ok(!(await inventory.sellableProducts(camilo)).some((p) => p.id === razorId), "no aparece para vender");
    await assert.rejects(
      () => shop.sellProducts(camilo, { items: [{ productId: razorId, qty: 1 }], paymentMethod: "cash", clientKey: crypto.randomUUID() }),
      /ya no está disponible/,
    );
    await assert.rejects(
      () => admin`
        insert into product_sales (shop_id, member_id, sale_key, business_date, product_id, product_name, qty, unit_price, unit_cost, total,
                                   commission_percent, commission_amount, currency, payment_method)
        values (${owner.shopId}::uuid, ${owner.memberId}::uuid, ${crypto.randomUUID()}::uuid, current_date, ${razorId}::uuid, 'Cuchillas', 1, 0, 0, 0, 0, 0, 'COP', 'cash')
      `,
      /product_not_for_sale/,
      "la base también rechaza vender un insumo",
    );
    await inventory.updateProduct(owner, razorId, { ...razor, salePrice: 9000, active: true });
    assert.equal((await inventory.listProducts(owner)).find((p) => p.id === razorId)!.salePrice, 0, "editar tampoco le pone precio");

    const purchases = async () => (await expenses.listOutflows(owner)).expenses.filter((e) => e.description.startsWith("Compra de Cuchillas"));
    assert.equal((await purchases()).length, 0, "las existencias iniciales no son un gasto");
    await inventory.moveStock(owner, razorId, { kind: "entrada", qty: 4, reason: "", unitCost: 1200 });
    const [purchase] = await purchases();
    assert.equal(purchase.amount, 4800, "4 unidades a $1.200");
    assert.equal(purchase.category, "insumos");
    await inventory.moveStock(owner, razorId, { kind: "uso_interno", qty: 2, reason: "afeitado" });
    await inventory.moveStock(owner, waxId, { kind: "entrada", qty: 1, reason: "", unitCost: 15000 });
    assert.equal((await purchases()).length, 1, "usarlo o comprar un producto de venta no es gasto");
    const hoy = await shopToday(owner);
    assert.equal((await reports.shopReport(owner, hoy, hoy)).totals.expenses, 4800, "la compra entra a los gastos del reporte");

    // Eliminar saca el producto pero conserva sus ventas; los movimientos no se borran.
    await inventory.deleteProduct(owner, oilId);
    assert.equal((await inventory.listProducts(owner)).length, 3, "quedan la cera, el último y las cuchillas");
    await assert.rejects(() => admin`delete from stock_movements`);
    await assert.rejects(() => admin`update product_sales set total = 0`);
  } finally {
    await admin.end();
  }
});
