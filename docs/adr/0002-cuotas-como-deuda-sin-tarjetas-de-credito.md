# Compras en Cuotas como Deuda separada (sin Tarjetas de Crédito)

Modelamos las compras financiadas (como Mercado Crédito) como **Compras en Cuotas** independientes que acumulan **Deuda** pendiente y recién generan un **Gasto** —descontando de la **Billetera** y, opcionalmente, de la **Reserva** elegidas— cuando se registra el pago de cada cuota. Decidimos no modelar Tarjetas de Crédito con resúmenes mensuales ni descontar el monto total al momento de la compra porque el uso real se concentra en planes de cuotas individuales, y así el saldo líquido de las billeteras siempre refleja el dinero disponible hoy mientras la deuda pendiente se muestra aparte.

## Considered Options

- **Entidad Tarjeta de Crédito con deuda acumulada y Pago de Resumen:** útil para quien centraliza gastos diarios y cuotas en un resumen mensual bancario, pero agrega complejidad innecesaria cuando se financia principalmente vía Mercado Crédito / cuotas sueltas.
- **Gasto "En cuotas" que descuenta el monto total de golpe (modelo anterior en el formulario de gastos):** distorsionaba inmediatamente el saldo real de las billeteras y duplicaba la lógica con `/cuotas`.

## Consequences

- El modo *"En cuotas"* se unifica exclusivamente bajo **Compras en Cuotas** (`/cuotas`), evitando la doble contabilización de gastos.
- Las **Suscripciones** también salen de **Reservas** a su propia sección (`/suscripciones`) y registran un **Gasto** real desde una **Billetera** (y **Reserva** opcional) al confirmar cada pago.
