# Catálogo local y mapeo a SNOMED CT

Primera versión (v0.1) de las tablas de terminología que usará el canal de Mirth en la fase 4. Todo es **sintético**: el laboratorio, sus códigos y sus rangos de referencia son inventados para el proyecto.

## Ficheros

| Fichero | Contenido |
|---|---|
| `catalogo_local_laboratorio.csv` | 25 códigos del laboratorio simulado (`LAB-SIM`): 2 paneles y 23 pruebas, con muestra, tipo de valor HL7 (`OBX-2`), unidad UCUM y rango de referencia |
| `catalogo_local_muestras.csv` | 3 códigos locales de muestra (sangre, suero, orina) |
| `catalogo_local_resultados.csv` | 2 códigos locales de resultado cualitativo (positivo, negativo) |
| `conceptos_snomed.csv` | Los 30 conceptos SNOMED CT del subconjunto, con su FSN, término en español, jerarquía y versión en la que se verificaron |
| `mapeo_local_snomed.csv` | 30 filas de mapeo local → SNOMED CT, con LOINC de referencia y tipo de equivalencia |

Todos los ficheros son CSV en UTF-8, separados por comas y con cabecera.

## Cómo se usa en el flujo

1. Un mensaje ORU^R01 llega con `OBX-3 = HB^Hemoglobina^LAB-SIM` y la muestra en `SPM-4` (o `OBR-15` en versiones antiguas).
2. El transformador de Mirth busca `(LAB-SIM, HB)` en `mapeo_local_snomed.csv` y obtiene `441689006`.
3. Se construye una `Observation` FHIR con `code.coding` que incluye el código local, el SNOMED CT y el LOINC. La muestra se mapea por separado (`SAN` → `119297000`) y los resultados cualitativos (`OBX-5 = POS`) a `valueCodeableConcept`.

La columna `equivalencia` usa los valores de `ConceptMap.group.element.target.equivalence` de FHIR R4, así que el CSV se puede convertir directamente a un recurso `ConceptMap`.

## Suposiciones de esta versión

Conviene revisarlas antes de seguir con la fase 4:

1. **Conceptos de procedimiento (`procedure`), no `observable entity`.** Se codifica la prueba con el concepto "Measurement of …". Es lo que más se ve en la práctica y lo que mejor cubre la edición internacional. La alternativa más precisa serían las entidades observables, pero su cobertura en la edición internacional es irregular.
2. **Prueba y muestra se codifican por separado.** Se usa el concepto genérico de la prueba (p. ej. `70901006 Creatinine measurement`) y la muestra va aparte. Por eso muchas filas tienen equivalencia `wider` (el destino es más general que el código local). En `notas` se indica el concepto específico de suero cuando existe, por si se prefiere precoordinado.
3. **LOINC como columna de referencia.** El proyecto se centra en SNOMED CT, pero en FHIR lo habitual es que `Observation.code` lleve LOINC. Se incluye para poder enviar ambos codings. No es obligatorio usarlo.
4. **Términos en español traducidos a mano.** Se verificaron FSN y estado en la edición internacional (en inglés). La columna `termino_es` es una traducción propia y no viene de la Extensión para España de SNOMED CT, que requiere licencia del Ministerio de Sanidad.
5. **Rangos de referencia orientativos.** Son valores típicos de adulto, sin distinguir sexo ni edad. Sirven para generar banderas H/L en los mensajes sintéticos, no para uso clínico.
6. **Unidades en UCUM** (`10*3/uL`, `m[IU]/L`…), como exige `Observation.valueQuantity.code` en FHIR.
7. **Colesterol HDL.** `17888004` es "High density lipoprotein measurement", más general que "colesterol HDL". Si se quiere más precisión, `166832000 Serum HDL cholesterol measurement` está activo.
8. **Urea, no BUN.** En España se informa urea, así que el LOINC es `3091-6` (urea) y no `3094-0` (nitrógeno ureico).

## Verificación

El 9 de diciembre de 2026 se comprobaron los 30 SCTID (y los alternativos citados en `notas`) con la operación `CodeSystem/$lookup` del servidor de terminología público de HL7, `tx.fhir.org`:

- SNOMED CT International Edition, versión `20260701`: los 30 conceptos están **activos** y el FSN coincide con el de `conceptos_snomed.csv`.
- LOINC versión `2.83`: los 25 códigos LOINC de `mapeo_local_snomed.csv` están **activos**.

Para repetir la comprobación de un código:

```
GET https://tx.fhir.org/r4/CodeSystem/$lookup?system=http://snomed.info/sct&code=441689006
```

Cuando se tenga licencia de la edición española, lo suyo es volver a verificar contra ella y sustituir `termino_es` por los términos oficiales.
