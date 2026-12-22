import type { LocationObjectCoords } from 'expo-location';

type Reading = Pick<LocationObjectCoords, 'latitude' | 'longitude' | 'speed' | 'accuracy'>;

export function formatReading({ latitude, longitude, speed, accuracy }: Reading) {
  return {
    position: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
    speed: speed == null || speed < 0 ? '—' : `${(speed * 3.6).toFixed(1)} km/h`,
    accuracy: accuracy == null || accuracy < 0 ? '—' : `${accuracy.toFixed(1)} m`,
  };
}

export function formatTime(timestamp: number) {
  const date = new Date(timestamp);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(value => String(value).padStart(2, '0')).join(':');
}

export function formatHistoryEntry(timestamp: number, coords: Reading) {
  const { speed, accuracy } = formatReading(coords);
  return { time: formatTime(timestamp), speed, accuracy };
}
