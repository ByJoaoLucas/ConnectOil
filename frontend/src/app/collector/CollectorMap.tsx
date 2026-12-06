'use client';

import { useEffect } from 'react';
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import type { CollectionPoint } from '@/types';

interface CollectorMapProps {
  points: CollectionPoint[];
  selectedPointId?: string;
  center: { lat: number; lng: number } | null;
  baseLocation: { lat: number; lng: number } | null;
  onSelectPoint: (point: CollectionPoint) => void;
}

function MapViewport({
  points,
  center,
  baseLocation,
}: {
  points: CollectionPoint[];
  center: { lat: number; lng: number } | null;
  baseLocation: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  const pointsKey = JSON.stringify(
    points.map((point) => [point.id, point.latitude, point.longitude]),
  );
  const centerLatitude = center?.lat;
  const centerLongitude = center?.lng;
  const baseLatitude = baseLocation?.lat;
  const baseLongitude = baseLocation?.lng;

  useEffect(() => {
    if (centerLatitude != null && centerLongitude != null) {
      map.setView([centerLatitude, centerLongitude], Math.max(map.getZoom(), 13), { animate: true });
      return;
    }

    if (baseLatitude != null && baseLongitude != null) {
      map.setView([baseLatitude, baseLongitude], 8);
      return;
    }

    const locations: Array<[number, number]> = JSON.parse(pointsKey).map(
      ([, latitude, longitude]: [string, number, number]) => [latitude, longitude],
    );
    if (locations.length === 1) {
      map.setView(locations[0], 13);
    } else if (locations.length > 1) {
      map.fitBounds(locations, { padding: [32, 32], maxZoom: 13 });
    } else {
      map.setView([-14.235, -51.925], 4);
    }
  }, [baseLatitude, baseLongitude, centerLatitude, centerLongitude, map, pointsKey]);

  return null;
}

function markerColor(status: CollectionPoint['status']) {
  if (status === 'FULL') return '#dc2626';
  if (status === 'PENDING_APPROVAL') return '#d97706';
  if (status === 'INACTIVE' || status === 'MAINTENANCE') return '#6b7280';
  return '#16a34a';
}

export default function CollectorMap({
  points,
  selectedPointId,
  center,
  baseLocation,
  onSelectPoint,
}: CollectorMapProps) {
  return (
    <div className="h-[450px] w-full" aria-label="Mapa de pontos de coleta">
      <MapContainer
        center={[-14.235, -51.925]}
        zoom={4}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapViewport points={points} center={center} baseLocation={baseLocation} />
        {baseLocation && (
          <>
            <Circle
              center={[baseLocation.lat, baseLocation.lng]}
              radius={50_000}
              pathOptions={{ color: '#dc2626', fillColor: '#ef4444', fillOpacity: 0.08, weight: 2 }}
            >
              <Popup>Raio permitido de coleta: 50 km da localização-base</Popup>
            </Circle>
            <CircleMarker
              center={[baseLocation.lat, baseLocation.lng]}
              radius={6}
              pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#2563eb', fillOpacity: 1 }}
            >
              <Popup>Localização-base do coletor</Popup>
            </CircleMarker>
          </>
        )}
        {points.map((point) => (
          <CircleMarker
            key={point.id}
            center={[point.latitude!, point.longitude!]}
            radius={selectedPointId === point.id ? 12 : 9}
            pathOptions={{
              color: '#ffffff',
              weight: 3,
              fillColor: markerColor(point.status),
              fillOpacity: 0.95,
            }}
            eventHandlers={{ click: () => onSelectPoint(point) }}
          >
            <Popup>
              <strong>{point.name}</strong>
              <br />
              {point.address}, {point.city}/{point.state}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
