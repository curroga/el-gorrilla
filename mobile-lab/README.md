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

Pulsa **Detener GPS** o pasa la app a segundo plano: las lecturas deben desaparecer. Para reanudar, vuelve a pulsar **Iniciar GPS**. El laboratorio no guarda ni envía las coordenadas.

En `mobile-lab/`, ejecuta `npm test` para comprobar el formato y `npm run typecheck` para verificar los tipos.
