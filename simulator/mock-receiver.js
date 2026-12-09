#!/usr/bin/env node
'use strict';
/**
 * Receptor MLLP de prueba: escucha, muestra cada mensaje y responde con un ACK.
 * Sirve para probar el emisor sin tener Mirth levantado.
 *
 * Uso: node mock-receiver.js [--port 6661] [--reject ORU]
 *   --reject <texto>  responde AE a los mensajes cuyo MSH-9 contenga ese texto
 */
const net = require('node:net');
const { deframe, frame, readHeader, buildAck } = require('./mllp');

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const port = Number(opt('--port', process.env.MLLP_PORT || 6661));
const reject = opt('--reject', null);

const server = net.createServer((socket) => {
  const peer = `${socket.remoteAddress}:${socket.remotePort}`;
  console.log(`Conexión de ${peer}`);
  let buf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    const { messages, rest } = deframe(buf);
    buf = rest;
    for (const msg of messages) {
      let ack;
      try {
        const { type, controlId } = readHeader(msg);
        const segs = msg.split('\r').filter(Boolean).map((s) => s.slice(0, 3));
        const code = reject && type.includes(reject) ? 'AE' : 'AA';
        console.log(`  <- ${type} id=${controlId} segmentos=[${segs.join(',')}]  -> ${code}`);
        ack = buildAck(msg, code, code === 'AA' ? '' : `Rechazo simulado para ${reject}`);
      } catch (e) {
        console.log(`  <- mensaje no válido: ${e.message}`);
        continue;
      }
      socket.write(frame(ack));
    }
  });
  socket.on('close', () => console.log(`Desconexión de ${peer}`));
  socket.on('error', (e) => console.log(`Error en ${peer}: ${e.message}`));
});

server.listen(port, () => console.log(`Receptor MLLP de prueba escuchando en el puerto ${port}`));
