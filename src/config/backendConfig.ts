function getEnvSource(env?: Record<string, string | undefined>): Record<string, string | undefined> {
  if (env) return env;
  return (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};
}

export function resolveBackendBaseUrl(env?: Record<string, string | undefined>): string {
  const source = getEnvSource(env);
  const raw = String(source.VITE_BACKEND_API_URL || source.VITE_API_BASE_URL || '').trim();
  return raw.replace(/\/+$/, '');
}

export function resolveBitacoraNcaUrl(
  nca: string,
  env?: Record<string, string | undefined>
): string {
  const ncaClean = String(nca || '').trim();
  if (!ncaClean) return '';

  const source = getEnvSource(env);
  const directUrl = String(source.VITE_SRS_BITACORA_NCA_URL || '').trim();
  if (directUrl) {
    if (directUrl.endsWith('/')) {
      return `${directUrl}${encodeURIComponent(ncaClean)}`;
    }
    const separator = directUrl.includes('?') ? '&' : '?';
    return `${directUrl}${separator}nca=${encodeURIComponent(ncaClean)}`;
  }

  const backendBase = resolveBackendBaseUrl(source);
  if (!backendBase) return '';
  return `${backendBase}/integraciones/bitacora-nca/${encodeURIComponent(ncaClean)}`;
}

export function resolveIaEndpoint(
  ruta: 'borrador-anexo-viii' | 'borrador-anexo-oficio',
  idCaso: string,
  env?: Record<string, string | undefined>
): string {
  const backendBase = resolveBackendBaseUrl(env);
  if (!backendBase) return '';
  return `${backendBase}/ia/casos/${encodeURIComponent(idCaso)}/${ruta}`;
}

export function resolveMailWebhookUrl(env?: Record<string, string | undefined>): string {
  const source = getEnvSource(env);
  const explicit = String(source.VITE_MAIL_WEBHOOK_URL || '').trim();
  if (explicit) return explicit;

  const backendBase = resolveBackendBaseUrl(source);
  if (!backendBase) return '';
  return `${backendBase}/integraciones/correos/encolar`;
}
