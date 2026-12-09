'use strict';
/**
 * Utilidades MLLP (Minimal Lower Layer Protocol) y parseo mínimo de ACK HL7 v2.
 *
 * Trama MLLP:  <VT> mensaje <FS><CR>
 *   VT = 0x0B (inicio de bloque), FS = 0x1C (fin de bloque), CR = 0x0D
 */
const net = require('node:net');

const VT = 0x0b;
const FS = 0x1c;
const CR = 0x0d;

/** Normaliza saltos de línea (\r\n o \n) al separador de segmentos HL7 (\r). */
function normalizeSegments(text) {
  return text
    .replace(/\r\n|\n|\r/g, '\r')
    .split('\r')
    .map((s) => s.trimEnd())
    .filter((s) => s.length > 0)
    .join('\r') + '\r';
}

/** Envuelve un mensaje HL7 en una trama MLLP. */
function frame(message) {
  return Buffer.concat([
    Buffer.from([VT]),
    Buffer.from(message, 'utf8'),
    Buffer.from([FS, CR]),
  ]);
}

/**
 * Extrae tramas MLLP completas de un buffer acumulado.
 * Devuelve { messages: string[], rest: Buffer } con lo que aún no está completo.
 */
function deframe(buffer) {
  const messages = [];
  let rest = buffer;
  for (;;) {
    const start = rest.indexOf(VT);
    if (start === -1) return { messages, rest: Buffer.alloc(0) };
    const end = rest.indexOf(FS, start + 1);
    if (end === -1 || end + 1 >= rest.length) return { messages, rest: rest.subarray(start) };
    messages.push(rest.subarray(start + 1, end).toString('utf8'));
    // Saltamos FS y el CR que le sigue (si viene)
    rest = rest.subarray(rest[end + 1] === CR ? end + 2 : end + 1);
  }
}

/** Devuelve los campos de un segmento como array; para MSH, índice n = MSH-n. */
function parseSegment(segment, fieldSep = '|') {
  const fields = segment.split(fieldSep);
  if (fields[0] === 'MSH') fields.splice(1, 0, fieldSep);
  return fields;
}

/** Obtiene el primer segmento con el nombre dado ya troceado en campos. */
function getSegment(message, name) {
  const fieldSep = message.startsWith('MSH') ? message[3] : '|';
  const seg = message.split(/\r\n|\n|\r/).find((s) => s.startsWith(name + fieldSep));
  return seg ? parseSegment(seg, fieldSep) : null;
}

/** Datos clave del MSH: tipo de mensaje y control ID. */
function readHeader(message) {
  const msh = getSegment(message, 'MSH');
  if (!msh) throw new Error('El mensaje no empieza por un segmento MSH');
  return { type: msh[9] || '', controlId: msh[10] || '', version: msh[12] || '' };
}

/**
 * Interpreta un ACK HL7 v2.
 * MSA-1: AA/CA (aceptado), AE/CE (error), AR/CR (rechazado). MSA-2: control ID original.
 */
function parseAck(ackText) {
  const msa = getSegment(ackText, 'MSA');
  if (!msa) return { ok: false, code: null, controlId: null, text: 'ACK sin segmento MSA' };
  const code = msa[1] || null;
  const err = getSegment(ackText, 'ERR');
  const text = msa[3] || (err ? err.slice(1).filter(Boolean).join(' | ') : '');
  return { ok: code === 'AA' || code === 'CA', code, controlId: msa[2] || null, text };
}

/**
 * Envía un mensaje por una conexión ya abierta y espera su ACK.
 * Resuelve con el texto del ACK; rechaza por timeout o cierre de la conexión.
 */
function sendAndWaitAck(socket, message, timeoutMs) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const cleanup = () => {
      clearTimeout(timer);
      socket.off('data', onData);
      socket.off('close', onClose);
      socket.off('error', onError);
    };
    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      const { messages } = deframe(buf);
      if (messages.length > 0) {
        cleanup();
        resolve(messages[0]);
      }
    };
    const onClose = () => { cleanup(); reject(new Error('La conexión se cerró antes de recibir el ACK')); };
    const onError = (e) => { cleanup(); reject(e); };
    const timer = setTimeout(() => { cleanup(); reject(new Error(`Sin ACK tras ${timeoutMs} ms`)); }, timeoutMs);
    socket.on('data', onData);
    socket.on('close', onClose);
    socket.on('error', onError);
    socket.write(frame(message));
  });
}

/** Abre una conexión TCP. */
function connect(host, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const timer = setTimeout(() => { socket.destroy(); reject(new Error(`No se pudo conectar a ${host}:${port} en ${timeoutMs} ms`)); }, timeoutMs);
    socket.once('connect', () => { clearTimeout(timer); resolve(socket); });
    socket.once('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

/** Construye un ACK para un mensaje recibido (usado por el receptor de prueba). */
function buildAck(message, code = 'AA', text = '') {
  const msh = getSegment(message, 'MSH');
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const trigger = (msh[9] || '').split('^')[1] || '';
  return [
    `MSH|^~\\&|${msh[5] || ''}|${msh[6] || ''}|${msh[3] || ''}|${msh[4] || ''}|${ts}||ACK^${trigger}^ACK|ACK${msh[10] || ''}|P|${msh[12] || '2.5'}`,
    `MSA|${code}|${msh[10] || ''}${text ? '|' + text : ''}`,
  ].join('\r') + '\r';
}

module.exports = {
  VT, FS, CR,
  normalizeSegments, frame, deframe, parseSegment, getSegment,
  readHeader, parseAck, sendAndWaitAck, connect, buildAck,
};
