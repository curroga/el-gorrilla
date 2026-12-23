# Perfil

`/profile` requiere sesión. Muestra el nombre y el rol de la cuenta, las calles favoritas y el acceso a la misma gestión de vehículos que [Mis coches](../coches/README.md). Los favoritos enlazan al detalle de cada calle.

## Apariencia

En **Perfil › Apariencia** (`/profile/apariencia`) elige **Automático**, **Claro** u **Oscuro**. Automático es el modo predeterminado y sigue la preferencia del dispositivo. Puedes volver usando el enlace **Perfil** o la pestaña inferior.

El cambio se aplica inmediatamente y se guarda en este dispositivo, no en la cuenta. El **Menú › Tema** ofrece las mismas opciones sin iniciar sesión. Ambos controles comparten una única preferencia (véase [estilos y temas](../../architecture/estilos-y-temas.md)).

## Tu cuenta

Al final de `/profile`, **Tu cuenta** (`src/components/profile/TuCuenta.jsx`) ofrece dos acciones. Cada una abre su formulario en un paso aparte; **Cancelar** o Escape lo cierran, lo vacían y devuelven el foco al botón. Mientras se envía no se puede repetir ni cancelar.

- **Cambiar contraseña** pide la actual y la nueva dos veces, y llama a `PATCH /auth/password`. Si las nuevas no coinciden, no se envía nada. Al terminar guarda el token nuevo y la sesión sigue en este dispositivo; las demás se cierran.
- **Borrar cuenta** explica qué se borra (usuario, correo, favoritos, coches y avisos) y que no se puede deshacer. Pide la contraseña y marcar «Entiendo que mi cuenta se borrará para siempre», y llama a `DELETE /auth/me`. Al terminar cierra la sesión, borra los datos locales del usuario (`authToken` y `mapa-pregunta-huecos:<id>`) y vuelve al mapa. El tema y el aviso de bienvenida cerrado son del dispositivo y se conservan.

Los errores están en [errores en la UI](../../operations/errors.md) y el contrato, en [auth del servidor](../../../../server/docs/features/auth/README.md).

[Diseño de Apariencia en móvil](../../../design/movil-primero/03-apariencia.html)
