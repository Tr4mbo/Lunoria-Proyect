# Lunoria Dashboard PWA

Dashboard administrativo para Lunoria, pensado como PWA privada para iPad en Safari y conectado a Supabase con Auth, RLS y PostgREST.

## Que incluye esta primera version

- Login admin con Supabase Auth.
- Proteccion de sesion y validacion de `profiles.role = admin`.
- Inicio con ventas del dia, pedidos activos, pagos pendientes y pedidos por estado.
- Pedidos: lista operativa, creacion manual, items historicos, cambio de estado y registro en `order_status_history`.
- Productos: alta/edicion, activar/desactivar y registro de cambios de precio en `price_history`.
- Clientes: alta/edicion, notas internas e historial basico.
- Pagos: efectivo/terminal, registro manual y actualizacion del `payment_status` del pedido.
- Ventas: resumen diario y ventas por producto.
- Configuracion local de Supabase sin exponer `service_role`.

## Configuracion

La app no guarda llaves secretas. Solo requiere:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Puedes cargarlas desde la pantalla de Configuracion inicial al abrir la app, o editarlas en:

```js
// src/config.js
export const SUPABASE_CONFIG = {
  url: "",
  anonKey: ""
};
```

Nunca pongas la `service_role key` en este frontend.

## Ejecutar localmente

Desde esta carpeta:

```powershell
npm run dev
```

Luego abre:

```text
http://localhost:5173
```

## Notas de seguridad

Esta version usa dependencias locales instaladas con versiones exactas:

- React
- React DOM
- Supabase JS
- Vite
- Vite React plugin

## Scripts

```powershell
npm run dev
npm run build
npm run preview
npm run audit
```
