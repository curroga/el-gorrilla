# Probar el GPS en el iPhone

Usa Node.js 24 o posterior en Linux y Expo Go compatible con SDK 58 en el iPhone. Conecta ambos a la misma red wifi.

Desde la raíz del repositorio:

```sh
cd mobile-lab
npm ci
npm start
```

Escanea el QR con la cámara del iPhone y abre Expo Go. Pulsa **Iniciar GPS** y permite la ubicación mientras usas la app. Para mayor precisión, activa la ubicación exacta.

Comprueba al aire libre que aparecen las coordenadas, la velocidad en km/h y la precisión horizontal en metros. **—** indica que falta la lectura, no que sea cero.

Mantén la app en primer plano mientras caminas. El **Historial de lecturas** muestra solo la hora local de cada muestra (HH:mm:ss), la velocidad y la precisión horizontal. El laboratorio no guarda ni envía las coordenadas.

Pulsa **Detener GPS** o pasa la app a segundo plano: los datos en directo desaparecen, pero puedes revisar el historial al volver. Solo se conserva en memoria y se borra al pulsar **Iniciar GPS** de nuevo o al cerrar la app.

En `mobile-lab/`, ejecuta `npm test` para comprobar el formato y `npm run typecheck` para verificar los tipos.

## Movimiento estimado en primer plano

La estimación experimental usa la velocidad GPS en m/s, sin redondear. Los umbrales son provisionales y no están calibrados: **Reposo** de 0 a 0,3 m/s, **A pie** de 0,8 a 2 m/s y **Posible vehículo** desde 6 m/s. No identifica quién conduce ni detecta aparcamientos.

Cada sesión requiere tres muestras consecutivas de la misma categoría, con precisión horizontal de 0 a 15 m, en orden y separadas por un máximo de 5 s. Si faltan datos, la velocidad es ambigua, la muestra tiene más de 5 s o se interrumpe la secuencia, vuelve a **Sin determinar**. Sin nuevas lecturas, la estimación caduca a los 5 s de la última muestra.

`npm test` también reproduce trayectos simulados sin conectar el teléfono.

## Simular aparcamientos en el ordenador

Desde `mobile-lab/`, ejecuta `npm run simulate:gps` con Node.js 24 o posterior. No hace falta teléfono, servidor ni red. Se reproducen siete trayectos ficticios a una muestra por segundo, sin esperas. Cada línea muestra los indicios y los segundos desde el inicio del trayecto, o «sin indicios». `npm test` comprueba también los instantes y el punto de parada.

- **Aparcamiento:** tras detectar vehículo y reposo, se conserva la posición de la parada. El reposo debe mantenerse en un radio de 12 m. La marcha a pie debe confirmarse en los siguientes 120 s y a no más de 15 m de la parada, continuar al menos 20 s desde la confirmación y alcanzar 35 m de distancia.
- **Liberación:** hay que volver a pie a 12 m o menos de esa posición y alejarse en vehículo hasta al menos 40 m en los 15 s siguientes a la última lectura confirmada a pie cerca del coche. Alejarse andando cancela el regreso.
- Se usan los umbrales de movimiento anteriores. Se permiten dos lecturas sin categoría confirmada para cambiar de estado, pero interrumpen la caminata. Una tercera, un salto de más de 5 s o una lectura inválida descartan la secuencia provisional. Si ya había indicio de aparcamiento se conserva su posición, pero hay que volver a demostrar el regreso.

Son hipótesis locales, no avisos ni plazas confirmadas. Por ejemplo, al recoger algo se ve el aparcamiento previo, pero no una liberación. Un vehículo que avanza a velocidad de peatón durante suficiente tiempo puede confundirse con una caminata. Los umbrales son experimentales y este detector no se ejecuta en la app.
