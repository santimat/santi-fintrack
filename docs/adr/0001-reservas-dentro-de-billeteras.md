# Reservas alojadas dentro de Billeteras sobre un ledger unificado de Transacciones

Modelamos cada **Reserva** como un bolsillo multi-billetera cuyo dinero sigue alojado dentro de una o más **Billeteras** reales (`Saldo Total = Saldo Disponible + Saldo Reservado`), y registramos todo movimiento de dinero —**Ingreso**, **Gasto**, **Transferencia** y **Cambio de Moneda**— en un único ledger de **Transacciones** multimoneda (ARS/USD). Elegimos este diseño porque permite conciliar el saldo total de cada billetera contra la realidad (por ejemplo, el saldo disponible + reservas dentro de Mercado Pago) y mover dinero hacia o desde una reserva como una transacción real sin alterar el patrimonio total.

## Considered Options

- **Reservas como cuentas independientes al mismo nivel que las Billeteras:** más simple en el esquema, pero rompe la conciliación con apps reales como Mercado Pago (donde el dinero reservado sigue formando parte del saldo total de la cuenta) y había forzado parches como `"Reservas (MP)"`.
- **Reservas 1 a 1 atadas a una única Billetera:** obliga a duplicar reservas cuando un mismo objetivo (como un viaje) combina pesos en billetera virtual y dólares en efectivo o banco.
- **Texto libre (`payment_method`) con `budget_movements` y flag `affects_balance` (modelo anterior):** permitía crear o desaparecer saldo por error, impedía transferencias entre billeteras y mantenía reglas asimétricas con los saldos iniciales.

## Consequences

- Una **Reserva** nunca puede tener saldo negativo: si un **Gasto** supera lo reservado en esa **Billetera**, el excedente se descuenta del **Saldo Disponible** de esa misma **Billetera** con aviso previo.
- Al eliminar una **Reserva** con saldo, sus fondos regresan automáticamente al **Saldo Disponible** de las **Billeteras** donde estaban alojados.
- Las **Billeteras** con historial se archivan en lugar de eliminarse para preservar la integridad del ledger.
