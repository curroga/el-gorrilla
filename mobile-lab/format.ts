import type { LocationObjectCoords } from 'expo-location';

export function formatReading({
  latitude, longitude, speed, accuracy,
}: Pick<LocationObjectCoords, 'latitude' | 'longitude' | 'speed' | 'accuracy'>) {
  return {
    position: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
    speed: speed == null || speed < 0 ? '—' : `${(speed * 3.6).toFixed(1)} km/h`,
    accuracy: accuracy == null || accuracy < 0 ? '—' : `${accuracy.toFixed(1)} m`,
  };
}
