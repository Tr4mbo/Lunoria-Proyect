const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);

const demoUser = {
  id: "demo-admin",
  email: "admin@lunoria.demo"
};

const demoProfile = {
  id: demoUser.id,
  full_name: "Admin Lunoria",
  phone: "555 000 0000",
  role: "admin",
  created_at: now()
};

function uid(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function seedTables() {
  const customers = [
    { id: "customer-ana", full_name: "Ana Martinez", phone: "555 101 2020", email: "ana@example.com", notes: "Prefiere entrega por la tarde.", created_at: `${today()}T14:20:00.000Z` },
    { id: "customer-luis", full_name: "Luis Hernandez", phone: "555 303 4040", email: "luis@example.com", notes: "", created_at: `${today()}T15:05:00.000Z` },
    { id: "customer-maya", full_name: "Maya Flores", phone: "555 505 6060", email: "", notes: "Cliente frecuente.", created_at: `${today()}T16:25:00.000Z` }
  ];

  const products = [
    { id: "product-classic", name: "Rol clasico", description: "Rol de canela con glaseado de vainilla.", price: 45, is_active: true, image_url: "", created_at: `${today()}T09:00:00.000Z`, updated_at: now() },
    { id: "product-extra", name: "Extra glaseado", description: "Rol suave con doble cobertura.", price: 55, is_active: true, image_url: "", created_at: `${today()}T09:10:00.000Z`, updated_at: now() },
    { id: "product-box6", name: "Caja de 6", description: "Seis roles surtidos para compartir.", price: 255, is_active: true, image_url: "", created_at: `${today()}T09:20:00.000Z`, updated_at: now() },
    { id: "product-season", name: "Rol de temporada", description: "Producto temporal para pruebas.", price: 65, is_active: false, image_url: "", created_at: `${today()}T09:30:00.000Z`, updated_at: now() }
  ];

  const orders = [
    { id: "order-1001", customer_id: "customer-ana", status: "received", payment_status: "pending", total: 100, notes: "Sin nuez.", created_at: `${today()}T17:10:00.000Z`, updated_at: now() },
    { id: "order-1002", customer_id: "customer-luis", status: "cooking", payment_status: "pending", total: 255, notes: "", created_at: `${today()}T17:35:00.000Z`, updated_at: now() },
    { id: "order-1003", customer_id: "customer-maya", status: "sent", payment_status: "paid", total: 155, notes: "Llevar cambio.", created_at: `${today()}T18:00:00.000Z`, updated_at: now() },
    { id: "order-1004", customer_id: "customer-ana", status: "delivered", payment_status: "paid", total: 90, notes: "", created_at: `${today()}T13:00:00.000Z`, updated_at: now() }
  ];

  const order_items = [
    { id: "item-1", order_id: "order-1001", product_id: "product-classic", product_name: "Rol clasico", quantity: 1, unit_price: 45, subtotal: 45 },
    { id: "item-2", order_id: "order-1001", product_id: "product-extra", product_name: "Extra glaseado", quantity: 1, unit_price: 55, subtotal: 55 },
    { id: "item-3", order_id: "order-1002", product_id: "product-box6", product_name: "Caja de 6", quantity: 1, unit_price: 255, subtotal: 255 },
    { id: "item-4", order_id: "order-1003", product_id: "product-classic", product_name: "Rol clasico", quantity: 1, unit_price: 45, subtotal: 45 },
    { id: "item-5", order_id: "order-1003", product_id: "product-extra", product_name: "Extra glaseado", quantity: 2, unit_price: 55, subtotal: 110 },
    { id: "item-6", order_id: "order-1004", product_id: "product-classic", product_name: "Rol clasico", quantity: 2, unit_price: 45, subtotal: 90 }
  ];

  const payments = [
    { id: "payment-1", order_id: "order-1003", amount: 155, method: "terminal", status: "paid", reference: "TERM-103", created_at: `${today()}T18:08:00.000Z` },
    { id: "payment-2", order_id: "order-1004", amount: 90, method: "cash", status: "paid", reference: "", created_at: `${today()}T13:12:00.000Z` }
  ];

  return {
    profiles: [demoProfile],
    customers,
    products,
    orders,
    order_items,
    payments,
    order_status_history: [],
    price_history: []
  };
}

function matchFilter(row, expression) {
  return ([field, rule]) => {
    if (["select", "order", "limit"].includes(field)) return true;
    const value = row[field];
    if (String(rule).startsWith("eq.")) return String(value) === String(rule).slice(3);
    if (String(rule).startsWith("in.")) {
      const values = String(rule).slice(4, -1).split(",").map((item) => item.trim());
      return values.includes(String(value));
    }
    return true;
  };
}

export function createDemoSession() {
  return {
    session: {
      access_token: "demo-access-token",
      refresh_token: "demo-refresh-token",
      user: demoUser
    },
    user: demoUser,
    profile: demoProfile
  };
}

export function createDemoClient() {
  const tables = seedTables();

  return {
    config: { url: "demo://lunoria", anonKey: "demo" },
    session: createDemoSession().session,
    isConfigured: true,
    setSession(session) {
      this.session = session;
    },
    async signIn() {
      this.session = createDemoSession().session;
      return this.session;
    },
    async signOut() {
      this.session = null;
    },
    async refreshSession() {
      this.session = createDemoSession().session;
      return this.session;
    },
    async getUser() {
      return demoUser;
    },
    async select(table, query = {}) {
      let rows = [...(tables[table] || [])].filter((row) => Object.entries(query).every(matchFilter(row)));
      if (query.order) {
        const [field, direction] = String(query.order).split(".");
        rows.sort((a, b) => {
          const left = a[field] || "";
          const right = b[field] || "";
          return direction === "desc" ? String(right).localeCompare(String(left)) : String(left).localeCompare(String(right));
        });
      }
      if (query.limit) rows = rows.slice(0, Number(query.limit));
      return rows.map((row) => ({ ...row }));
    },
    async insert(table, body) {
      const rows = Array.isArray(body) ? body : [body];
      const inserted = rows.map((row) => {
        const next = {
          id: row.id || uid(table),
          ...row
        };
        if (!next.created_at && !["order_items"].includes(table)) next.created_at = now();
        if (["orders", "products"].includes(table) && !next.updated_at) next.updated_at = now();
        tables[table] = [...(tables[table] || []), next];
        return { ...next };
      });
      return inserted;
    },
    async update(table, filters, body) {
      const rows = tables[table] || [];
      const updated = [];
      tables[table] = rows.map((row) => {
        if (!Object.entries(filters).every(matchFilter(row))) return row;
        const next = { ...row, ...body };
        updated.push({ ...next });
        return next;
      });
      return updated;
    },
    async delete(table, filters) {
      const rows = tables[table] || [];
      const removed = [];
      tables[table] = rows.filter((row) => {
        const shouldRemove = Object.entries(filters).every(matchFilter(row));
        if (shouldRemove) removed.push({ ...row });
        return !shouldRemove;
      });
      return removed;
    }
  };
}

