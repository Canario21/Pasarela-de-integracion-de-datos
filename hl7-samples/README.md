# Mensajes HL7 v2 de ejemplo

Mensajes **sintéticos** (ningún dato es real) en HL7 v2.5 que hacen de "sistema origen" para la pasarela.

| Fichero | Evento | Qué representa |
|---|---|---|
| `01_ADT_A01_ingreso_paciente1.hl7` | ADT^A01 | Ingreso de María Pérez López en Medicina Interna |
| `02_ADT_A01_ingreso_paciente2.hl7` | ADT^A01 | Ingreso de Antonio José Rodríguez Suárez en Cardiología |
| `03_ADT_A08_actualizacion_paciente1.hl7` | ADT^A08 | Cambio de domicilio y teléfono, y alta de email de la paciente 1 |
| `04_ORU_R01_hemograma_paciente1.hl7` | ORU^R01 | Hemograma: hemoglobina, leucocitos (alto) y plaquetas |
| `05_ORU_R01_bioquimica_paciente2.hl7` | ORU^R01 | Bioquímica: glucosa y creatinina (altas), potasio y un resultado de texto (`ST`) |

Los ficheros se guardan con un segmento por línea (`\n`) para que se lean bien en GitHub; el emisor
los convierte al separador HL7 (`\r`) antes de enviarlos.

## Convenciones y suposiciones

- **Versión 2.5**, juego de caracteres UTF-8 (`MSH-18`), país `ESP` (`MSH-17`), `MSH-15=AL` (se pide ACK siempre).
- **Identificadores del paciente (`PID-3`)**, dos repeticiones:
  - `NHC…^^^HOSP_DEMO^MR`: número de historia clínica del hospital.
  - `SIM…^^^SCS^JHN`: código de tarjeta sanitaria inventado (formato no real, prefijo `SIM`).
    No se usan DNI/NIE para no generar números que pudieran coincidir con personas reales.
- **Códigos locales de laboratorio** en `OBR-4` y `OBX-3`, con sistema de codificación `L` (local), p. ej. `HB^Hemoglobina^L`.
  Es deliberado: en la fase 4 se traducirán a SNOMED CT (y opcionalmente LOINC) con la tabla de mapeo.
- **Unidades en UCUM** (`OBX-6`), rangos de referencia en `OBX-7` y flags de anormalidad en `OBX-8` (`N`, `H`).
- El episodio (`PV1-19`) enlaza los ORU con su ingreso: `VIS0001` para la paciente 1, `VIS0002` para el paciente 2.
- Los nombres y direcciones van sin tildes dentro del HL7 para evitar problemas de codificación en la primera versión.
- Sistemas emisores ficticios: `HIS_SIM` (ADT) y `LIS_SIM` (laboratorio); receptor `MIRTH^PASARELA`.
