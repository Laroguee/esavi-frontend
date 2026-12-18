import dayjs from 'dayjs';
import type { Notificacion } from '../store/useCasesStore';

export type TabBandejaNotificaciones = 'SIN_LEER' | 'LEIDAS' | 'TODAS' | 'ARCHIVADAS';
export type GrupoTemporalNotif = 'Hoy' | 'Ayer' | 'Últimos 7 días' | 'Anteriores';

export interface ConteoTabsNotificaciones {
  sinLeer: number;
  leidas: number;
  todas: number;
  archivadas: number;
}

/**
 * Extrae el timestamp en milisegundos desde un registro crudo o mapeado de notificación,
 * usando fechaISO/fecha_creacion/fecha y como respaldo el sufijo numérico NOTIF-<ms>.
 */
export function extraerTimestampNotificacion(raw: {
  id?: string | number;
  fecha_creacion?: string;
  fecha?: string;
  fechaISO?: string;
  timestampMs?: number;
}): number {
  if (typeof raw.timestampMs === 'number' && Number.isFinite(raw.timestampMs) && raw.timestampMs > 0) {
    return raw.timestampMs;
  }

  const fechaTexto = raw.fechaISO || raw.fecha_creacion || raw.fecha;
  if (fechaTexto) {
    const parsed = Date.parse(String(fechaTexto));
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }

  const match = String(raw.id || '').match(/NOTIF-(\d{10,16})/);
  if (match && match[1]) {
    const fromId = Number(match[1]);
    if (Number.isFinite(fromId) && fromId > 0) {
      return fromId;
    }
  }

  return 0;
}

/**
 * Ordena notificaciones de forma inmutable del más reciente al más antiguo.
 */
export function ordenarNotificacionesDesc<
  T extends { id: string | number; timestampMs?: number; fechaISO?: string; fecha?: string }
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const tsA = extraerTimestampNotificacion(a);
    const tsB = extraerTimestampNotificacion(b);
    if (tsB !== tsA) {
      return tsB - tsA;
    }
    return String(b.id).localeCompare(String(a.id));
  });
}

/**
 * Calcula los contadores de cada pestaña (las archivadas se excluyen de Sin leer / Todas).
 */
export function contarNotificacionesPorTab(items: Notificacion[]): ConteoTabsNotificaciones {
  let sinLeer = 0;
  let leidas = 0;
  let todas = 0;
  let archivadas = 0;

  for (const n of items) {
    if (n.archivada) {
      archivadas += 1;
      continue;
    }
    todas += 1;
    if (n.leido) {
      leidas += 1;
    } else {
      sinLeer += 1;
    }
  }

  return { sinLeer, leidas, todas, archivadas };
}

/**
 * Filtra por pestaña y texto de búsqueda, devolviendo siempre en orden descendente.
 */
export function filtrarNotificacionesPorTab(
  items: Notificacion[],
  tab: TabBandejaNotificaciones,
  busqueda: string = ''
): Notificacion[] {
  const filtradasPorTab = items.filter((n) => {
    switch (tab) {
      case 'SIN_LEER':
        return !n.archivada && !n.leido;
      case 'LEIDAS':
        return !n.archivada && n.leido;
      case 'TODAS':
        return !n.archivada;
      case 'ARCHIVADAS':
        return Boolean(n.archivada);
    }
  });

  const q = busqueda.trim().toLowerCase();
  const filtradas = q
    ? filtradasPorTab.filter((n) => {
        const texto = String(n.texto || '').toLowerCase();
        const caso = String(n.id_caso || '').toLowerCase();
        const fechaExacta = String(n.fechaExacta || '').toLowerCase();
        return texto.includes(q) || caso.includes(q) || fechaExacta.includes(q);
      })
    : filtradasPorTab;

  return ordenarNotificacionesDesc(filtradas);
}

/**
 * Agrupa notificaciones ordenadas descendentemente en secciones temporales legibles.
 */
export function agruparNotificacionesPorFecha(
  items: Notificacion[],
  ahoraMs: number = Date.now()
): { grupo: GrupoTemporalNotif; items: Notificacion[] }[] {
  const ordenadas = ordenarNotificacionesDesc(items);
  const inicioHoy = dayjs(ahoraMs).startOf('day').valueOf();
  const inicioAyer = dayjs(ahoraMs).startOf('day').subtract(1, 'day').valueOf();
  const inicioUltimos7 = dayjs(ahoraMs).startOf('day').subtract(6, 'day').valueOf();

  const buckets: Record<GrupoTemporalNotif, Notificacion[]> = {
    Hoy: [],
    Ayer: [],
    'Últimos 7 días': [],
    Anteriores: [],
  };

  for (const item of ordenadas) {
    const ts = extraerTimestampNotificacion(item);
    if (ts >= inicioHoy) {
      buckets.Hoy.push(item);
    } else if (ts >= inicioAyer) {
      buckets.Ayer.push(item);
    } else if (ts >= inicioUltimos7) {
      buckets['Últimos 7 días'].push(item);
    } else {
      buckets.Anteriores.push(item);
    }
  }

  const ordenGrupos: GrupoTemporalNotif[] = ['Hoy', 'Ayer', 'Últimos 7 días', 'Anteriores'];
  return ordenGrupos
    .filter((grupo) => buckets[grupo].length > 0)
    .map((grupo) => ({ grupo, items: buckets[grupo] }));
}
