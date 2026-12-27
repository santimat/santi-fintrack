# FinTrack

Aplicación web progresiva (**PWA**) de finanzas personales diseñada para llevar el control diario de **ingresos**, **gastos** (en un pago o en cuotas), **medios de pago**, **budgets** en pesos y dólares, **cotización del dólar en vivo** e **importación de transferencias vía CSV**.

---

## Funcionalidades principales

### 1. Inicio: Balance, Ingresos y Gastos (`/`)
- **Resumen financiero con período intercambiable (`Este mes` / `Histórico`):** balance neto, total de ingresos, total de gastos y estadísticas rápidas (**Top 3 gastos** y **Top 3 ingresos**).
- **Ingresos por etiqueta:** etiquetas libres y reutilizables (ej. *Trabajo*, *Freelance*, *Beca*) con vista de detalle dedicada (`/ingresos/[tag]`), historial mensual, edición y renombrado de etiquetas.
- **Gastos en un pago o en cuotas:**
  - Registro de gastos por categoría, con vinculación opcional a un **Budget**.
  - Modo **En cuotas** con atajos rápidos (`2x`, `3x`, `6x`, `9x`, `12x`, `18x`, `24x`), monto por cuota y **cálculo automático del total** (ej. *6 cuotas de $ 15.000 = $ 90.000*).
- **Medios de pago / cuentas reutilizables:**
  - Diferenciá de dónde entra o sale el dinero (*Mercado Pago*, *Efectivo*, *Transferencia / Banco*, *Tarjeta de débito*, *Tarjeta de crédito* o medios personalizados como *Ualá*, *Brubank*, *Galicia*, etc.).
  - Resumen y filtros interactivos **Por medio de pago** y filtro rápido **`En cuotas`**.
- **Historial unificado por mes y año** con edición y eliminación rápida.

### 2. Importador de transferencias CSV (`/importar`)
- Carga por **drag & drop** o selector de archivo `.csv` (extractos de **Mercado Pago**, bancos y transferencias).
- Detección automática de separador (`;`, `,`, tabulación), codificación (`UTF-8` / `ISO-8859-1`), fechas, montos en formato argentino y encabezados de resumen.
- **Mapeo manual de columnas** (una columna `+/−` o columnas separadas *Crédito / Débito*) en caso de extractos con formato distinto.
- **Vista previa editable fila por fila:** alternar *Ingreso / Gasto*, asignar etiquetas/categorías (con sugerencias automáticas, chips rápidos y etiquetado en lote), vincular budgets, editar notas y detectar **posibles duplicados** antes de importar.

### 3. Budgets: Aporte mensual y acumulado en ARS / USD (`/budgets` y `/budgets/[id]`)
- **Aporte mensual planificado (`ARS` o `USD`):** monto principal de cada budget para planificar cuánto destinás mes a mes (ej. *$ 20.000 / mes* para comprar dólares), con seguimiento automático de cumplimiento mensual y atajo de un toque al cargar el aporte.
- **Acumulado en pesos y dólares:** seguimiento del saldo reservado en ARS, dólares comprados, cotización pagada en cada compra y gráfico de **evolución del dólar pagado** (promedio ponderado, mínimo y máximo).
- **Metas opcionales** en ARS o USD con barra de progreso.
- **Límites de gasto por budget:** configurables directamente al crear o editar cada budget (`Mensual` o `Total`) con umbral de alerta preventiva (`70%`, `80%`, `90%`) + alerta al `100%`, visibles en Budgets, Inicio y en vivo al cargar un gasto.
- **Valuación estimada al Dólar Blue en vivo** y soporte de medio de pago también en movimientos propios del budget.

### 4. Dólar Blue y cotizaciones en vivo (`/dolar`)
- Cotización en vivo del **Dólar Blue** (compra, venta, spread y brecha vs. Oficial) consultada desde DolarAPI (`/api/dolar`).
- **Conversor rápido bidireccional ARS ↔ USD** con atajos y selección de cotización (*Venta*, *Compra*, *Promedio*).
- Referencias de **Oficial**, **MEP (Bolsa)**, **Cripto** y **Tarjeta**, más valuación automática de los dólares guardados en tus Budgets.

### 5. Autenticación, seguridad y PWA
- **Google OAuth** con Supabase SSR (`@supabase/ssr`), cookies seguras y protección de rutas mediante `src/proxy.ts`.
- **Row Level Security (RLS)** en todas las tablas de Postgres: cada usuario solo accede y modifica sus propios datos.
- **Diseño responsivo + PWA instalable:** sidebar en desktop, píldora de navegación flotante en mobile, `manifest.webmanifest` e íconos listos para instalar en iOS y Android.

---

## Stack tecnológico

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router, Server Actions, Turbopack) + React 19 + TypeScript
- **Estilos e íconos:** Tailwind CSS v4 + [Lucide React](https://lucide.dev/)
- **Gráficos:** [Recharts](https://recharts.org/)
- **Base de datos y Auth:** [Supabase](https://supabase.com/) (PostgreSQL + RLS + Google OAuth)
- **Cotizaciones:** [DolarAPI](https://dolarapi.com/)

---

## Estructura del proyecto

```text
src/
├── app/
│   ├── page.tsx                 # Inicio (resumen, filtros por medio/cuotas e historial)
│   ├── importar/                # Importador CSV con vista previa y etiquetado
│   ├── budgets/                 # Listado y detalle de budgets (/budgets/[id])
│   ├── ingresos/[tag]/          # Detalle de ingresos por etiqueta
│   ├── dolar/                   # Dólar Blue en vivo y conversor
│   ├── acceso/ y auth/          # Login con Google OAuth y callback SSR
│   └── api/dolar/               # Proxy de cotizaciones
├── components/                  # Modales, vistas, inputs de moneda y fechas
├── lib/                         # Lógica de cálculos, formato ARS/USD, parser CSV y Supabase
└── proxy.ts                     # Protección de rutas y refresco de sesión
supabase/
└── schema.sql                   # Esquema completo de tablas, constraints y políticas RLS
```

---

## Configuración local

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar variables de entorno

Copiá `.env.example` a `.env.local` y completá las credenciales de tu proyecto en Supabase (*Project Settings → API*):

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key

# Opcional en producción
# NEXT_PUBLIC_SITE_URL=https://tu-app.vercel.app
```

### 3. Crear la base de datos en Supabase

Ejecutá el contenido de [`supabase/schema.sql`](supabase/schema.sql) en el **SQL Editor** de Supabase. Esto crea las tablas `incomes`, `budgets`, `budget_movements` y `expenses`, sus índices, constraints y políticas RLS.

En **Supabase Dashboard → Authentication → Providers**, habilitá **Google** y agregá `http://localhost:3000/auth/callback` en *URL Configuration → Redirect URLs*.

### 4. Levantar en desarrollo

```bash
npm run dev
```

Abrí [http://localhost:3000](http://localhost:3000) en tu navegador.

---

## Scripts disponibles

```bash
npm run dev    # Servidor de desarrollo
npm run build  # Build de producción
npm run start  # Ejecutar build de producción
npm run lint   # Validación con ESLint
```

---

## Deploy en producción (Vercel)

1. Subí el repositorio a GitHub e importalo en [Vercel](https://vercel.com/).
2. Configurá en Vercel las variables de entorno:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL` (tu dominio de producción, ej. `https://tu-app.vercel.app`)
3. En **Supabase Dashboard → Authentication → URL Configuration**, definí tu dominio como **Site URL** y agregá `https://tu-app.vercel.app/auth/callback` en **Redirect URLs**.
4. Para usarla como app en el celular, abrí la URL en Safari (iOS) o Chrome (Android) y elegí **"Agregar a pantalla de inicio"**.
