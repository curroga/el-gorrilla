# Probar el GPS en el iPhone

Usa Node.js 26.15.1 en Linux y Expo Go compatible con SDK 58 en el iPhone. Conecta ambos a la misma red wifi.

Desde la raíz del repositorio:

```sh
cd mobile-lab
npm ci
npm start
```

Escanea el QR con la cámara del iPhone y abre Expo Go. Pulsa **Iniciar GPS** y permite la ubicación mientras usas la app. Para mayor precisión, activa la ubicación exacta.

Comprueba al aire libre que aparecen las coordenadas, la velocidad en km/h y la precisión horizontal en metros. **—** indica que falta la lectura, no que sea cero.

Mantén la app en primer plano mientras caminas. El **Historial de lecturas** muestra solo la hora local de cada muestra (HH:mm:ss), la velocidad y la precisión horizontal. El **Historial de transiciones** registra los cambios de movimiento, los indicios y tus decisiones. Los cambios de movimiento y los indicios llevan la hora de la lectura que los produce; tus decisiones y la caducidad por falta de señal, la hora real en que ocurren. Las coordenadas solo se usan en memoria para el detector y la lectura en directo; no se incluyen en los historiales ni se envían.

Pulsa **Detener GPS** o pasa la app a segundo plano: los datos en directo desaparecen, pero puedes revisar y compartir el historial al volver. Se pierde la referencia del coche. Los historiales solo se conservan en memoria hasta iniciar otra sesión o cerrar la app.

**Compartir resultados** aparece en cuanto hay lecturas, durante la sesión o después de detenerla. Abre la hoja de compartir de iOS con un texto que indica el modo (GPS o el nombre del trayecto simulado), el historial de transiciones (movimiento, indicios y tus decisiones, con su hora) y las lecturas. Cada lectura lleva la hora, la velocidad, la precisión horizontal y dos distancias en línea recta: los metros desde la última posición válida, que delatan los saltos del GPS, y los metros hasta el coche. Antes de detectar el aparcamiento, la segunda se mide hasta la parada que el detector está evaluando y se marca con «(parada)»; **—** indica que no hay referencia o que la lectura no es fiable. Las distancias solo aparecen en el texto compartido, no en el historial en pantalla. **Nunca incluye coordenadas.** La app no envía nada por sí sola: tú eliges el destino en la hoja de compartir.

## Probar el detector en el móvil

En **Simulación local**, elige uno de los siete trayectos. No se pide permiso de ubicación ni se usa el GPS. Pulsa **Avanzar al siguiente cambio** para procesar las muestras hasta otra transición o el final, sin esperas. La reproducción continúa desde la última muestra procesada del trayecto. Las horas, también las de tus decisiones, corresponden al reloj ficticio del trayecto: una decisión lleva la hora de la última muestra procesada. Pulsa **Detener simulación** antes de elegir otro recorrido o usar el GPS.

Prueba **Vuelves al coche y arrancas**: al detectar un posible aparcamiento aparece la distancia en línea recta al punto de parada. Confirmar conserva ese punto; descartar lo elimina. Una posible liberación retira la referencia: confirmarla la deja retirada y descartarla recupera el punto anterior. La distancia se muestra solo con una lectura válida.

En ambos modos puedes revisar el último indicio antes de detener la sesión. No es obligatorio: el detector continúa aunque no respondas y el siguiente indicio sustituye al anterior. Cada botón actúa solo sobre el indicio para el que se mostró: si pulsas sobre un indicio que ya ha sido sustituido o resuelto, la pulsación se ignora y no cambia nada. **No manipules el móvil mientras conduces.** Las decisiones son locales y no publican plazas.

En `mobile-lab/`, ejecuta `npm test` para comprobar el formato, la sesión y el resumen compartido, y `npm run typecheck` para verificar los tipos.

## Prueba en la calle

Prepara la prueba en un lugar seguro, con el iPhone cargado, la ubicación exacta activada y la app abierta en Expo Go. **Mantén la app en primer plano y la pantalla encendida durante toda la prueba:** si pasa a segundo plano, el GPS se detiene. Lleva papel o una nota aparte para apuntar la hora del reloj del iPhone en cada cambio.

1. **Prueba a pie (1 minuto).** Al aire libre, pulsa **Iniciar GPS** y espera a que el estado diga «Recibiendo datos» y la precisión baje de 15 m.
   - **Parado 15 s.** Anota la hora al empezar.
   - **Andando 30 s** a paso normal, en línea recta si puedes. Anota la hora al arrancar.
   - **Parado 15 s.** Anota la hora al pararte.
   - Pulsa **Detener GPS** y después **Compartir resultados**.
2. **Prueba aparcando de verdad.** Antes de arrancar, aparca el móvil en un soporte o déjalo quieto, pulsa **Iniciar GPS** y no lo toques mientras conduces.
   - Conduce un trayecto corto, aparca de verdad y bájate. Anota la hora al parar el motor.
   - Aléjate andando al menos 2 minutos (más de 35 m). Si aparece «Posible aparcamiento», confirma o descarta según lo que haya pasado y anota la hora.
   - Vuelve andando al coche, arranca y aléjate. **No mires ni toques el móvil conduciendo:** revisa el aviso de liberación solo cuando hayas aparcado otra vez.
   - Con el coche parado, pulsa **Detener GPS** y después **Compartir resultados**.

Anota a mano, para cada tramo: la hora de inicio y fin, qué hacías (parado, andando, conduciendo, aparcado), si el cielo estaba despejado o había edificios altos o árboles, los avisos que esperabas y no aparecieron, los que aparecieron sin motivo y cualquier corte de señal.

Comparte cada prueba por separado desde la hoja de compartir de iOS (por ejemplo, por Mensajes o guardándola en Notas) y adjunta tus notas. El resumen lleva distancias y horas, pero no coordenadas: por sí solo no indica en qué calle estabas ni dónde aparcaste.

## Movimiento estimado en primer plano

La estimación experimental usa la velocidad GPS en m/s, sin redondear. Los umbrales son provisionales y no están calibrados: **Reposo** de 0 a 0,3 m/s, **A pie** de 0,8 a 2 m/s y **Posible vehículo** desde 6 m/s. No identifica quién conduce.

Cada sesión requiere tres muestras consecutivas de la misma categoría, con precisión horizontal de 0 a 15 m, en orden y separadas por un máximo de 5 s. Si faltan datos, la velocidad es ambigua, la muestra tiene más de 5 s o se interrumpe la secuencia, vuelve a **Sin determinar**. Sin nuevas lecturas, la estimación caduca a los 5 s de la última muestra.

`npm test` también reproduce trayectos simulados sin conectar el teléfono.

## Simular aparcamientos en el ordenador

Desde `mobile-lab/`, ejecuta `npm run simulate:gps` con Node.js 24 o posterior. No hace falta teléfono, servidor ni red. Se reproducen siete trayectos ficticios a una muestra por segundo, sin esperas. Cada línea muestra los indicios y los segundos desde el inicio del trayecto, o «sin indicios». `npm test` comprueba también los instantes y el punto de parada.

- **Aparcamiento:** tras detectar vehículo y reposo, se conserva la posición de la parada. El reposo debe mantenerse en un radio de 12 m. La marcha a pie debe confirmarse en los siguientes 120 s y a no más de 15 m de la parada, continuar al menos 20 s desde la confirmación y alcanzar 35 m de distancia.
- **Liberación:** hay que volver a pie a 12 m o menos de esa posición y alejarse en vehículo hasta al menos 40 m en los 15 s siguientes a la última lectura confirmada a pie cerca del coche. Alejarse andando cancela el regreso.
- Se usan los umbrales de movimiento anteriores. Se permiten dos lecturas sin categoría confirmada para cambiar de estado, pero interrumpen la caminata. Una tercera, un salto de más de 5 s o una lectura inválida descartan la secuencia provisional. Si ya había indicio de aparcamiento se conserva su posición, pero hay que volver a demostrar el regreso.

Son hipótesis locales, no avisos ni plazas confirmadas. Por ejemplo, al recoger algo se ve el aparcamiento previo, pero no una liberación. Un vehículo que avanza a velocidad de peatón durante suficiente tiempo puede confundirse con una caminata. El móvil y el simulador de consola usan el mismo detector experimental.
