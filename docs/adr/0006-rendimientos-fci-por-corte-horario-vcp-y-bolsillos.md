# Rendimientos diferenciados para FCI (corte horario, VCP diario y acreditación por bolsillo)

Diferenciamos el cálculo de **Rendimientos** entre **Billeteras** FCI Money Market (como Mercado Pago o Cocos) y cuentas remuneradas tradicionales (`otros` / `manual`), manteniendo el cierre manual en el ledger sin cron automático. Para proveedores FCI aplicamos la **Hora de Corte FCI** (16:00 hs Argentina en días hábiles usando `transaction_time` en las **Transacciones**), calculamos el estimado diario con la variación real del último VCP publicado por CAFCI/ArgentinaDatos (dejando la TNA 30d como referencia/fallback), y agrupamos fines de semana y feriados hasta la fecha del último VCP publicado en un único pendiente por día hábil liquidable. Además, cada **Billetera** remunerada incorpora un toggle (`yield_credit_reserves`, activo por defecto en Mercado Pago) que reconstruye y acredita el **Rendimiento** por separado en **Saldo Disponible** y en cada **Reserva** con saldo ARS alojada en esa **Billetera**, desde un único modal de confirmación con desglose editable.

## Considered Options

- **Modelo anterior (ADR 0004: saldo de apertura por fecha sin hora, días corridos, TNA 30d y acreditación única en Saldo Disponible):** lo descartamos para FCI porque generaba desfases sistemáticos contra Mercado Pago: contaba egresos intradía antes del corte como remunerados, usaba un promedio de 30 días rezagado respecto al VCP diario real, mostraba pendientes falsos sábados/domingos/feriados y volcaba el 100% del rendimiento en **Saldo Disponible** desfasando el saldo de cada **Reserva**.
- **Pendientes separados en Inicio por cada Reserva dentro de una Billetera:** descartado porque multiplicaría los avisos pendientes en Inicio cuando una billetera tiene varias reservas; un único pendiente por billetera con desglose editable por bolsillo en el modal mantiene Inicio limpio y permite ajustar cada monto antes de confirmar.
- **Calendario manual de feriados argentinos:** descartado por costo de mantenimiento; acotar los días liquidables FCI a lunes–viernes y a la última fecha de VCP publicada en ArgentinaDatos evita pendientes falsos en feriados de forma automática.

## Consequences

- Las **Transacciones** incorporan un campo `transaction_time` (`HH:MM`, hora de Argentina, pre-cargado con la hora actual y editable junto a la fecha); las transacciones históricas sin hora asumen anterioridad a la **Hora de Corte FCI**.
- Al confirmar un pendiente FCI que agrupa varios días (por ejemplo sábado, domingo y lunes), se marcan como resueltos todos los días incluidos en el período liquidado para evitar doble conteo.
- Cuando `yield_credit_reserves` está activo, confirmar un **Rendimiento** crea un **Ingreso** real de categoría `"Rendimientos"` por cada bolsillo con monto > 0 (`to_reserve_id = null` para **Saldo Disponible**, o el `to_reserve_id` correspondiente para cada **Reserva**); si la **Billetera** tiene tope de remuneración (`capArs`), el tope se distribuye de forma proporcional entre los bolsillos.
- Las cuentas remuneradas bancarias (`otros`) y el modo `manual` conservan su cálculo de días corridos con TNA fija/anunciada.
