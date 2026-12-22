import { useEffect, useRef, useState } from 'react';
import { AppState, Button, ScrollView, Share, StyleSheet, Text } from 'react-native';
import * as Location from 'expo-location';
import { maxAgeMs } from './movement';
import { buildReport } from './report';
import { createSession } from './session';
import { trajectories } from './trajectories.mjs';

const empty = createSession().snapshot();

export default function App() {
  const active = useRef<ReturnType<typeof createSession> | null>(null);
  const [mode, setMode] = useState<string | null>(null);
  const [run, setRun] = useState<string | null>(null);
  const [status, setStatus] = useState('Detenido');
  const [view, setView] = useState(empty);
  const route = mode && mode !== 'GPS' ? trajectories[mode] : null;

  function begin(source: string) {
    // El GPS usa la hora real; la simulación, el reloj ficticio del trayecto.
    active.current = createSession(source === 'GPS' ? Date.now : undefined);
    setView(empty);
    setMode(source);
    setRun(source === 'GPS' ? 'GPS' : `Simulación · ${source}`);
    setStatus(source === 'GPS' ? 'Comprobando permiso…' : `Simulación · ${source}`);
  }

  function stop(message: string) {
    active.current = null;
    setMode(null);
    setView(({ history, transitions }) => ({ ...empty, history, transitions }));
    setStatus(message);
  }

  function advance() {
    if (active.current && route) setView(active.current.advance(route));
  }

  function resolve(id: number | null, confirmed: boolean) {
    if (active.current) setView(active.current.resolve(id, confirmed));
  }

  function share() {
    if (!run) return;
    Share.share({ message: buildReport(run, view) })
      .catch(() => setStatus('No se pudieron compartir los resultados.'));
  }

  useEffect(() => {
    const session = active.current;
    if (!session) return;

    let expiry: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const current = () => !cancelled && active.current === session;
    let subscription: Location.LocationSubscription | undefined;
    const listener = AppState.addEventListener('change', state => {
      if (state === 'background' && current()) {
        stop(mode === 'GPS' ? 'Detenido' : `Simulación detenida · ${mode}`);
      }
    });

    const start = async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!current()) return;
      if (!permission.granted) {
        stop('Permiso denegado. Revisa la ubicación de Expo Go en Ajustes.');
        return;
      }

      setStatus('Buscando señal…');
      subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 0 },
        ({ timestamp, coords }) => {
          if (!current()) return;
          const now = Date.now();
          setView(session.receive({ timestamp, ...coords }, now));
          setStatus('Recibiendo datos');
          clearTimeout(expiry);
          expiry = setTimeout(() => {
            if (!current()) return;
            setView(session.expire());
            setStatus('Buscando señal…');
          }, maxAgeMs - (now - timestamp));
        },
        failed,
      );
      if (!current()) subscription.remove();
    };

    function failed() {
      if (current()) stop('No se pudo leer el GPS. Comprueba la ubicación e inténtalo de nuevo.');
    }

    if (mode === 'GPS') start().catch(failed);
    return () => {
      cancelled = true;
      clearTimeout(expiry);
      listener.remove();
      subscription?.remove();
    };
  }, [mode]);

  const values = view.reading;
  const pendingId = view.pendingId;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.screen}>
      <Text style={styles.title}>Gorrilla Lab</Text>
      <Text>Estado: {status}</Text>
      <Text>Posición (latitud, longitud)</Text>
      <Text style={styles.value}>{values?.position ?? '—'}</Text>
      <Text>Velocidad</Text>
      <Text style={styles.value}>{values?.speed ?? '—'}</Text>
      <Text>Movimiento estimado: {view.movement}</Text>
      <Text>Precisión horizontal</Text>
      <Text style={styles.value}>{values?.accuracy ?? '—'}</Text>
      <Text>Distancia al coche: {view.distance === null ? '—' : `${view.distance} m`}</Text>
      <Text>{view.pending ? `Posible ${view.pending}` : view.parked ? 'Coche aparcado' : 'Sin referencia de coche'}</Text>
      {view.pending && <>
        <Text>Revisión opcional. No uses el móvil mientras conduces.</Text>
        <Button title={`Confirmar ${view.pending}`} onPress={() => resolve(pendingId, true)} />
        <Button title={`Descartar ${view.pending}`} onPress={() => resolve(pendingId, false)} />
      </>}
      {route && <>
        {view.cursor < route.length
          ? <Button title="Avanzar al siguiente cambio" onPress={advance} />
          : <Text>Fin del trayecto</Text>}
        <Button title="Detener simulación" onPress={() => stop(`Simulación detenida · ${mode}`)} />
      </>}
      {mode === 'GPS' && <Button title="Detener GPS" onPress={() => stop('Detenido')} />}
      {!mode && <>
        <Button title="Iniciar GPS" onPress={() => begin('GPS')} />
        <Text>Simulación local · Elige un trayecto sin usar el GPS</Text>
        {Object.keys(trajectories).map(name => (
          <Button key={name} title={name} onPress={() => begin(name)} />
        ))}
      </>}
      {run && view.history.length > 0 && <Button title="Compartir resultados" onPress={share} />}
      {view.transitions.length > 0 && <Text>Historial de transiciones</Text>}
      {view.transitions.map((message, index) => <Text key={index}>{message}</Text>)}
      {view.history.length > 0 && <Text>Historial de lecturas</Text>}
      {view.history.map(({ time, speed, accuracy }, index) => (
        <Text key={index}>{time} · {speed} · {accuracy}</Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14, backgroundColor: 'white' },
  title: { fontSize: 30, fontWeight: 'bold' },
  value: { fontSize: 21, fontVariant: ['tabular-nums'] },
});
