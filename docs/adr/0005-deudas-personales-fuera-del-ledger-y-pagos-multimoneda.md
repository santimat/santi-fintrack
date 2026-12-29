# Deudas Personales fuera del ledger y Pagos de Deuda multimoneda

Modelamos las **Deudas Personales** (*A cobrar* y *A pagar*) fuera de la tabla de **Transacciones**, sin alterar el **Saldo Total** de las **Billeteras** al crearlas por defecto (con un toggle opcional para registrar en ese acto el **Gasto** de desembolso o **Ingreso** recibido), y asentando recién un **Ingreso** o **Gasto** real al registrar cada **Pago de Deuda** libre —o sin impacto en billetera para compensaciones. Elegimos este diseño para preservar la invariante del ledger de FinTrack (solo dinero real asentado, consistente con **Compras en Cuotas** e **Ingresos Programados**) y soportar pagos parciales en distinta moneda (ARS ↔ USD) guardando el monto real en la moneda del pago, la cotización aplicada y el equivalente descontado en la moneda de la deuda.

## Considered Options

- **Transacciones pendientes o cuenta corriente por persona dentro del ledger:** mezclaría acuerdos informales con el **Saldo Total** líquido de las **Billeteras**, complicaría el seguimiento cuando una misma persona tiene varios conceptos separados (un préstamo y una cena) y obligaría a recalcular saldos históricos ante cambios de cotización.
- **Bloquear pagos en otra moneda o bloquear sobrepagos por redondeo:** simplificaría el formulario, pero falla en casos cotidianos en Argentina (deudas en USD canceladas en ARS o transferencias redondeadas hacia arriba).

## Consequences

- Cada **Deuda Personal** es un ítem individual (persona con autocompletado, concepto, dirección *A cobrar*/*A pagar*, monto total, moneda ARS/USD, fecha de origen, fecha límite opcional y nota), con vista filtrable y resumen agrupado por persona.
- En un **Pago de Deuda** multimoneda, la **Transacción** en la **Billetera** se asienta en la moneda y monto real transferido, mientras el saldo pendiente de la deuda descuenta el equivalente en la moneda original según la cotización registrada.
- Ante un sobrepago por redondeo, la deuda queda *Saldada* por su saldo exacto restante y el sobrante se imputa como un **Ingreso** (si te pagan de más) o **Gasto** (si pagás de más) adicional en la **Billetera** (y **Reserva** opcional) que elija el usuario.
- Se permite **Cerrar / Condonar** el saldo restante sin fabricar un pago ficticio; editar el monto total no puede quedar por debajo de lo ya pagado; eliminar una **Transacción** vinculada revierte ese **Pago de Deuda**; y eliminar una **Deuda Personal** preserva intactas las **Transacciones** ya asentadas en las **Billeteras**.
