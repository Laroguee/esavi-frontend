import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import type { CasoESAVI } from '../store/useCasesStore';

dayjs.extend(customParseFormat);

export type OrigenConglomerado = 'AUTO_ALERTA' | 'MANUAL_INSTITUCIONAL' | 'MULTI_SECRETARIADO';

export interface Conglomerado {
  idCluster: string;
  distintivo: string;
  lote: string;
  producto: string;
  eventoPrincipal: string;
  instituciones: string[];
  casosIds: string[];
  origen: OrigenConglomerado;
  creadoPor: string;
  rolCreador: string;
  fechaCreacion: string;
  estado: 'ACTIVO' | 'CERRADO';
}

export interface AlertaConglomeradoSugerida {
  key: string;
  lote: string;
  producto: string;
  eventoPrincipal: string;
  instituciones: string[];
  casos: CasoESAVI[];
  rangoDias: number;
  distintivoPropuesto: string;
}

/**
 * Punto de extensión futuro para enlazar detección de alzas estadísticas y tendencias
 * sobre series temporales de conglomerados.
 */
export interface ClusterTrendAnalyzer {
  evaluarTendencia: (casos: CasoESAVI[], conglomerados: Conglomerado[]) => Promise<{
    alzaDetectada: boolean;
    detalle?: string;
  }>;
}

const IGNORAR_LOTES = new Set([
  '',
  'NO REGISTRADO EN NOTIFICACIÓN',
  'NO REGISTRADO EN NOTIFICACION',
  'NO DATOS',
  'N/A',
  'SIN DATOS',
  'DESCONOCIDO',
]);

export function normalizarTokenCluster(valor?: string): string {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function construirDistintivoCluster(
  lote: string,
  producto: string,
  instituciones: string[]
): string {
  const loteClean = String(lote || '').trim().toUpperCase() || 'SIN-LOTE';
  const prodClean = String(producto || '').trim().toUpperCase() || 'SIN-PRODUCTO';
  const instUnicas: string[] = [];
  for (const inst of instituciones) {
    const clean = String(inst || '').trim().toUpperCase();
    if (clean && !instUnicas.includes(clean)) {
      instUnicas.push(clean);
    }
  }
  const instSegment = instUnicas.length > 0 ? instUnicas.join('-') : 'SNIS';
  return `${loteClean}/${prodClean}/${instSegment}`;
}

function parseFechaEvento(caso: CasoESAVI): dayjs.Dayjs | null {
  const candidatos = [
    caso.datosFase1?.fechaInicioReaccion,
    caso.datosFase1?.fechaAdministracion,
    caso.fecha,
  ];
  for (const raw of candidatos) {
    if (!raw) continue;
    let parsed = dayjs(raw, 'YYYY-MM-DD', true);
    if (!parsed.isValid()) parsed = dayjs(raw, 'DD/MM/YYYY hh:mm A', true);
    if (!parsed.isValid()) parsed = dayjs(raw, 'DD/MM/YYYY HH:mm A', true);
    if (!parsed.isValid()) parsed = dayjs(raw);
    if (parsed.isValid()) return parsed;
  }
  return null;
}

export function extraerLoteCaso(caso: CasoESAVI): string {
  return String(caso.lote || caso.datosFase1?.lote || '').trim();
}

export function extraerEventoPrincipalCaso(caso: CasoESAVI): string {
  const principal = String(caso.eventoPrincipal || caso.datosFase1?.eventoPrincipal || '').trim();
  if (principal.toUpperCase() === 'OTRO') {
    const otro = String(caso.eventoPrincipalOtro || caso.datosFase1?.eventoPrincipalOtro || '').trim();
    return otro || principal;
  }
  return principal;
}

export function detectarAlertasConglomerados(
  casos: CasoESAVI[],
  conglomeradosExistentes: Conglomerado[] = [],
  ventanaDias = 30
): AlertaConglomeradoSugerida[] {
  interface ItemConFecha {
    caso: CasoESAVI;
    loteRaw: string;
    eventoRaw: string;
    fecha: dayjs.Dayjs;
  }

  const grupos = new Map<string, ItemConFecha[]>();

  for (const caso of casos) {
    const loteRaw = extraerLoteCaso(caso);
    const eventoRaw = extraerEventoPrincipalCaso(caso);
    const loteNorm = normalizarTokenCluster(loteRaw);
    const eventoNorm = normalizarTokenCluster(eventoRaw);

    if (IGNORAR_LOTES.has(loteNorm) || !eventoNorm) continue;

    const fecha = parseFechaEvento(caso);
    if (!fecha) continue;

    const key = `${loteNorm}::${eventoNorm}`;
    const lista = grupos.get(key) || [];
    lista.push({ caso, loteRaw, eventoRaw, fecha });
    grupos.set(key, lista);
  }

  const alertas: AlertaConglomeradoSugerida[] = [];

  for (const [key, items] of grupos.entries()) {
    if (items.length < 2) continue;

    const ordenados = [...items].sort((a, b) => a.fecha.valueOf() - b.fecha.valueOf());

    // Buscar la ventana temporal máxima de <= ventanaDias días con mayor cantidad de casos (>= 2)
    let mejorSubgrupo: ItemConFecha[] = [];
    for (let i = 0; i < ordenados.length; i++) {
      const inicio = ordenados[i].fecha;
      const enVentana = ordenados.filter(
        (it, idx) => idx >= i && it.fecha.diff(inicio, 'day') <= ventanaDias
      );
      if (enVentana.length > mejorSubgrupo.length) {
        mejorSubgrupo = enVentana;
      }
    }

    if (mejorSubgrupo.length < 2) continue;

    const casosSubgrupo = mejorSubgrupo.map((i) => i.caso);
    const idsSubgrupo = casosSubgrupo.map((c) => c.id);

    // Verificar si todos los casos ya pertenecen a algún conglomerado registrado
    const yaCubierto = conglomeradosExistentes.some((cl) =>
      idsSubgrupo.every((id) => cl.casosIds.includes(id))
    );
    if (yaCubierto) continue;

    const primeraFecha = mejorSubgrupo[0].fecha;
    const ultimaFecha = mejorSubgrupo[mejorSubgrupo.length - 1].fecha;
    const rangoDias = Math.max(0, ultimaFecha.diff(primeraFecha, 'day'));

    const loteRep = mejorSubgrupo[0].loteRaw;
    const productoRep = String(casosSubgrupo[0].vacuna || '').trim();
    const eventoRep = mejorSubgrupo[0].eventoRaw;
    const instituciones = Array.from(
      new Set(
        casosSubgrupo
          .map((c) => String(c.institucionMacro || 'MINSAL').trim().toUpperCase())
          .filter(Boolean)
      )
    );

    alertas.push({
      key,
      lote: loteRep,
      producto: productoRep,
      eventoPrincipal: eventoRep,
      instituciones,
      casos: casosSubgrupo,
      rangoDias,
      distintivoPropuesto: construirDistintivoCluster(loteRep, productoRep, instituciones),
    });
  }

  return alertas;
}

export type TipoDuplicidadConglomerado =
  | 'LIMPIO'
  | 'DUPLICADO_EXACTO'
  | 'EXISTE_MISMO_DISTINTIVO_CON_NUEVOS'
  | 'CASOS_YA_EN_OTRO_CLUSTER';

export interface ResultadoDuplicidadConglomerado {
  tipo: TipoDuplicidadConglomerado;
  clusterExistente?: Conglomerado;
  casosNuevosIds: string[];
  clustersSolapados: Conglomerado[];
}

export function analizarDuplicidadConglomerado(params: {
  conglomeradosExistentes: Conglomerado[];
  distintivo: string;
  casosIds: string[];
}): ResultadoDuplicidadConglomerado {
  const { conglomeradosExistentes, distintivo, casosIds } = params;
  const activos = (conglomeradosExistentes || []).filter((c) => c.estado !== 'CERRADO');
  const normDist = (val: string) => normalizarTokenCluster(val).replace(/\s*\/\s*/g, '/');
  const distNorm = normDist(distintivo);
  const seleccionSet = new Set(casosIds);

  const mismoDistintivo = activos.find((c) => normDist(c.distintivo) === distNorm);

  if (mismoDistintivo) {
    const casosNuevosIds = casosIds.filter((id) => !mismoDistintivo.casosIds.includes(id));
    if (casosNuevosIds.length === 0) {
      return {
        tipo: 'DUPLICADO_EXACTO',
        clusterExistente: mismoDistintivo,
        casosNuevosIds: [],
        clustersSolapados: [mismoDistintivo],
      };
    }
    return {
      tipo: 'EXISTE_MISMO_DISTINTIVO_CON_NUEVOS',
      clusterExistente: mismoDistintivo,
      casosNuevosIds,
      clustersSolapados: [mismoDistintivo],
    };
  }

  const clustersSolapados = activos.filter((c) =>
    c.casosIds.some((id) => seleccionSet.has(id))
  );

  if (clustersSolapados.length > 0) {
    return {
      tipo: 'CASOS_YA_EN_OTRO_CLUSTER',
      casosNuevosIds: casosIds,
      clustersSolapados,
    };
  }

  return {
    tipo: 'LIMPIO',
    casosNuevosIds: casosIds,
    clustersSolapados: [],
  };
}
