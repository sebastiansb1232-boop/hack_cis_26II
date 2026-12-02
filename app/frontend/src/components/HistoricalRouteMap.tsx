import { useEffect, useRef } from "react";
import L from "leaflet";
import type { TrayectoHistorico } from "../types/api";

interface HistoricalRouteMapProps {
  trayecto: TrayectoHistorico;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function HistoricalRouteMap({ trayecto }: HistoricalRouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const hasMapPoints =
    (trayecto.segmentos ?? []).some((s) => (s.puntos?.length ?? 0) > 0) ||
    (trayecto.eventos ?? []).some((e) => Array.isArray(e.posicion));

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !hasMapPoints) return;

    const map = L.map(el, {
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    const boundsPoints: L.LatLngExpression[] = [];

    for (const seg of trayecto.segmentos ?? []) {
      const pts = seg.puntos;
      if (!pts || pts.length === 0) continue;
      pts.forEach((p) => boundsPoints.push(p));

      if (seg.tipo === "drive" && pts.length >= 2) {
        const fecha = escapeHtml(String(seg.fecha ?? ""));
        const horaInicio = escapeHtml(String(seg.hora_inicio ?? ""));
        const horaFin = escapeHtml(String(seg.hora_fin ?? ""));
        L.polyline(pts, {
          color: seg.unido_tras_silencio ? "#0EA5E9" : "#2563EB",
          weight: 4,
          opacity: 0.9,
          dashArray: seg.unido_tras_silencio ? "6 6" : undefined,
        })
          .bindPopup(
            `<strong>Recorrido histórico</strong><br/>${fecha} (${horaInicio}–${horaFin})<br/>${
              seg.distancia_km !== null ? `${seg.distancia_km.toFixed(1)} km` : "Distancia sin dato"
            }${
              seg.unido_tras_silencio
                ? "<br/><em>Tramo separado tras silencio GPS</em>"
                : ""
            }`
          )
          .addTo(map);
      } else {
        const pt = pts[0];
        const fecha = escapeHtml(String(seg.fecha ?? ""));
        const horaInicio = escapeHtml(String(seg.hora_inicio ?? ""));
        const horaFin = escapeHtml(String(seg.hora_fin ?? ""));
        const duracionTexto =
          seg.duracion_min !== null && seg.duracion_min !== undefined
            ? `${seg.duracion_min} min`
            : "Duración sin dato";
        L.circleMarker(pt, {
          radius: 7,
          color: "#0F172A",
          weight: 2,
          fillColor: "#F59E0B",
          fillOpacity: 0.9,
        })
          .bindPopup(
            `<strong>Parada registrada</strong><br/>${fecha} (${horaInicio}–${horaFin})<br/>${duracionTexto}`
          )
          .addTo(map);
      }
    }

    for (const ev of trayecto.eventos ?? []) {
      if (!ev.posicion) continue;
      boundsPoints.push(ev.posicion);

      const isZoneIn = ev.type === "zone_in";
      const isZoneOut = ev.type === "zone_out";
      const fillColor = isZoneIn
        ? "#10B981"
        : isZoneOut
        ? "#6366F1"
        : "#DC2626";
      const etiqueta = escapeHtml(String(ev.etiqueta ?? ""));
      const timestampLima = escapeHtml(String(ev.timestamp_lima ?? ""));

      L.circleMarker(ev.posicion, {
        radius: 6,
        color: "#FFFFFF",
        weight: 2,
        fillColor,
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<strong>${etiqueta}</strong><br/>${timestampLima} (hora Lima)`
        )
        .addTo(map);
    }

    if (boundsPoints.length > 0) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [26, 26], maxZoom: 15 });
    } else {
      map.setView([-12.0464, -77.0428], 12);
    }

    // Asegura tamaño correcto tras renderizar dentro del contenedor flex
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 80);

    return () => {
      window.clearTimeout(timer);
      map.remove();
    };
  }, [trayecto, hasMapPoints]);

  if (!hasMapPoints) return null;

  return (
    <div style={{ marginBottom: 10 }}>
      <div
        ref={containerRef}
        role="region"
        aria-label="Mapa histórico OpenStreetMap de la unidad seleccionada"
        style={{
          width: "100%",
          height: 290,
          borderRadius: "var(--radius-sm)",
          border: "1px solid var(--gosti-border)",
          overflow: "hidden",
          zIndex: 1,
        }}
      />
      <div
        style={{
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          marginTop: 6,
          fontSize: 11.5,
          color: "var(--text-secondary)",
        }}
      >
        <span>
          <strong style={{ color: "#2563EB" }}>━</strong> Recorrido histórico
        </span>
        <span>
          <strong style={{ color: "#0EA5E9" }}>┄</strong> Tramo tras silencio (sin unir)
        </span>
        <span>
          <strong style={{ color: "#F59E0B" }}>●</strong> Parada
        </span>
        <span>
          <strong style={{ color: "#10B981" }}>●</strong> zone_in
        </span>
        <span>
          <strong style={{ color: "#6366F1" }}>●</strong> zone_out
        </span>
        <span>
          <strong style={{ color: "#DC2626" }}>●</strong> Evento
        </span>
      </div>
    </div>
  );
}
