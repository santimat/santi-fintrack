# Ingresos Programados y Cobros Pendientes fuera del ledger de Transacciones

Modelamos los **Ingresos Programados** (becas, sueldos u otros ingresos esperados con frecuencia configurable) y sus **Cobros Pendientes** fuera de la tabla de **Transacciones**, materializando un **Ingreso** real en una **Billetera** (y opcionalmente en una **Reserva**) recién cuando el usuario confirma que el dinero efectivamente ingresó. Elegimos este diseño para mantener el ledger exclusivamente con dinero real asentado —consistente con cómo **Compras en Cuotas** y **Suscripciones** recién crean un **Gasto** al pagarse— y evitar contaminar saldos, totales mensuales o importaciones con montos estimados que pueden atrasarse, cambiar de monto u omitirse.

## Considered Options

- **Transacciones con estado `pending` / `settled` dentro del propio ledger:** permitiría mostrar cobros pendientes mezclados directamente en el historial de **Transacciones**, pero obligaría a filtrar por estado en cada cálculo de **Saldo Total**, **Saldo Disponible**, resúmenes mensuales y consultas de historial, rompiendo la invariante de que toda **Transacción** en el ledger representa un movimiento real de dinero.
- **Generación por cron en base de datos de filas pendientes:** acoplaría la aparición de **Cobros Pendientes** a la ejecución puntual de un job externo; en cambio, derivar los períodos vencidos desde la regla de recurrencia y registrar solo los eventos resueltos (confirmados u omitidos) garantiza que los pendientes aparezcan de inmediato al llegar la fecha estimada.

## Consequences

- Los **Cobros Pendientes** se acumulan por período vencido y se muestran en `Inicio` a partir de su fecha estimada, sin alterar ningún saldo hasta confirmarse.
- Confirmar un cobro (vencido o anticipado) permite ajustar monto real, fecha real, **Billetera** y **Reserva** antes de crear el **Ingreso** en el ledger; omitirlo descarta ese período puntual sin afectar futuros cobros.
- Si se elimina la **Transacción** de **Ingreso** creada al confirmar, ese período vuelve a quedar como **Cobro Pendiente** mientras el **Ingreso Programado** siga activo.
- Editar un **Ingreso Programado** solo afecta cobros pendientes y futuros, preservando intactas las **Transacciones** ya asentadas.
