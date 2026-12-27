# FinTrack — Ideas y Roadmap

## Etapas
- [x] Etapa 1: Base PWA, íconos, layout responsivo (sidebar + píldora flotante), Google OAuth con Supabase SSR.
- [x] Etapa 2a: Ingresos (etiquetas libres/reutilizables, cards por etiqueta, detalle por etiqueta, historial mensual, edición, renombrado).
- [x] Etapa 2b: Budgets (reservas en ARS destinadas desde ingresos, tracking de USD comprados con evolución de cotización, metas opcionales).
- [x] Etapa 3: Gastos vinculados a Budgets, límites de gasto por budget (mensual o total con alertas configurables), medios de pago/cuentas reutilizables (Mercado Pago, Efectivo, Transferencia, Débito, Crédito y personalizados), gastos en cuotas con cálculo automático del total, y filtros por medio y cuotas.
- [x] Etapa 4: Dólar Blue en vivo (DolarAPI), conversor ARS ↔ USD, referencias Oficial/MEP/Cripto/Tarjeta y valuación en vivo de reservas.
- [x] Importador CSV de transferencias (`/importar`): autodetección de Mercado Pago / bancos, mapeo ajustable de columnas, vista previa editable, etiquetado rápido, asignación de budgets y detección de posibles duplicados.
- [ ] Etapa 5: Deploy en Vercel + ajustes finales de PWA.

## Ideas anotadas para iterar luego
- **Perfil financiero (`/perfil`):** definir el perfil de la persona con su dinero para personalizar recomendaciones y objetivos.
- **Configuraciones (`/configuraciones`):** recordatorios periódicos y selector de tema (claro / oscuro).
