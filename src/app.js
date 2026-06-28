import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  clearStoredConfig,
  clearStoredSession,
  loadStoredConfig,
  loadStoredSession,
  saveStoredConfig,
  SupabaseRestClient
} from "./supabaseClient.js";
import { createDemoClient, createDemoSession } from "./demoClient.js";
import {
  calculateDashboardMetrics,
  changeOrderStatus,
  createCustomer,
  createOrder,
  createProduct,
  getAdminProfile,
  loadDashboardData,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  paymentMethodLabel,
  paymentStatusLabel,
  registerPayment,
  statusLabel,
  updateCustomer,
  updateProduct
} from "./data.js";

const h = React.createElement;
const currency = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const dateTime = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

const navItems = [
  { id: "home", label: "Inicio", icon: "⌂" },
  { id: "orders", label: "Pedidos", icon: "▤" },
  { id: "products", label: "Productos", icon: "□" },
  { id: "customers", label: "Clientes", icon: "◇" },
  { id: "payments", label: "Pagos", icon: "$" },
  { id: "sales", label: "Ventas", icon: "↗" },
  { id: "settings", label: "Ajustes", icon: "⚙" }
];

function cls(...values) {
  return values.filter(Boolean).join(" ");
}

function fmtMoney(value) {
  return currency.format(Number(value || 0));
}

function fmtDate(value) {
  if (!value) return "Sin fecha";
  try {
    return dateTime.format(new Date(value));
  } catch {
    return value;
  }
}

function IconButton({ title, children, onClick, kind = "ghost", disabled = false }) {
  return h(
    "button",
    { className: cls("icon-button", `button-${kind}`), title, "aria-label": title, onClick, disabled },
    children
  );
}

function Button({ children, onClick, type = "button", kind = "primary", disabled = false, className = "" }) {
  return h(
    "button",
    { type, onClick, disabled, className: cls("button", `button-${kind}`, className) },
    children
  );
}

function Field({ label, children, hint }) {
  return h("label", { className: "field" }, h("span", null, label), children, hint ? h("small", null, hint) : null);
}

function TextInput({ value, onChange, placeholder = "", type = "text", required = false, autoComplete, min, step }) {
  return h("input", {
    value,
    placeholder,
    type,
    required,
    autoComplete,
    min,
    step,
    onChange: (event) => onChange(event.target.value)
  });
}

function TextArea({ value, onChange, placeholder = "" }) {
  return h("textarea", {
    value,
    placeholder,
    rows: 3,
    onChange: (event) => onChange(event.target.value)
  });
}

function Select({ value, onChange, children }) {
  return h("select", { value, onChange: (event) => onChange(event.target.value) }, children);
}

function Toggle({ checked, onChange, label }) {
  return h(
    "label",
    { className: "toggle" },
    h("input", { type: "checkbox", checked, onChange: (event) => onChange(event.target.checked) }),
    h("span", null),
    h("strong", null, label)
  );
}

function EmptyState({ title, text, action }) {
  return h("div", { className: "empty-state" }, h("h3", null, title), h("p", null, text), action || null);
}

function Modal({ title, children, onClose }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return h(
    "div",
    { className: "modal-backdrop", role: "presentation" },
    h(
      "section",
      { className: "modal", role: "dialog", "aria-modal": "true", "aria-label": title },
      h("header", { className: "modal-header" }, h("h2", null, title), h(IconButton, { title: "Cerrar", onClick: onClose }, "×")),
      children
    )
  );
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const id = window.setTimeout(onClose, 4200);
    return () => window.clearTimeout(id);
  }, [toast, onClose]);
  if (!toast) return null;
  return h("div", { className: cls("toast", toast.type === "error" && "toast-error") }, toast.message);
}

function ConfigGate({ initialConfig, onSave }) {
  const [url, setUrl] = useState(initialConfig.url || "");
  const [anonKey, setAnonKey] = useState(initialConfig.anonKey || "");

  function submit(event) {
    event.preventDefault();
    onSave(saveStoredConfig({ url, anonKey }));
  }

  return h(
    "main",
    { className: "auth-shell" },
    h(
      "section",
      { className: "auth-panel" },
      h("div", { className: "brand-mark" }, "L"),
      h("h1", null, "Conectar Lunoria"),
      h("p", null, "Configura la URL y anon key de Supabase para activar el dashboard administrativo."),
      h(
        "form",
        { onSubmit: submit, className: "form-stack" },
        h(Field, { label: "Supabase URL" }, h(TextInput, { value: url, onChange: setUrl, placeholder: "https://xxxx.supabase.co", required: true })),
        h(
          Field,
          { label: "Anon key", hint: "Usa la anon public key. Nunca pegues service_role aqui." },
          h(TextInput, { value: anonKey, onChange: setAnonKey, placeholder: "eyJhbGciOi...", required: true })
        ),
        h(Button, { type: "submit" }, "Guardar configuracion")
      )
    )
  );
}

function LoginScreen({ client, onLogin, onConfigReset }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const session = await client.signIn(email, password);
      const user = session.user || (await client.getUser());
      const profile = await getAdminProfile(client, user.id);
      if (!profile || profile.role !== "admin") {
        await client.signOut();
        throw new Error("Tu usuario no tiene rol admin en profiles.");
      }
      onLogin({ session, user, profile });
    } catch (err) {
      setError(err.message || "No se pudo iniciar sesion.");
    } finally {
      setLoading(false);
    }
  }

  return h(
    "main",
    { className: "auth-shell" },
    h(
      "section",
      { className: "auth-panel" },
      h("div", { className: "brand-mark" }, "L"),
      h("h1", null, "Lunoria Admin"),
      h("p", null, "Acceso privado para operar pedidos, pagos y ventas desde iPad."),
      h(
        "form",
        { onSubmit: submit, className: "form-stack" },
        h(Field, { label: "Correo admin" }, h(TextInput, { value: email, onChange: setEmail, type: "email", autoComplete: "email", required: true })),
        h(Field, { label: "Contraseña" }, h(TextInput, { value: password, onChange: setPassword, type: "password", autoComplete: "current-password", required: true })),
        error ? h("div", { className: "error-box" }, error) : null,
        h(Button, { type: "submit", disabled: loading }, loading ? "Entrando..." : "Entrar")
      ),
      h(Button, { kind: "ghost", onClick: onConfigReset }, "Cambiar Supabase")
    )
  );
}

function AppShell({ view, setView, profile, children, onRefresh, refreshing }) {
  return h(
    "div",
    { className: "app-shell" },
    h(
      "aside",
      { className: "sidebar" },
      h("div", { className: "sidebar-brand" }, h("div", { className: "brand-mark small" }, "L"), h("div", null, h("strong", null, "Lunoria"), h("span", null, "Dashboard"))),
      h(
        "nav",
        { className: "nav-list", "aria-label": "Navegacion principal" },
        navItems.map((item) =>
          h(
            "button",
            {
              key: item.id,
              className: cls("nav-item", view === item.id && "active"),
              onClick: () => setView(item.id),
              title: item.label
            },
            h("span", { className: "nav-icon" }, item.icon),
            h("span", null, item.label)
          )
        )
      )
    ),
    h(
      "div",
      { className: "workspace" },
      h(
        "header",
        { className: "topbar" },
        h("div", null, h("span", { className: "eyebrow" }, "Operacion"), h("h1", null, navItems.find((item) => item.id === view)?.label || "Dashboard")),
        h(
          "div",
          { className: "topbar-actions" },
          h("span", { className: "user-pill" }, profile?.full_name || "Admin"),
          h(Button, { kind: "secondary", onClick: onRefresh, disabled: refreshing }, refreshing ? "Actualizando..." : "Actualizar")
        )
      ),
      children
    )
  );
}

function HomeView({ data, metrics, setView }) {
  const activeOrders = data.orders.filter((order) => ["received", "cooking", "sending", "sent"].includes(order.status)).slice(0, 6);
  return h(
    "main",
    { className: "content-grid" },
    h(
      "section",
      { className: "metric-grid" },
      h(MetricCard, { label: "Ventas de hoy", value: fmtMoney(metrics.todaySales), tone: "gold" }),
      h(MetricCard, { label: "Pedidos activos", value: metrics.pendingOrders, tone: "blue" }),
      h(MetricCard, { label: "Pagos pendientes", value: metrics.pendingPayments, tone: "red" }),
      h(MetricCard, { label: "En proceso", value: metrics.inProgress, tone: "green" })
    ),
    h(
      "section",
      { className: "panel wide" },
      h(
        "div",
        { className: "panel-header" },
        h("div", null, h("h2", null, "Pedidos activos"), h("p", null, "Estados operativos del dia")),
        h(Button, { kind: "secondary", onClick: () => setView("orders") }, "Ver pedidos")
      ),
      activeOrders.length
        ? h("div", { className: "order-strip" }, activeOrders.map((order) => h(OrderMiniCard, { key: order.id, order })))
        : h(EmptyState, { title: "Sin pedidos activos", text: "Cuando entren pedidos apareceran aqui." })
    ),
    h(
      "section",
      { className: "panel" },
      h("div", { className: "panel-header" }, h("div", null, h("h2", null, "Estados"), h("p", null, "Volumen actual"))),
      h(
        "div",
        { className: "status-list" },
        ORDER_STATUSES.map((status) =>
          h("div", { key: status.value, className: "status-row" }, h("span", null, status.label), h("strong", null, metrics.byStatus[status.value] || 0))
        )
      )
    ),
    h(
      "section",
      { className: "panel" },
      h("div", { className: "panel-header" }, h("div", null, h("h2", null, "Mas vendido"), h("p", null, "Productos del dia"))),
      metrics.productSales.length
        ? h(
            "div",
            { className: "product-sales-list" },
            metrics.productSales.slice(0, 5).map((item) =>
              h("div", { key: item.name, className: "status-row" }, h("span", null, `${item.name} × ${item.quantity}`), h("strong", null, fmtMoney(item.total)))
            )
          )
        : h(EmptyState, { title: "Sin ventas hoy", text: "El resumen se llenara con pedidos pagados." })
    )
  );
}

function MetricCard({ label, value, tone }) {
  return h("article", { className: cls("metric-card", `metric-${tone}`) }, h("span", null, label), h("strong", null, value));
}

function OrderMiniCard({ order }) {
  return h(
    "article",
    { className: "order-mini-card" },
    h("div", null, h("strong", null, order.customer?.full_name || "Cliente sin nombre"), h("span", null, fmtDate(order.created_at))),
    h("div", { className: "pill-row" }, h("span", { className: `pill status-${order.status}` }, statusLabel(order.status)), h("span", { className: `pill pay-${order.payment_status}` }, paymentStatusLabel(order.payment_status))),
    h("strong", null, fmtMoney(order.total))
  );
}

function OrdersView({ data, onCreateOrder, onChangeStatus, onRegisterPayment }) {
  const [mode, setMode] = useState("kanban");
  const [modal, setModal] = useState(null);
  const activeStatuses = ORDER_STATUSES.filter((status) => status.value !== "cancelled");
  const grouped = activeStatuses.map((status) => ({
    ...status,
    orders: data.orders.filter((order) => order.status === status.value)
  }));

  return h(
    "main",
    { className: "view-stack" },
    h(
      "section",
      { className: "toolbar" },
      h("div", { className: "segmented" }, h("button", { className: mode === "kanban" ? "selected" : "", onClick: () => setMode("kanban") }, "Kanban"), h("button", { className: mode === "list" ? "selected" : "", onClick: () => setMode("list") }, "Lista")),
      h(Button, { onClick: () => setModal("order") }, "+ Pedido")
    ),
    mode === "kanban"
      ? h("section", { className: "kanban" }, grouped.map((group) => h(OrderColumn, { key: group.value, group, onChangeStatus, onPay: (order) => setModal({ type: "payment", order }) })))
      : h("section", { className: "panel" }, h(OrderTable, { orders: data.orders, onChangeStatus, onPay: (order) => setModal({ type: "payment", order }) })),
    modal === "order"
      ? h(OrderFormModal, {
          customers: data.customers,
          products: data.products,
          onClose: () => setModal(null),
          onSubmit: async (payload) => {
            await onCreateOrder(payload);
            setModal(null);
          }
        })
      : null,
    modal?.type === "payment"
      ? h(PaymentFormModal, {
          order: modal.order,
          onClose: () => setModal(null),
          onSubmit: async (payload) => {
            await onRegisterPayment(modal.order, payload);
            setModal(null);
          }
        })
      : null
  );
}

function OrderColumn({ group, onChangeStatus, onPay }) {
  return h(
    "section",
    { className: "kanban-column" },
    h("header", null, h("span", null, group.label), h("strong", null, group.orders.length)),
    group.orders.length
      ? group.orders.map((order) => h(OrderCard, { key: order.id, order, onChangeStatus, onPay }))
      : h("div", { className: "drop-empty" }, "Sin pedidos")
  );
}

function OrderCard({ order, onChangeStatus, onPay }) {
  const current = ORDER_STATUSES.find((status) => status.value === order.status);
  return h(
    "article",
    { className: "order-card" },
    h("header", null, h("strong", null, order.customer?.full_name || "Cliente sin nombre"), h("span", null, fmtMoney(order.total))),
    h("p", null, order.items.map((item) => `${item.quantity}× ${item.product_name}`).join(", ") || "Sin productos cargados"),
    order.notes ? h("small", null, order.notes) : null,
    h("div", { className: "pill-row" }, h("span", { className: `pill status-${order.status}` }, statusLabel(order.status)), h("span", { className: `pill pay-${order.payment_status}` }, paymentStatusLabel(order.payment_status))),
    h(
      "footer",
      null,
      current?.next ? h(Button, { kind: "secondary", onClick: () => onChangeStatus(order, current.next) }, `A ${statusLabel(current.next)}`) : null,
      order.status !== "cancelled" ? h(Button, { kind: "ghost", onClick: () => onChangeStatus(order, "cancelled") }, "Cancelar") : null,
      order.payment_status !== "paid" ? h(Button, { kind: "ghost", onClick: () => onPay(order) }, "Pago") : null
    )
  );
}

function OrderTable({ orders, onChangeStatus, onPay }) {
  if (!orders.length) return h(EmptyState, { title: "Sin pedidos", text: "Crea el primer pedido manual desde el iPad." });
  return h(
    "div",
    { className: "table-wrap" },
    h(
      "table",
      null,
      h("thead", null, h("tr", null, h("th", null, "Cliente"), h("th", null, "Estado"), h("th", null, "Pago"), h("th", null, "Total"), h("th", null, "Fecha"), h("th", null, ""))),
      h(
        "tbody",
        null,
        orders.map((order) => {
          const current = ORDER_STATUSES.find((status) => status.value === order.status);
          return h(
            "tr",
            { key: order.id },
            h("td", null, order.customer?.full_name || "Cliente sin nombre"),
            h("td", null, h("span", { className: `pill status-${order.status}` }, statusLabel(order.status))),
            h("td", null, h("span", { className: `pill pay-${order.payment_status}` }, paymentStatusLabel(order.payment_status))),
            h("td", null, fmtMoney(order.total)),
            h("td", null, fmtDate(order.created_at)),
            h(
              "td",
              { className: "row-actions" },
              current?.next ? h(Button, { kind: "secondary", onClick: () => onChangeStatus(order, current.next) }, statusLabel(current.next)) : null,
              order.payment_status !== "paid" ? h(Button, { kind: "ghost", onClick: () => onPay(order) }, "Pago") : null
            )
          );
        })
      )
    )
  );
}

function OrderFormModal({ customers, products, onSubmit, onClose }) {
  const activeProducts = products.filter((product) => product.is_active);
  const [customerId, setCustomerId] = useState(customers[0]?.id || "");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState([{ product_id: activeProducts[0]?.id || "", quantity: 1 }]);
  const [saving, setSaving] = useState(false);

  const hydratedItems = items.map((item) => {
    const product = activeProducts.find((entry) => entry.id === item.product_id);
    return {
      ...item,
      product_name: product?.name || "",
      unit_price: product?.price || 0,
      subtotal: Number(item.quantity || 0) * Number(product?.price || 0)
    };
  });
  const total = hydratedItems.reduce((sum, item) => sum + item.subtotal, 0);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSubmit({ customer_id: customerId, notes, items: hydratedItems });
    } finally {
      setSaving(false);
    }
  }

  return h(
    Modal,
    { title: "Nuevo pedido", onClose },
    h(
      "form",
      { className: "form-stack", onSubmit: submit },
      h(
        Field,
        { label: "Cliente" },
        h(
          Select,
          { value: customerId, onChange: setCustomerId },
          customers.map((customer) => h("option", { key: customer.id, value: customer.id }, customer.full_name))
        )
      ),
      h(
        "div",
        { className: "items-editor" },
        h("span", { className: "field-title" }, "Productos"),
        hydratedItems.map((item, index) =>
          h(
            "div",
            { className: "item-row", key: index },
            h(
              Select,
              {
                value: item.product_id,
                onChange: (value) =>
                  setItems((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, product_id: value } : entry)))
              },
              activeProducts.map((product) => h("option", { key: product.id, value: product.id }, `${product.name} · ${fmtMoney(product.price)}`))
            ),
            h(TextInput, {
              type: "number",
              min: "1",
              value: item.quantity,
              onChange: (value) => setItems((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, quantity: value } : entry)))
            }),
            h(IconButton, { title: "Quitar producto", onClick: () => setItems((current) => current.filter((_, entryIndex) => entryIndex !== index)) }, "−")
          )
        ),
        h(Button, { kind: "secondary", onClick: () => setItems((current) => [...current, { product_id: activeProducts[0]?.id || "", quantity: 1 }]) }, "+ Producto")
      ),
      h(Field, { label: "Notas" }, h(TextArea, { value: notes, onChange: setNotes })),
      h("div", { className: "total-line" }, h("span", null, "Total"), h("strong", null, fmtMoney(total))),
      h(Button, { type: "submit", disabled: saving || !customerId || !activeProducts.length }, saving ? "Creando..." : "Crear pedido")
    )
  );
}

function PaymentFormModal({ order, onSubmit, onClose }) {
  const balance = Math.max(0, Number(order.total || 0) - Number(order.paidAmount || 0));
  const [amount, setAmount] = useState(balance || order.total || "");
  const [method, setMethod] = useState("cash");
  const [status, setStatus] = useState("paid");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSubmit({ amount, method, status, reference });
    } finally {
      setSaving(false);
    }
  }

  return h(
    Modal,
    { title: "Registrar pago", onClose },
    h(
      "form",
      { className: "form-stack", onSubmit: submit },
      h("div", { className: "context-box" }, h("strong", null, order.customer?.full_name || "Cliente"), h("span", null, `Saldo sugerido: ${fmtMoney(balance)}`)),
      h(Field, { label: "Monto" }, h(TextInput, { value: amount, onChange: setAmount, type: "number", min: "0", step: "0.01", required: true })),
      h(
        Field,
        { label: "Metodo" },
        h(Select, { value: method, onChange: setMethod }, PAYMENT_METHODS.map((item) => h("option", { key: item.value, value: item.value }, item.label)))
      ),
      h(
        Field,
        { label: "Estado" },
        h(Select, { value: status, onChange: setStatus }, PAYMENT_STATUSES.map((item) => h("option", { key: item.value, value: item.value }, item.label)))
      ),
      h(Field, { label: "Referencia" }, h(TextInput, { value: reference, onChange: setReference, placeholder: "Folio terminal o nota" })),
      h(Button, { type: "submit", disabled: saving }, saving ? "Guardando..." : "Registrar pago")
    )
  );
}

function ProductsView({ data, onSaveProduct, userId }) {
  const [editing, setEditing] = useState(null);
  return h(
    "main",
    { className: "view-stack" },
    h("section", { className: "toolbar" }, h("div", null), h(Button, { onClick: () => setEditing({}) }, "+ Producto")),
    h(
      "section",
      { className: "cards-grid" },
      data.products.length
        ? data.products.map((product) => h(ProductCard, { key: product.id, product, onEdit: () => setEditing(product) }))
        : h(EmptyState, { title: "Sin productos", text: "Agrega los roles y productos vendibles." })
    ),
    editing
      ? h(ProductFormModal, {
          product: editing.id ? editing : null,
          onClose: () => setEditing(null),
          onSubmit: async (payload) => {
            await onSaveProduct(editing.id ? editing : null, payload, userId);
            setEditing(null);
          }
        })
      : null
  );
}

function ProductCard({ product, onEdit }) {
  return h(
    "article",
    { className: cls("product-card", !product.is_active && "muted") },
    product.image_url ? h("img", { src: product.image_url, alt: product.name }) : h("div", { className: "product-fallback" }, product.name?.slice(0, 1) || "L"),
    h("div", null, h("h3", null, product.name), h("p", null, product.description || "Sin descripcion")),
    h("footer", null, h("strong", null, fmtMoney(product.price)), h("span", { className: cls("pill", product.is_active ? "pay-paid" : "pay-cancelled") }, product.is_active ? "Activo" : "Inactivo"), h(Button, { kind: "secondary", onClick: onEdit }, "Editar"))
  );
}

function ProductFormModal({ product, onSubmit, onClose }) {
  const [name, setName] = useState(product?.name || "");
  const [description, setDescription] = useState(product?.description || "");
  const [price, setPrice] = useState(product?.price || "");
  const [isActive, setIsActive] = useState(product?.is_active ?? true);
  const [imageUrl, setImageUrl] = useState(product?.image_url || "");
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSubmit({ name, description, price, is_active: isActive, image_url: imageUrl });
    } finally {
      setSaving(false);
    }
  }

  return h(
    Modal,
    { title: product ? "Editar producto" : "Nuevo producto", onClose },
    h(
      "form",
      { className: "form-stack", onSubmit: submit },
      h(Field, { label: "Nombre" }, h(TextInput, { value: name, onChange: setName, required: true })),
      h(Field, { label: "Descripcion" }, h(TextArea, { value: description, onChange: setDescription })),
      h(Field, { label: "Precio" }, h(TextInput, { value: price, onChange: setPrice, type: "number", min: "0", step: "0.01", required: true })),
      h(Field, { label: "Imagen URL" }, h(TextInput, { value: imageUrl, onChange: setImageUrl, placeholder: "https://..." })),
      h(Toggle, { checked: isActive, onChange: setIsActive, label: "Producto activo" }),
      h(Button, { type: "submit", disabled: saving }, saving ? "Guardando..." : "Guardar producto")
    )
  );
}

function CustomersView({ data, onSaveCustomer }) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const filtered = data.customers.filter((customer) => {
    const haystack = `${customer.full_name || ""} ${customer.phone || ""} ${customer.email || ""}`.toLowerCase();
    return haystack.includes(query.toLowerCase());
  });

  return h(
    "main",
    { className: "view-stack" },
    h(
      "section",
      { className: "toolbar" },
      h("input", { className: "search-input", value: query, placeholder: "Buscar cliente", onChange: (event) => setQuery(event.target.value) }),
      h(Button, { onClick: () => setEditing({}) }, "+ Cliente")
    ),
    h(
      "section",
      { className: "panel" },
      filtered.length
        ? h(
            "div",
            { className: "table-wrap" },
            h(
              "table",
              null,
              h("thead", null, h("tr", null, h("th", null, "Cliente"), h("th", null, "Telefono"), h("th", null, "Correo"), h("th", null, "Pedidos"), h("th", null, ""))),
              h(
                "tbody",
                null,
                filtered.map((customer) =>
                  h(
                    "tr",
                    { key: customer.id },
                    h("td", null, h("strong", null, customer.full_name), customer.notes ? h("small", null, customer.notes) : null),
                    h("td", null, customer.phone || "Sin telefono"),
                    h("td", null, customer.email || "Sin correo"),
                    h("td", null, data.orders.filter((order) => order.customer_id === customer.id).length),
                    h("td", null, h(Button, { kind: "secondary", onClick: () => setEditing(customer) }, "Editar"))
                  )
                )
              )
            )
          )
        : h(EmptyState, { title: "Sin clientes", text: "Registra clientes para crear pedidos manuales." })
    ),
    editing
      ? h(CustomerFormModal, {
          customer: editing.id ? editing : null,
          onClose: () => setEditing(null),
          onSubmit: async (payload) => {
            await onSaveCustomer(editing.id ? editing : null, payload);
            setEditing(null);
          }
        })
      : null
  );
}

function CustomerFormModal({ customer, onSubmit, onClose }) {
  const [fullName, setFullName] = useState(customer?.full_name || "");
  const [phone, setPhone] = useState(customer?.phone || "");
  const [email, setEmail] = useState(customer?.email || "");
  const [notes, setNotes] = useState(customer?.notes || "");
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSubmit({ full_name: fullName, phone, email, notes });
    } finally {
      setSaving(false);
    }
  }

  return h(
    Modal,
    { title: customer ? "Editar cliente" : "Nuevo cliente", onClose },
    h(
      "form",
      { className: "form-stack", onSubmit: submit },
      h(Field, { label: "Nombre completo" }, h(TextInput, { value: fullName, onChange: setFullName, required: true })),
      h(Field, { label: "Telefono" }, h(TextInput, { value: phone, onChange: setPhone, type: "tel" })),
      h(Field, { label: "Correo" }, h(TextInput, { value: email, onChange: setEmail, type: "email" })),
      h(Field, { label: "Notas internas" }, h(TextArea, { value: notes, onChange: setNotes })),
      h(Button, { type: "submit", disabled: saving }, saving ? "Guardando..." : "Guardar cliente")
    )
  );
}

function PaymentsView({ data, onRegisterPayment }) {
  const [selectedOrder, setSelectedOrder] = useState(null);
  const pendingOrders = data.orders.filter((order) => order.payment_status !== "paid" && order.status !== "cancelled");
  return h(
    "main",
    { className: "content-grid" },
    h(
      "section",
      { className: "panel" },
      h("div", { className: "panel-header" }, h("div", null, h("h2", null, "Pagos pendientes"), h("p", null, "Efectivo o terminal"))),
      pendingOrders.length
        ? h(
            "div",
            { className: "payment-list" },
            pendingOrders.map((order) =>
              h(
                "article",
                { className: "payment-row", key: order.id },
                h("div", null, h("strong", null, order.customer?.full_name || "Cliente"), h("span", null, `${fmtMoney(order.paidAmount)} de ${fmtMoney(order.total)}`)),
                h(Button, { kind: "secondary", onClick: () => setSelectedOrder(order) }, "Registrar")
              )
            )
          )
        : h(EmptyState, { title: "Pagos al dia", text: "No hay pedidos pendientes de pago." })
    ),
    h(
      "section",
      { className: "panel wide" },
      h("div", { className: "panel-header" }, h("div", null, h("h2", null, "Historial de pagos"), h("p", null, "Registros manuales"))),
      data.payments.length
        ? h(
            "div",
            { className: "table-wrap" },
            h(
              "table",
              null,
              h("thead", null, h("tr", null, h("th", null, "Fecha"), h("th", null, "Metodo"), h("th", null, "Estado"), h("th", null, "Monto"), h("th", null, "Referencia"))),
              h(
                "tbody",
                null,
                data.payments.map((payment) =>
                  h("tr", { key: payment.id }, h("td", null, fmtDate(payment.created_at)), h("td", null, paymentMethodLabel(payment.method)), h("td", null, paymentStatusLabel(payment.status)), h("td", null, fmtMoney(payment.amount)), h("td", null, payment.reference || "Sin referencia"))
                )
              )
            )
          )
        : h(EmptyState, { title: "Sin pagos", text: "Los pagos registrados apareceran aqui." })
    ),
    selectedOrder
      ? h(PaymentFormModal, {
          order: selectedOrder,
          onClose: () => setSelectedOrder(null),
          onSubmit: async (payload) => {
            await onRegisterPayment(selectedOrder, payload);
            setSelectedOrder(null);
          }
        })
      : null
  );
}

function SalesView({ data, metrics }) {
  const recentPaid = data.orders.filter((order) => order.payment_status === "paid" && order.status !== "cancelled").slice(0, 20);
  return h(
    "main",
    { className: "content-grid" },
    h("section", { className: "metric-grid" }, h(MetricCard, { label: "Ventas de hoy", value: fmtMoney(metrics.todaySales), tone: "gold" }), h(MetricCard, { label: "Pedidos pagados", value: recentPaid.length, tone: "green" })),
    h(
      "section",
      { className: "panel" },
      h("div", { className: "panel-header" }, h("div", null, h("h2", null, "Por producto"), h("p", null, "Resumen del dia"))),
      metrics.productSales.length
        ? h(
            "div",
            { className: "table-wrap" },
            h(
              "table",
              null,
              h("thead", null, h("tr", null, h("th", null, "Producto"), h("th", null, "Cantidad"), h("th", null, "Total"))),
              h(
                "tbody",
                null,
                metrics.productSales.map((item) => h("tr", { key: item.name }, h("td", null, item.name), h("td", null, item.quantity), h("td", null, fmtMoney(item.total))))
              )
            )
          )
        : h(EmptyState, { title: "Sin ventas hoy", text: "Cuando haya pedidos pagados se calculara el resumen." })
    ),
    h(
      "section",
      { className: "panel wide" },
      h("div", { className: "panel-header" }, h("div", null, h("h2", null, "Pedidos pagados"), h("p", null, "Ultimos movimientos"))),
      recentPaid.length ? h(OrderTable, { orders: recentPaid, onChangeStatus: () => {}, onPay: () => {} }) : h(EmptyState, { title: "Sin pedidos pagados", text: "Aun no hay ventas efectivas." })
    )
  );
}

function SettingsView({ profile, config, onLogout, onResetConfig }) {
  return h(
    "main",
    { className: "content-grid" },
    h(
      "section",
      { className: "panel" },
      h("div", { className: "panel-header" }, h("div", null, h("h2", null, "Usuario actual"), h("p", null, "Sesion admin"))),
      h("div", { className: "detail-list" }, h("span", null, "Nombre"), h("strong", null, profile?.full_name || "Admin"), h("span", null, "Rol"), h("strong", null, profile?.role || "admin"), h("span", null, "Telefono"), h("strong", null, profile?.phone || "Sin telefono"))
    ),
    h(
      "section",
      { className: "panel" },
      h("div", { className: "panel-header" }, h("div", null, h("h2", null, "Supabase"), h("p", null, "Configuracion local"))),
      h("div", { className: "detail-list" }, h("span", null, "URL"), h("strong", null, config.url || "No configurada"), h("span", null, "Anon key"), h("strong", null, config.anonKey ? "Guardada localmente" : "No configurada")),
      h("div", { className: "button-row" }, h(Button, { kind: "secondary", onClick: onLogout }, "Cerrar sesion"), h(Button, { kind: "ghost", onClick: onResetConfig }, "Cambiar conexion"))
    )
  );
}

function DashboardApp() {
  const [demoMode] = useState(() => new URLSearchParams(window.location.search).get("demo") === "1");
  const [config, setConfig] = useState(() => (demoMode ? { url: "demo://lunoria", anonKey: "demo" } : loadStoredConfig()));
  const [client, setClient] = useState(() => (demoMode ? createDemoClient() : new SupabaseRestClient(loadStoredConfig(), loadStoredSession())));
  const [sessionState, setSessionState] = useState(() =>
    demoMode ? createDemoSession() : { session: loadStoredSession(), user: loadStoredSession()?.user || null, profile: null }
  );
  const [view, setView] = useState("home");
  const [data, setData] = useState({ customers: [], products: [], orders: [], orderItems: [], payments: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState(null);

  const metrics = useMemo(() => calculateDashboardMetrics(data), [data]);

  function notify(message, type = "success") {
    setToast({ message, type });
  }

  async function bootstrap() {
    if (!client.isConfigured || !client.session?.access_token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      let user = client.session.user || (await client.getUser());
      if (!user?.id) {
        await client.refreshSession();
        user = client.session.user || (await client.getUser());
      }
      const profile = await getAdminProfile(client, user.id);
      if (!profile || profile.role !== "admin") throw new Error("La sesion actual no tiene rol admin.");
      setSessionState({ session: client.session, user, profile });
      const loaded = await loadDashboardData(client);
      setData(loaded);
    } catch (error) {
      clearStoredSession();
      client.session = null;
      setSessionState({ session: null, user: null, profile: null });
      notify(error.message || "Vuelve a iniciar sesion.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    bootstrap();
  }, [client]);

  useEffect(() => {
    const shouldRegisterServiceWorker = import.meta.env?.PROD === true;
    if (shouldRegisterServiceWorker && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  async function refreshData() {
    if (!client.session?.access_token) return;
    setRefreshing(true);
    try {
      setData(await loadDashboardData(client));
    } catch (error) {
      notify(error.message || "No se pudo actualizar.", "error");
    } finally {
      setRefreshing(false);
    }
  }

  function handleConfigSave(nextConfig) {
    if (demoMode) return;
    const nextClient = new SupabaseRestClient(nextConfig, loadStoredSession());
    setConfig(nextConfig);
    setClient(nextClient);
  }

  async function handleLogin(nextState) {
    setSessionState(nextState);
    setData(await loadDashboardData(client));
  }

  async function runAction(action, success) {
    try {
      await action();
      await refreshData();
      notify(success);
    } catch (error) {
      notify(error.message || "No se pudo completar la accion.", "error");
    }
  }

  if (!config.url || !config.anonKey) {
    return h(React.Fragment, null, h(ConfigGate, { initialConfig: config, onSave: handleConfigSave }), h(Toast, { toast, onClose: () => setToast(null) }));
  }

  if (loading) {
    return h("main", { className: "loading-screen" }, h("div", { className: "brand-mark" }, "L"), h("p", null, "Cargando dashboard..."));
  }

  if (!sessionState.session?.access_token) {
    return h(
      React.Fragment,
      null,
      h(LoginScreen, {
        client,
        onLogin: handleLogin,
        onConfigReset: () => {
          clearStoredConfig();
          clearStoredSession();
          setConfig({ url: "", anonKey: "" });
        }
      }),
      h(Toast, { toast, onClose: () => setToast(null) })
    );
  }

  return h(
    React.Fragment,
    null,
    h(
      AppShell,
      { view, setView, profile: sessionState.profile, onRefresh: refreshData, refreshing },
      view === "home" ? h(HomeView, { data, metrics, setView }) : null,
      view === "orders"
        ? h(OrdersView, {
            data,
            onCreateOrder: (payload) => runAction(() => createOrder(client, payload), "Pedido creado."),
            onChangeStatus: (order, nextStatus) => runAction(() => changeOrderStatus(client, order, nextStatus, sessionState.user.id), "Estado actualizado."),
            onRegisterPayment: (order, payload) => runAction(() => registerPayment(client, order, payload), "Pago registrado.")
          })
        : null,
      view === "products"
        ? h(ProductsView, {
            data,
            userId: sessionState.user.id,
            onSaveProduct: (product, payload, userId) =>
              runAction(() => (product ? updateProduct(client, product, payload, userId) : createProduct(client, payload)), "Producto guardado.")
          })
        : null,
      view === "customers"
        ? h(CustomersView, {
            data,
            onSaveCustomer: (customer, payload) => runAction(() => (customer ? updateCustomer(client, customer.id, payload) : createCustomer(client, payload)), "Cliente guardado.")
          })
        : null,
      view === "payments" ? h(PaymentsView, { data, onRegisterPayment: (order, payload) => runAction(() => registerPayment(client, order, payload), "Pago registrado.") }) : null,
      view === "sales" ? h(SalesView, { data, metrics }) : null,
      view === "settings"
        ? h(SettingsView, {
            profile: sessionState.profile,
            config,
            onLogout: async () => {
              await client.signOut();
              setSessionState(demoMode ? createDemoSession() : { session: null, user: null, profile: null });
              notify("Sesion cerrada.");
            },
            onResetConfig: () => {
              if (demoMode) {
                notify("El modo demo usa datos locales temporales.");
                return;
              }
              clearStoredConfig();
              clearStoredSession();
              setConfig({ url: "", anonKey: "" });
              setSessionState({ session: null, user: null, profile: null });
            }
          })
        : null
    ),
    h(Toast, { toast, onClose: () => setToast(null) })
  );
}

createRoot(document.getElementById("root")).render(h(DashboardApp));
