import { useEffect, useState } from 'react';
import { AppState, Button, ScrollView, StyleSheet, Text } from 'react-native';
import * as Location from 'expo-location';
import { formatReading } from './format';

export default function App() {
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState('Detenido');
  const [reading, setReading] = useState<Location.LocationObjectCoords | null>(null);

  function stop(message: string) {
    setRunning(false);
    setReading(null);
    setStatus(message);
  }

  useEffect(() => {
    if (!running) return;

    let cancelled = false;
    let subscription: Location.LocationSubscription | undefined;
    const listener = AppState.addEventListener('change', state => {
      if (state === 'background') stop('Detenido');
    });

    async function start() {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (!permission.granted) {
        stop('Permiso denegado. Revisa la ubicación de Expo Go en Ajustes.');
        return;
      }

      setStatus('Buscando señal…');
      subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 0 },
        location => {
          if (cancelled) return;
          setReading(location.coords);
          setStatus('Recibiendo datos');
        },
        failed,
      );
      if (cancelled) subscription.remove();
    }

    function failed() {
      if (!cancelled) stop('No se pudo leer el GPS. Comprueba la ubicación e inténtalo de nuevo.');
    }

    start().catch(failed);
    return () => {
      cancelled = true;
      listener.remove();
      subscription?.remove();
    };
  }, [running]);

  const values = reading && formatReading(reading);
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.screen}>
      <Text style={styles.title}>Gorrilla Lab</Text>
      <Text>Estado: {status}</Text>
      <Text>Posición (latitud, longitud)</Text>
      <Text style={styles.value}>{values?.position ?? '—'}</Text>
      <Text>Velocidad</Text>
      <Text style={styles.value}>{values?.speed ?? '—'}</Text>
      <Text>Precisión horizontal</Text>
      <Text style={styles.value}>{values?.accuracy ?? '—'}</Text>
      <Button
        title={running ? 'Detener GPS' : 'Iniciar GPS'}
        onPress={() => {
          if (running) stop('Detenido');
          else {
            setStatus('Comprobando permiso…');
            setRunning(true);
          }
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14, backgroundColor: 'white' },
  title: { fontSize: 30, fontWeight: 'bold' },
  value: { fontSize: 21, fontVariant: ['tabular-nums'] },
});
