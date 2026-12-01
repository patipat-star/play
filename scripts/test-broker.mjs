// MQTT broker ในเครื่อง (WebSocket) สำหรับทดสอบระบบออนไลน์แบบอัตโนมัติ
import { Aedes } from 'aedes';
import { createServer } from 'node:http';
import { WebSocketServer, createWebSocketStream } from 'ws';
const port = Number(process.argv[2] ?? 8883);
const aedes = await Aedes.createBroker();
const server = createServer();
const wss = new WebSocketServer({ server });
wss.on('connection', (ws) => aedes.handle(createWebSocketStream(ws)));
server.listen(port, () => console.log('broker ws://localhost:' + port));
