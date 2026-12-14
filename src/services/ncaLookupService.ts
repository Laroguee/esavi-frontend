import { resolveBitacoraNcaUrl } from '../config/backendConfig';

export interface NcaLookupResult {
  found: boolean;
  nca: string;
  analistaEmail?: string;
  analistaNombre?: string;
  origen: 'GOOGLE_SHEETS_NCA' | 'MANUAL';
  mensaje?: string;
}

/**
 * Adaptador desacoplado hacia la Bitácora Google Sheets de la SRS (por NCA).
 * Si el endpoint no está configurado o no responde, degrada a selección manual.
 */
export async function consultarAnalistaPorNCA(nca: string): Promise<NcaLookupResult> {
  const ncaClean = String(nca || '').trim();
  const targetUrl = resolveBitacoraNcaUrl(ncaClean);

  if (!ncaClean || !targetUrl) {
    return {
      found: false,
      nca: ncaClean,
      origen: 'MANUAL',
      mensaje: !targetUrl
        ? 'Bitácora automática no configurada en entorno; seleccione al analista manualmente.'
        : 'Expediente sin código NCA registrado; seleccione al analista manualmente.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(targetUrl, {
      method: 'GET',
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        found: false,
        nca: ncaClean,
        origen: 'MANUAL',
        mensaje: 'No se encontró asignación previa para este NCA en Bitácora SRS.',
      };
    }

    const raw = (await response.json()) as Record<string, unknown>;
    const payload = (raw?.data && typeof raw.data === 'object' ? raw.data : raw) as Record<string, unknown>;

    const emailCandidate = String(
      payload.analistaEmail ||
        payload.correo_analista ||
        payload.analista ||
        payload.email ||
        ''
    )
      .trim()
      .toLowerCase();

    const nombreCandidate = String(
      payload.analistaNombre || payload.nombre_analista || payload.nombre || ''
    ).trim();

    if (!emailCandidate || !emailCandidate.includes('@')) {
      return {
        found: false,
        nca: ncaClean,
        origen: 'MANUAL',
        mensaje: 'La Bitácora SRS no devolvió un correo de analista válido para este NCA.',
      };
    }

    return {
      found: true,
      nca: ncaClean,
      analistaEmail: emailCandidate,
      analistaNombre: nombreCandidate || emailCandidate,
      origen: 'GOOGLE_SHEETS_NCA',
    };
  } catch {
    return {
      found: false,
      nca: ncaClean,
      origen: 'MANUAL',
      mensaje: 'No fue posible consultar la Bitácora SRS en este momento; utilice selección manual.',
    };
  } finally {
    clearTimeout(timer);
  }
}
