# FinTrack

Modelo de dominio para el seguimiento personal de dinero, billeteras, reservas y transacciones en ARS y USD.

## Language

### Contenedores de dinero

**Billetera**:
Lugar real donde el usuario guarda dinero (por ejemplo, Mercado Pago, Efectivo o un banco) y que puede alojar saldos en ARS, USD o ambos.
_Avoid_: Medio de pago, Cuenta, Payment method

**Reserva**:
Bolsillo con propósito específico que aparta dinero real (ARS y/o USD) alojado en una o más **Billeteras** para que no se mezcle con el **Saldo Disponible**. Su saldo nunca es negativo.
_Avoid_: Budget, Fondo, Sobre

### Saldos

**Saldo Total**:
Todo el dinero que existe en una **Billetera**, igual a la suma de su **Saldo Disponible** más su **Saldo Reservado**.
_Avoid_: Balance total, Patrimonio de billetera

**Saldo Disponible**:
Dinero libre dentro de una **Billetera** que no está asignado a ninguna **Reserva** y puede gastarse o transferirse libremente.
_Avoid_: Dinero libre, Sin asignar

**Saldo Reservado**:
Parte del dinero dentro de una **Billetera** que está apartada en una o más **Reservas**.
_Avoid_: Comprometido, Asignado

**Saldo Inicial**:
Monto con el que arranca una **Billetera** al comenzar a registrarla, sin contarse como un **Ingreso**.
_Avoid_: Balance inicial

**Ajuste de Saldo**:
Operación explícita que corrige el saldo de una **Billetera** para hacerlo coincidir con el saldo real sin registrar un **Ingreso** ni un **Gasto** ficticio.
_Avoid_: Corrección manual, Reconciliación

**Rendimiento**:
Ganancia generada por el **Saldo Total** en ARS de una **Billetera** remunerada según su TNA (sincronizada o manual), estimada día a día desde el ledger y asentada como un **Ingreso** real al confirmar el cierre del período.
_Avoid_: Interés automático, Ganancia diaria fija

### Transacciones

**Transacción**:
Registro fechado de todo evento que hace entrar, salir, mover o convertir dinero en una **Billetera** o **Reserva**.
_Avoid_: Movimiento, Registro

**Ingreso**:
**Transacción** por la cual entra dinero externo a una **Billetera**, aumentando el patrimonio total.
_Avoid_: Crédito, Entrada

**Gasto**:
**Transacción** por la cual sale dinero hacia el exterior desde una **Billetera** (o desde una **Reserva**), reduciendo el patrimonio total.
_Avoid_: Débito, Egreso, Compra

**Transferencia**:
**Transacción** interna que mueve dinero entre dos **Billeteras**, entre **Saldo Disponible** y una **Reserva**, o entre dos **Reservas**, sin alterar el patrimonio total.
_Avoid_: Movimiento de reserva, Traspaso

**Cambio de Moneda**:
**Transacción** que convierte un monto de una moneda a otra (ARS ↔ USD) aplicando una cotización, pudiendo elegir **Billetera** y **Reserva** (o **Saldo Disponible**) tanto de origen como de destino.
_Avoid_: Compra de dólares, Conversión

### Compromisos y gastos recurrentes

**Compra en Cuotas**:
Compromiso financiado en cuotas (por ejemplo, con Mercado Crédito) cuyo monto pendiente figura como **Deuda** y solo descuenta de una **Billetera** a medida que se paga cada cuota.
_Avoid_: Gasto en cuotas, Plan de cuotas

**Deuda**:
Suma de los montos pendientes por pagar de las **Compras en Cuotas** activas, separada del **Saldo Total** de las **Billeteras**.
_Avoid_: Saldo negativo, Pasivo

**Suscripción**:
Servicio recurrente con monto y día de cobro (o período de prueba) gestionado de forma independiente a las **Reservas**.
_Avoid_: Budget de suscripciones, Servicio fijo

### Ingresos programados

**Ingreso Programado**:
Entrada de dinero esperada (como una beca o un sueldo), única o recurrente con frecuencia configurable, con monto y fecha estimados que no altera ningún saldo hasta confirmar cada cobro.
_Avoid_: Beca fija, Ingreso automático

**Cobro Pendiente**:
Instancia de un **Ingreso Programado** cuya fecha estimada ya llegó y espera confirmación del usuario para asentarse como un **Ingreso** real en una **Billetera**.
_Avoid_: Ingreso pendiente, Transacción pendiente
