const todayIsoDate = () => new Date().toISOString().slice(0, 10);
const asMoneyNumber = (value) => Number.parseFloat(value || 0) || 0;

export const ORDER_STATUSES = [
  { value: "received", label: "Recibida", next: "cooking" },
  { value: "cooking", label: "Cocinando", next: "sending" },
  { value: "sending", label: "En salida", next: "sent" },
  { value: "sent", label: "Enviada", next: "delivered" },
  { value: "delivered", label: "Entregada", next: null },
  { value: "cancelled", label: "Cancelada", next: null }
];

export const PAYMENT_STATUSES = [
  { value: "pending", label: "Pendiente" },
  { value: "paid", label: "Pagado" },
  { value: "cancelled", label: "Cancelado" }
];

export const PAYMENT_METHODS = [
  { value: "cash", label: "Efectivo" },
  { value: "terminal", label: "Terminal" }
];

export const statusLabel = (status) => ORDER_STATUSES.find((item) => item.value === status)?.label || status;
export const paymentStatusLabel = (status) => PAYMENT_STATUSES.find((item) => item.value === status)?.label || status;
export const paymentMethodLabel = (method) => PAYMENT_METHODS.find((item) => item.value === method)?.label || method;

export async function getAdminProfile(client, userId) {
  const rows = await client.select("profiles", {
    select: "id,full_name,phone,role,created_at",
    id: `eq.${userId}`,
    limit: 1
  });
  return Array.isArray(rows) ? rows[0] || null : null;
}

export async function loadDashboardData(client) {
  const [customers, products, orders, payments] = await Promise.all([
    client.select("customers", { select: "*", order: "created_at.desc" }),
    client.select("products", { select: "*", order: "created_at.desc" }),
    client.select("orders", { select: "*", order: "created_at.desc" }),
    client.select("payments", { select: "*", order: "created_at.desc" })
  ]);

  const orderIds = (orders || []).map((order) => order.id);
  const orderItems = orderIds.length
    ? await client.select("order_items", {
        select: "*",
        order_id: `in.(${orderIds.join(",")})`
      })
    : [];

  return normalizeData({ customers, products, orders, orderItems, payments });
}

export function normalizeData({ customers = [], products = [], orders = [], orderItems = [], payments = [] }) {
  const customersById = new Map(customers.map((customer) => [customer.id, customer]));
  const itemsByOrderId = new Map();
  const paymentsByOrderId = new Map();

  orderItems.forEach((item) => {
    const list = itemsByOrderId.get(item.order_id) || [];
    list.push(item);
    itemsByOrderId.set(item.order_id, list);
  });

  payments.forEach((payment) => {
    const list = paymentsByOrderId.get(payment.order_id) || [];
    list.push(payment);
    paymentsByOrderId.set(payment.order_id, list);
  });

  const enrichedOrders = orders.map((order) => {
    const items = itemsByOrderId.get(order.id) || [];
    const orderPayments = paymentsByOrderId.get(order.id) || [];
    const paidAmount = orderPayments
      .filter((payment) => payment.status === "paid")
      .reduce((sum, payment) => sum + asMoneyNumber(payment.amount), 0);
    return {
      ...order,
      customer: customersById.get(order.customer_id) || null,
      items,
      payments: orderPayments,
      paidAmount
    };
  });

  return {
    customers,
    products,
    orders: enrichedOrders,
    orderItems,
    payments,
    customersById
  };
}

export function calculateDashboardMetrics(data) {
  const today = todayIsoDate();
  const todayOrders = data.orders.filter((order) => String(order.created_at || "").slice(0, 10) === today);
  const effectiveOrders = todayOrders.filter((order) => order.status !== "cancelled");
  const paidOrders = effectiveOrders.filter((order) => order.payment_status === "paid");

  const productSales = new Map();
  effectiveOrders.forEach((order) => {
    order.items.forEach((item) => {
      const current = productSales.get(item.product_name) || { name: item.product_name, quantity: 0, total: 0 };
      current.quantity += Number(item.quantity || 0);
      current.total += asMoneyNumber(item.subtotal);
      productSales.set(item.product_name, current);
    });
  });

  const byStatus = ORDER_STATUSES.reduce((acc, item) => {
    acc[item.value] = data.orders.filter((order) => order.status === item.value).length;
    return acc;
  }, {});

  return {
    today,
    todaySales: paidOrders.reduce((sum, order) => sum + asMoneyNumber(order.total), 0),
    pendingOrders: data.orders.filter((order) => ["received", "cooking", "sending", "sent"].includes(order.status)).length,
    pendingPayments: data.orders.filter((order) => order.payment_status === "pending" && order.status !== "cancelled").length,
    inProgress: data.orders.filter((order) => ["cooking", "sending"].includes(order.status)).length,
    byStatus,
    productSales: Array.from(productSales.values()).sort((a, b) => b.total - a.total)
  };
}

export async function createCustomer(client, payload) {
  const rows = await client.insert("customers", {
    full_name: payload.full_name.trim(),
    phone: payload.phone.trim() || null,
    email: payload.email.trim() || null,
    notes: payload.notes.trim() || null
  });
  return rows?.[0] || null;
}

export async function updateCustomer(client, id, payload) {
  const rows = await client.update(
    "customers",
    { id: `eq.${id}` },
    {
      full_name: payload.full_name.trim(),
      phone: payload.phone.trim() || null,
      email: payload.email.trim() || null,
      notes: payload.notes.trim() || null
    }
  );
  return rows?.[0] || null;
}

export async function createProduct(client, payload) {
  const rows = await client.insert("products", {
    name: payload.name.trim(),
    description: payload.description.trim() || null,
    price: asMoneyNumber(payload.price),
    is_active: Boolean(payload.is_active),
    image_url: payload.image_url.trim() || null
  });
  return rows?.[0] || null;
}

export async function updateProduct(client, product, payload, userId) {
  const oldPrice = asMoneyNumber(product.price);
  const newPrice = asMoneyNumber(payload.price);
  const rows = await client.update(
    "products",
    { id: `eq.${product.id}` },
    {
      name: payload.name.trim(),
      description: payload.description.trim() || null,
      price: newPrice,
      is_active: Boolean(payload.is_active),
      image_url: payload.image_url.trim() || null
    }
  );

  if (oldPrice !== newPrice) {
    await client.insert("price_history", {
      product_id: product.id,
      old_price: oldPrice,
      new_price: newPrice,
      changed_by: userId
    });
  }

  return rows?.[0] || null;
}

export async function createOrder(client, payload) {
  const items = payload.items
    .filter((item) => item.product_id && Number(item.quantity) > 0)
    .map((item) => ({
      product_id: item.product_id,
      product_name: item.product_name,
      quantity: Number(item.quantity),
      unit_price: asMoneyNumber(item.unit_price),
      subtotal: Number(item.quantity) * asMoneyNumber(item.unit_price)
    }));

  if (!items.length) throw new Error("Agrega al menos un producto al pedido.");

  const total = items.reduce((sum, item) => sum + item.subtotal, 0);
  const orders = await client.insert("orders", {
    customer_id: payload.customer_id,
    status: "received",
    payment_status: "pending",
    total,
    notes: payload.notes.trim() || null
  });
  const order = orders?.[0];
  if (!order?.id) throw new Error("No se pudo crear el pedido.");

  try {
    await client.insert(
      "order_items",
      items.map((item) => ({
        ...item,
        order_id: order.id
      }))
    );
  } catch (error) {
    await client.delete("orders", { id: `eq.${order.id}` });
    throw error;
  }

  return order;
}

export async function changeOrderStatus(client, order, nextStatus, userId) {
  if (!nextStatus || nextStatus === order.status) return order;
  const rows = await client.update(
    "orders",
    { id: `eq.${order.id}` },
    {
      status: nextStatus,
      updated_at: new Date().toISOString()
    }
  );
  await client.insert("order_status_history", {
    order_id: order.id,
    old_status: order.status,
    new_status: nextStatus,
    changed_by: userId
  });
  return rows?.[0] || null;
}

export async function registerPayment(client, order, payload) {
  const amount = asMoneyNumber(payload.amount);
  if (amount <= 0) throw new Error("El monto del pago debe ser mayor a cero.");
  const rows = await client.insert("payments", {
    order_id: order.id,
    amount,
    method: payload.method,
    status: payload.status,
    reference: payload.reference.trim() || null
  });

  const alreadyPaid = asMoneyNumber(order.paidAmount);
  const totalPaid = alreadyPaid + (payload.status === "paid" ? amount : 0);
  if (payload.status === "paid" && totalPaid >= asMoneyNumber(order.total)) {
    await client.update(
      "orders",
      { id: `eq.${order.id}` },
      {
        payment_status: "paid",
        updated_at: new Date().toISOString()
      }
    );
  }

  return rows?.[0] || null;
}
