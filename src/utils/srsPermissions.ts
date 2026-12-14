import type { SubRoleSRS } from '../store/useAuthStore';

export interface SrsPermissions {
  isSecretariado: boolean;
  isCoordinador: boolean;
  isAnalista: boolean;
  isApoyo: boolean;
}

const sameEmail = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

export function getPermisosSRS(params: {
  role?: string | null;
  subRoleSRS?: SubRoleSRS | null;
  userEmail?: string | null;
  equipoRegulatorio?: {
    coordinador?: string;
    analista?: string;
    apoyo?: string;
  } | null;
}): SrsPermissions {
  const { role, subRoleSRS, userEmail, equipoRegulatorio } = params;
  const isSecretariado = String(role || '').toUpperCase() === 'SECRETARIADO';

  if (!isSecretariado) {
    return {
      isSecretariado: false,
      isCoordinador: false,
      isAnalista: false,
      isApoyo: false,
    };
  }

  // Prioridad 1: Subperfil explícito configurado en el usuario SRS
  if (subRoleSRS === 'APOYO') {
    return {
      isSecretariado: true,
      isCoordinador: false,
      isAnalista: false,
      isApoyo: true,
    };
  }

  if (subRoleSRS === 'ANALISTA') {
    return {
      isSecretariado: true,
      isCoordinador: false,
      isAnalista: true,
      isApoyo: false,
    };
  }

  if (subRoleSRS === 'COORDINADOR') {
    return {
      isSecretariado: true,
      isCoordinador: true,
      isAnalista: false,
      isApoyo: false,
    };
  }

  // Prioridad 2 (retrocompatibilidad): asignación por caso en equipoRegulatorio
  const isApoyoPorCaso = sameEmail(equipoRegulatorio?.apoyo, userEmail);
  const isAnalistaPorCaso = sameEmail(equipoRegulatorio?.analista, userEmail);
  const isCoordinadorPorCaso =
    !equipoRegulatorio || sameEmail(equipoRegulatorio.coordinador, userEmail);

  return {
    isSecretariado: true,
    isCoordinador: isCoordinadorPorCaso && !isApoyoPorCaso,
    isAnalista: isAnalistaPorCaso && !isApoyoPorCaso,
    isApoyo: isApoyoPorCaso,
  };
}
