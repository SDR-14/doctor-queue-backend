const WebSocket = require('ws');

/**
 * Real-Time Event-Driven WebSocket Service
 * Manages active WebSocket client connections and broadcasts live updates.
 */

class WebSocketService {
  constructor() {
    this.wss = null;
    this.clients = new Set();
  }

  init(server) {
    this.wss = new WebSocket.Server({ server });
    this.wss.on('connection', (ws) => {
      this.clients.add(ws);
      console.log('[WebSocket] Client connected. Active clients:', this.clients.size);

      ws.on('close', () => {
        this.clients.delete(ws);
        console.log('[WebSocket] Client disconnected. Active clients:', this.clients.size);
      });
    });
    console.log('[WebSocket] Server attached and listening for real-time queue events.');
  }

  broadcast(type, payload) {
    if (!this.wss) return;
    const message = JSON.stringify({
      type,
      payload,
      timestamp: new Date().toISOString()
    });

    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }
}

module.exports = new WebSocketService();
