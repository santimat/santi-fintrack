# Rendimientos estimados día a día desde el ledger con cierre manual

Calculamos los **Rendimientos** de cada **Billetera** remunerada reconstruyendo su **Saldo Total** en ARS día a día a partir del ledger de **Transacciones** y aplicando la TNA vigente (sincronizada automáticamente vía la API abierta de ArgentinaDatos o cargada manualmente), sin crear **Transacciones** automáticas diarias; el usuario asienta la ganancia del período como un único **Ingreso** real (pre-cargado con lo estimado y editable al monto acreditado real) con categoría `"Rendimientos"`. Elegimos este enfoque para mantener el historial limpio y evitar desfasajes diarios respecto a la app real de cada billetera (especialmente en FCI Money Market como Mercado Pago cuya tasa varía cada día hábil), permitiendo además que cargas retroactivas de ingresos o gastos recalculen automáticamente el acumulado del mes.

## Considered Options

- **Cron diario que inserta un Ingreso real cada día por billetera:** automatiza el saldo diario, pero llena el historial con ~30 micro-transacciones mensuales por billetera, no reacciona bien a transacciones cargadas con fecha retroactiva y genera pequeñas diferencias acumulativas contra el saldo real del FCI.
- **Proyección simple solo con el saldo actual (`saldo * TNA / 12`):** más simple de calcular, pero ignora cuándo entró o salió dinero durante el mes y produce estimaciones muy alejadas de la realidad cuando el saldo varía a lo largo del mes.

## Consequences

- La fórmula diaria usa días corridos (`min(saldo_ars_del_dia, tope) * TNA / 365`) sobre el **Saldo Total** en ARS (incluyendo **Reservas** dentro de la **Billetera**).
- Al registrar un **Ingreso** de categoría `"Rendimientos"` en una **Billetera**, el cálculo pendiente del mes solo considera los días posteriores a ese último registro para evitar doble conteo.
- Si la API externa de ArgentinaDatos no responde temporalmente, la app degrada de forma segura sin romper las vistas ni los saldos, y el modo manual siempre queda disponible como respaldo.
