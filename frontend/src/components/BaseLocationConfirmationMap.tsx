'use client';

import { CircleMarker, MapContainer, TileLayer, useMapEvents } from 'react-leaflet';

interface BaseLocationConfirmationMapProps {
  candidate: { latitude: number; longitude: number };
  selected: { latitude: number; longitude: number };
  onSelect: (location: { latitude: number; longitude: number }) => void;
}

function MapClickHandler({ onSelect }: Pick<BaseLocationConfirmationMapProps, 'onSelect'>) {
  useMapEvents({
    click(event) {
      onSelect({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      });
    },
  });
  return null;
}

export default function BaseLocationConfirmationMap({
  candidate,
  selected,
  onSelect,
}: BaseLocationConfirmationMapProps) {
  return (
    <div className="h-72 overflow-hidden rounded-lg border border-gray-300">
      <MapContainer
        center={[candidate.latitude, candidate.longitude]}
        zoom={17}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapClickHandler onSelect={onSelect} />
        <CircleMarker
          center={[candidate.latitude, candidate.longitude]}
          radius={8}
          pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#f59e0b', fillOpacity: 1 }}
        />
        <CircleMarker
          center={[selected.latitude, selected.longitude]}
          radius={10}
          pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }}
        />
      </MapContainer>
    </div>
  );
}
