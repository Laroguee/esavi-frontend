# Especificación Funcional: 005-matriz-riesgo-pesos-v2

> **Estado:** Aprobado (Calibración parametrizable)  
> **Fecha:** 2026-12-14  
> **Responsable:** Equipo ESAVI / SRS

---

## 1. Objetivo
Mantener la estructura actual de criterios de `MatrizRiesgo.tsx` (`HER-03`) ajustando únicamente los **pesos de las puntuaciones y los umbrales de clasificación** (`v2_pesos_ajustados`) para corregir el tope excesivo actual hacia Alto/Crítico y ampliar la separación entre los niveles Sin Riesgo, Bajo y Moderado, sin alterar retrospectivamente los casos históricos evaluados en `v1`.

## 2. Actores y Permisos (RBAC)
- **Roles con acceso de escritura:** `ESAVI_INSTITUCIONAL` (junto al Equipo Coordinador Institucional en Fase 2; o Equipo Coordinador Nacional en casos Críticos).
- **Roles con acceso de lectura:** `SECRETARIADO`, `INMUNO_INSTITUCIONAL`, `EPIDEMIO_INSTITUCIONAL`, `COMITE_EXTERNO`.
- **Restricciones:** Las evaluaciones ya guardadas en `MATRIZ_RIESGO` con `version_matriz: 'v1'` (o sin campo de versión) deben visualizarse con su puntaje y nivel originales sin recalcularse automáticamente al abrirse en modo lectura.

## 3. Reglas de Negocio y Transiciones de Estado
- **Estado previo requerido:** `EN_EVALUACION` (Fase 2).
- **Estado resultante:** `EN_ASIGNACION` / `ASIGNADO_A_ERR` con `riesgo` actualizado (`RIESGO BAJO`, `RIESGO MODERADO`, `RIESGO ALTO`, `RIESGO CRÍTICO`).
- **Validaciones obligatorias:**
  1. **Desacoplamiento de pesos (`src/config/matrizRiesgoConfig.ts`):** Extraer pesos de opciones y rangos de clasificación a un módulo de configuración versionado para permitir ajustes finos con analistas sin reescribir el formulario.
  2. **Escala cerrada Base-100 aprobada (`v2_pesos_ajustados`, máximo teórico = 100 pts):**
     - `capacidad_respuesta`: `0 / 5 / 10 / 16` *(máx. 16; sustituye `0 / 100 / 250 / 500`)*.
     - Alta criticidad (`gravedad`, `conglomerado`, `calidad_biologico`): `0 / 4 / 8 / 12` *(máx. 36)*.
     - Otros criterios (`senal`, `vacuna`, `error`, `impacto`, `grupos_especiales`): `0 / 2 / 5 / 8` *(máx. 40)*.
     - `grupos_riesgo` (3 opciones): `0 / 4 / 8` *(máx. 8)*.
  3. **Umbrales `v2_pesos_ajustados` (Base 100 recalibrado — Bandas equilibradas sobre 0–100):**
     - `0–3`: Sin Riesgo (`RIESGO BAJO` / Local)
     - `4–25`: Nivel I – Bajo (`RIESGO BAJO` / Local)
     - `26–50`: Nivel II – Moderado (`RIESGO MODERADO` / Departamental)
     - `51–74`: Nivel III – Alto (`RIESGO ALTO` / Regional — habilita SitRep)
     - `75–100`: Nivel IV – Crítico (`RIESGO CRÍTICO` / Nacional — habilita SitRep)
  4. **Retrocompatibilidad `v1`:** Al cargar una matriz existente sin `version_matriz` o con `version_matriz === 'v1'`, respetar valores históricos (`100 / 250 / 500`) y mostrar etiqueta indicando la versión de cálculo aplicada.

## 4. Criterios de Aceptación
- [x] Los pesos y umbrales de `v2_pesos_ajustados` residen en una configuración desacoplada y versionada.
- [x] Nuevas evaluaciones aplican `v2_pesos_ajustados`, eliminando el salto `15 -> 100` y distribuyendo adecuadamente los niveles Bajo, Moderado, Alto y Crítico.
- [x] Matrices históricas `v1` se renderizan sin pérdida de datos ni cambio silencioso de clasificación.
- [x] Auditoría: Se guarda `version_matriz` en `MATRIZ_RIESGO` y se registra en `historial_cambios` sin exponer PII/PHI en logs de sistema.
