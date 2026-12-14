# Especificación Funcional: 003-fase-5-cierre-anexo-viii-ia

> **Estado:** Aprobado  
> **Fecha:** 2026-12-14  
> **Responsable:** Equipo ESAVI / SRS

---

## 1. Objetivo
Reestructurar la Fase 5 para incorporar la consolidación previa del ERR (Paso 15), la **Reunión de Equipo Coordinador para Cierre de Investigación** (orden del día de 7 puntos, Minuta y Línea de tiempo) inmediatamente después de validar los 3 componentes en Fase 5.1, y la generación del **Anexo VIII (`HER-07`)** completo con **borrador asistido por IA (Vertex AI en Backend)**.

## 2. Actores y Permisos (RBAC)
- **Roles con acceso de escritura:**
  - `ESAVI_LOCAL`: confirmación de consolidación ERR (Paso 15, `CONSOLIDADO_ERR`).
  - `ESAVI_INSTITUCIONAL`, `INMUNO_INSTITUCIONAL`, `EPIDEMIO_INSTITUCIONAL`: validación paralela de Anexos VII, V y VI en Fase 5.1.
  - `ESAVI_INSTITUCIONAL` (con Equipo Coordinador): registro de Reunión de Cierre de 7 puntos, Minuta, Línea de tiempo y edición/aprobación del Anexo VIII.
  - `SECRETARIADO_COORDINADOR`: auditoría Fase 5.2 tras superarse la compuerta de Elegibilidad en Fase 1B.
- **Roles con acceso de lectura:** `SECRETARIADO_APOYO`, `OBSERVADOR_EPIDEMIO`, `OBSERVADOR_INMUNO` (solo lectura a partir de `EN_REVISION_SECRETARIADO`).
- **Restricciones:** El botón de borrador con IA solo invoca el endpoint Backend (`POST /ia/casos/{idCaso}/borrador-anexo-viii`) y nunca llama a APIs de IA directamente desde el navegador.

## 3. Reglas de Negocio y Transiciones de Estado
- **Estado previo requerido:** `EN_INVESTIGACION` -> `CONSOLIDADO_ERR` -> `EN_REVISION_INSTITUCIONAL`.
- **Estado resultante:** `EN_REUNION_CIERRE_F5` -> `PENDIENTE_ELEGIBILIDAD_SRS` -> (tras VoBo de Elegibilidad en 1B) `EN_REVISION_SECRETARIADO` -> `APROBADO_PARA_COMITE` (o `DEVUELTO_A_INSTITUCIONAL` / `DEVUELTO_A_ERR`).
- **Validaciones obligatorias:**
  1. Tras aprobarse unánimemente los 3 anexos en Fase 5.1, el sistema exige completar `REUNION_CIERRE_F5` (orden del día de 7 puntos, minuta, línea de tiempo) y el **Anexo VIII** completo (`InformeTecnico.tsx`).
  2. El Anexo VIII incluye: certeza Brighton, fechas regulatorias (autopsia verbal, notificación nacional, inicio de investigación, causalidad), antecedentes ampliados (quirúrgicos, perinatales, herbales/inmunomoduladores, sustancias, viajes), tabla RNI de 4 vacunas × 16 variables, seguimiento a cohorte y situación comunicacional.
  3. El botón **"Generar borrador con IA"** rellena campos editables del Anexo VIII para revisión humana del Equipo Coordinador, registrando si se usó insumo IA sin bloquear edición manual ni funcionamiento offline.
  4. Al finalizar Fase 5.1, se habilita la Sección 6 (Elegibilidad) en Fase 1B y se bloquea Fase 5.2 hasta que exista VoBo favorable/observado del Coordinador.

## 4. Criterios de Aceptación
- [ ] El líder ERR confirma explícitamente Paso 15 (`CONSOLIDADO_ERR`) antes de pasar a Fase 5.1.
- [ ] Al aprobar los 3 componentes en Fase 5.1, se habilita la Reunión de Cierre de 7 puntos y el Anexo VIII en Fase 5 (antes de Fase 5.2 / CONAFAV).
- [ ] El Anexo VIII cuenta con todos los campos del POE `05.03.01.POE.202608DD.00` y botón de borrador asistido por IA ejecutado en Backend.
- [ ] Fase 5.2 permanece bloqueada mientras Elegibilidad en Fase 1B no cuente con dictamen + VoBo de `SECRETARIADO_COORDINADOR`.
- [ ] Auditoría: Toda acción queda registrada en `historial_cambios` sin exponer PII/PHI en logs de sistema.
