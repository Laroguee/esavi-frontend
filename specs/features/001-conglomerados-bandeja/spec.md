# Especificación Funcional: 001-conglomerados-bandeja

> **Estado:** Aprobado  
> **Fecha:** 2026-12-14  
> **Responsable:** Equipo ESAVI / SRS

---

## 1. Objetivo
Incorporar en Fase 1A un campo normalizado de evento ESAVI (`eventoPrincipal`) y habilitar en la bandeja central la detección automática y gestión manual/múltiple de conglomerados (clústeres) por `LOTE/PRODUCTO/INSTITUCIÓN(ES)`.

## 2. Actores y Permisos (RBAC)
- **Roles con acceso de escritura:**
  - Notificador / `ESAVI_INSTITUCIONAL`: captura `eventoPrincipal`, `vacuna` y `lote` en Fase 1A; marca o confirma conglomerados desde bandeja (`origen: MANUAL_INSTITUCIONAL | AUTO_ALERTA`).
  - `SECRETARIADO_ANALISTA` / `SECRETARIADO_COORDINADOR`: selecciona múltiples casos en bandeja para crear/vincular clústeres nacionales multi-institucionales (`origen: MULTI_SECRETARIADO`).
- **Roles con acceso de lectura:** `SECRETARIADO_APOYO`, Equipo Coordinador Institucional (sobre clústeres de su ámbito).
- **Restricciones:** `ESAVI_INSTITUCIONAL` solo marca clústeres en su institución (asignada automáticamente en el distintivo); la edición de clústeres multi-institucionales es exclusiva de `SECRETARIADO`.

## 3. Reglas de Negocio y Transiciones de Estado
- **Estado previo requerido:** Caso oficializado/registrado en Fase 1A o posterior (excluye `NUEVO` no oficializado en alerta nacional, o evalúa coincidencias sobre casos activos).
- **Estado resultante:** No altera `estadoFlujo` del expediente; actualiza `casos.cluster_ids[]` y crea documento en `CONGLOMERADOS`.
- **Validaciones obligatorias:**
  1. **Campo normalizado en Fase 1A:** `eventoPrincipal` obligatorio (catálogo `CATALOGO_EVENTOS_ESAVI` + opción `Otro` con descripción), almacenado junto a `lote_principal` y `vacuna` en el nivel raíz del caso.
  2. **Detección automática en bandeja (`ESAVI_INSTITUCIONAL`):** Disparar alerta visual cuando existan ≥ 2 casos con coincidencia exacta de `lote` + `eventoPrincipal` cuya diferencia de fechas (`fechaInicioReaccion` o `fechaAdministracion`) sea `≤ 30 días` calendario. Dejar interfaz desacoplada para futura conexión con motor de tendencias estadísticas.
  3. **Marcado manual (`ESAVI_INSTITUCIONAL`):** El distintivo sigue el formato `LOTE/PRODUCTO/INSTITUCIÓN`. La institución se toma automáticamente del contexto del caso/usuario; `lote` y `producto` se prellenan automáticamente si existen en el ESAVI y son editables por el referente institucional.
  4. **Multi-selección (`SECRETARIADO`):** Checkboxes en tabla de `Dashboard.tsx` para seleccionar 2 o más casos y generar el distintivo `LOTE/PRODUCTO/INSTITUCIÓN` (si comparten institución) o `LOTE/PRODUCTO/INSTITUCIONES` (si son varias), vinculando el clúster a la Sección 2 de Fase 1B.

## 4. Criterios de Aceptación
- [ ] Fase 1A exige y persiste `eventoPrincipal` normalizado, `vacuna` y `lote_principal` en el documento resumen del caso.
- [ ] La bandeja de `ESAVI_INSTITUCIONAL` muestra alerta automática cuando 2+ casos coinciden en `lote + eventoPrincipal` dentro de `≤ 30 días`.
- [ ] `ESAVI_INSTITUCIONAL` puede crear/confirmar un clúster con distintivo `LOTE/PRODUCTO/INSTITUCIÓN` (institución automática; lote y producto prellenados y editables).
- [ ] `SECRETARIADO` puede seleccionar múltiples casos en bandeja y conformar clústeres `LOTE/PRODUCTO/INSTITUCIÓN(ES)`.
- [ ] Auditoría: Toda creación o asociación de clúster queda registrada en `historial_cambios` sin exponer PII/PHI en logs de sistema.
