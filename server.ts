import express from 'express';
import { createServer } from 'http';
import fs from 'fs';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { getOrBuildProjectZip, getOrBuildStandaloneHtml } from './server-utils/downloadBuilder.ts';

const app = express();
app.set('trust proxy', true);
const httpServer = createServer(app);

app.use(express.json({ limit: '15mb' }));

// Basic security headers without breaking iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

interface OnlineUser {
  socketId: string;
  userId: string;
  name: string;
  handle: string;
  avatar: string;
  isVerified: boolean;
  phoneVerified: boolean;
  interests: string[];
  showOnlineStatus: boolean;
}

interface LiveRoom {
  streamId: string;
  hostUserId: string;
  hostSocket: WebSocket;
  hostName: string;
  hostHandle: string;
  hostAvatar: string;
  title: string;
  category: string;
  startedAt: string;
  likesCount: number;
  viewers: Set<WebSocket>;
  viewerUserIds: Map<WebSocket, string>;
}

interface ClientMeta {
  socketId: string;
  isAlive: boolean;
  missedHeartbeats: number;
  user?: OnlineUser;
}

const clients = new Map<WebSocket, ClientMeta>();
const liveRooms = new Map<string, LiveRoom>();

// WebSocket Server attached to the HTTP server on port 3000
const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 4 * 1024 * 1024 });

function safeSend(ws: WebSocket, data: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(data));
    } catch {
      // Ignore closed socket send errors
    }
  }
}

function broadcastAll(data: unknown, excludeSocket?: WebSocket) {
  const payload = JSON.stringify(data);
  for (const [client] of clients.entries()) {
    if (client !== excludeSocket && client.readyState === WebSocket.OPEN) {
      try {
        client.send(payload);
      } catch {
        // Ignore send errors
      }
    }
  }
}

function sendToUser(targetUserId: string, data: unknown, excludeSocket?: WebSocket) {
  const payload = JSON.stringify(data);
  for (const [client, meta] of clients.entries()) {
    if (
      client !== excludeSocket &&
      meta.user?.userId === targetUserId &&
      client.readyState === WebSocket.OPEN
    ) {
      try {
        client.send(payload);
      } catch {
        // Ignore send errors
      }
    }
  }
}

function broadcastOnlineUsers() {
  const visibleUsers: OnlineUser[] = [];
  for (const meta of clients.values()) {
    if (meta.user && meta.user.showOnlineStatus !== false) {
      visibleUsers.push(meta.user);
    }
  }
  const uniqueUsers = Array.from(new Map(visibleUsers.map((u) => [u.userId, u])).values());
  broadcastAll({
    type: 'presence:update',
    users: uniqueUsers,
  });
}

function getLiveRoomsSummary() {
  return Array.from(liveRooms.values()).map((room) => ({
    streamId: room.streamId,
    hostUserId: room.hostUserId,
    hostName: room.hostName,
    hostHandle: room.hostHandle,
    hostAvatar: room.hostAvatar,
    title: room.title,
    category: room.category,
    startedAt: room.startedAt,
    likesCount: room.likesCount,
    viewersCount: room.viewers.size,
  }));
}

function broadcastLiveRoomsList() {
  broadcastAll({
    type: 'live:rooms',
    rooms: getLiveRoomsSummary(),
  });
}

function leaveAllLiveRooms(ws: WebSocket) {
  let roomsChanged = false;
  for (const [streamId, room] of liveRooms.entries()) {
    if (room.hostSocket === ws) {
      // Host disconnected -> notify viewers stream ended
      for (const viewer of room.viewers) {
        safeSend(viewer, { type: 'live:ended', streamId });
      }
      liveRooms.delete(streamId);
      roomsChanged = true;
    } else if (room.viewers.has(ws)) {
      const viewerId = room.viewerUserIds.get(ws);
      room.viewers.delete(ws);
      room.viewerUserIds.delete(ws);
      safeSend(room.hostSocket, {
        type: 'live:viewer-left',
        streamId,
        viewerId,
        viewersCount: room.viewers.size,
      });
      for (const viewer of room.viewers) {
        safeSend(viewer, {
          type: 'live:viewer-count',
          streamId,
          viewersCount: room.viewers.size,
        });
      }
      roomsChanged = true;
    }
  }
  if (roomsChanged) {
    broadcastLiveRoomsList();
  }
}

// Heartbeat interval with background grace window (3 missed checks = ~75-100s)
const heartbeatInterval = setInterval(() => {
  for (const [ws, meta] of clients.entries()) {
    if (!meta.isAlive) {
      meta.missedHeartbeats += 1;
      if (meta.missedHeartbeats >= 3) {
        leaveAllLiveRooms(ws);
        clients.delete(ws);
        ws.terminate();
        broadcastOnlineUsers();
        continue;
      }
    } else {
      meta.missedHeartbeats = 0;
    }
    meta.isAlive = false;
    try {
      ws.ping();
    } catch {
      // Ignore ping error
    }
  }
}, 25000);

wss.on('close', () => {
  clearInterval(heartbeatInterval);
});

wss.on('connection', (ws) => {
  const socketId = `sock_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  clients.set(ws, { socketId, isAlive: true, missedHeartbeats: 0 });

  // Send active live rooms immediately on connect
  safeSend(ws, {
    type: 'live:rooms',
    rooms: getLiveRoomsSummary(),
  });

  ws.on('pong', () => {
    const meta = clients.get(ws);
    if (meta) {
      meta.isAlive = true;
      meta.missedHeartbeats = 0;
    }
  });

  ws.on('message', (messageRaw) => {
    try {
      const data = JSON.parse(messageRaw.toString());
      const senderMeta = clients.get(ws);
      if (!senderMeta) return;
      senderMeta.isAlive = true;
      senderMeta.missedHeartbeats = 0;

      switch (data.type) {
        case 'ping': {
          safeSend(ws, { type: 'pong', ts: Date.now() });
          break;
        }

        case 'user:identify': {
          if (!data.user?.id) break;
          senderMeta.user = {
            socketId: senderMeta.socketId,
            userId: String(data.user.id),
            name: String(data.user.name || 'مستخدم وصول'),
            handle: String(data.user.handle || '@user'),
            avatar: String(data.user.avatar || ''),
            isVerified: Boolean(data.user.isVerified),
            phoneVerified: Boolean(data.user.phoneVerified),
            interests: Array.isArray(data.user.interests) ? data.user.interests : [],
            showOnlineStatus: data.user.showOnlineStatus !== false,
          };
          broadcastOnlineUsers();
          safeSend(ws, { type: 'live:rooms', rooms: getLiveRoomsSummary() });
          break;
        }

        case 'chat:send': {
          const msg = data.message;
          if (!msg || !msg.recipientId) break;
          sendToUser(msg.recipientId, {
            type: 'chat:message',
            message: msg,
          }, ws);
          break;
        }

        case 'chat:group:send': {
          const msg = data.message;
          const groupId = String(data.groupId || msg?.groupId || '');
          const memberIds: string[] = Array.isArray(data.memberIds) ? data.memberIds : [];
          if (!msg || !groupId || memberIds.length === 0) break;
          const uniqueTargets = Array.from(
            new Set(memberIds.map((id) => String(id)).filter((id) => id && id !== senderMeta.user?.userId))
          );
          uniqueTargets.slice(0, 100).forEach((memberId) => {
            sendToUser(
              memberId,
              {
                type: 'chat:group:message',
                groupId,
                groupName: typeof data.groupName === 'string' ? data.groupName.slice(0, 80) : '',
                message: msg,
              },
              ws
            );
          });
          break;
        }

        case 'chat:typing': {
          if (!data.targetUserId || !senderMeta.user) break;
          sendToUser(data.targetUserId, {
            type: 'chat:typing',
            senderId: senderMeta.user.userId,
            isTyping: Boolean(data.isTyping),
          }, ws);
          break;
        }

        // 1-on-1 WebRTC Calling Signaling
        case 'call:ring': {
          if (!data.targetUserId) break;
          sendToUser(data.targetUserId, {
            type: 'call:incoming',
            caller: data.caller,
            callType: data.callType === 'video' ? 'video' : 'audio',
          }, ws);
          break;
        }

        case 'call:accepted': {
          if (!data.targetUserId) break;
          sendToUser(data.targetUserId, {
            type: 'call:accepted',
            peerId: senderMeta.user?.userId,
          }, ws);
          break;
        }

        case 'webrtc:signal': {
          if (!data.targetUserId) break;
          sendToUser(data.targetUserId, {
            type: 'webrtc:signal',
            senderId: data.senderId || senderMeta.user?.userId,
            signal: data.signal,
            callType: data.callType,
          }, ws);
          break;
        }

        case 'call:end': {
          if (!data.targetUserId) break;
          sendToUser(data.targetUserId, {
            type: 'call:ended',
            senderId: senderMeta.user?.userId,
          }, ws);
          break;
        }

        // Live Broadcast Rooms & WebRTC Multi-Viewer Signaling
        case 'live:start': {
          const streamId = String(data.streamId || `live_${Date.now()}`);
          const hostUser = senderMeta.user;
          const room: LiveRoom = {
            streamId,
            hostUserId: String(data.hostUserId || hostUser?.userId || ''),
            hostSocket: ws,
            hostName: String(data.hostName || hostUser?.name || 'مستخدم وصول'),
            hostHandle: String(data.hostHandle || hostUser?.handle || '@user'),
            hostAvatar: String(data.hostAvatar || hostUser?.avatar || ''),
            title: String(data.title || 'بث مباشر الآن'),
            category: String(data.category || 'عام'),
            startedAt: new Date().toISOString(),
            likesCount: 0,
            viewers: new Set(),
            viewerUserIds: new Map(),
          };
          liveRooms.set(streamId, room);
          broadcastLiveRoomsList();
          break;
        }

        case 'live:stop': {
          const streamId = String(data.streamId || '');
          const room = liveRooms.get(streamId);
          if (room && (room.hostSocket === ws || room.hostUserId === senderMeta.user?.userId)) {
            for (const viewer of room.viewers) {
              safeSend(viewer, { type: 'live:ended', streamId });
            }
            liveRooms.delete(streamId);
            broadcastLiveRoomsList();
          }
          break;
        }

        case 'live:join': {
          const streamId = String(data.streamId || '');
          const room = liveRooms.get(streamId);
          if (!room) {
            safeSend(ws, { type: 'live:ended', streamId });
            break;
          }
          const viewerId = String(data.viewerId || senderMeta.user?.userId || senderMeta.socketId);
          room.viewers.add(ws);
          room.viewerUserIds.set(ws, viewerId);

          // Notify host to initiate WebRTC peer offer for this viewer
          safeSend(room.hostSocket, {
            type: 'live:viewer-joined',
            streamId,
            viewerId,
            viewerName: senderMeta.user?.name || 'مشاهد',
            viewersCount: room.viewers.size,
          });

          // Broadcast updated viewer count
          const countPayload = {
            type: 'live:viewer-count',
            streamId,
            viewersCount: room.viewers.size,
          };
          safeSend(room.hostSocket, countPayload);
          for (const viewer of room.viewers) {
            safeSend(viewer, countPayload);
          }
          broadcastLiveRoomsList();
          break;
        }

        case 'live:leave': {
          const streamId = String(data.streamId || '');
          const room = liveRooms.get(streamId);
          if (room && room.viewers.has(ws)) {
            const viewerId = room.viewerUserIds.get(ws);
            room.viewers.delete(ws);
            room.viewerUserIds.delete(ws);
            safeSend(room.hostSocket, {
              type: 'live:viewer-left',
              streamId,
              viewerId,
              viewersCount: room.viewers.size,
            });
            for (const viewer of room.viewers) {
              safeSend(viewer, {
                type: 'live:viewer-count',
                streamId,
                viewersCount: room.viewers.size,
              });
            }
            broadcastLiveRoomsList();
          }
          break;
        }

        case 'live:signal': {
          const streamId = String(data.streamId || '');
          const room = liveRooms.get(streamId);
          if (!room) break;
          const targetUserId = String(data.targetUserId || '');
          if (ws === room.hostSocket) {
            // Host -> specific viewer
            for (const [viewerWs, vId] of room.viewerUserIds.entries()) {
              if (vId === targetUserId) {
                safeSend(viewerWs, {
                  type: 'live:signal',
                  streamId,
                  senderId: room.hostUserId,
                  signal: data.signal,
                });
              }
            }
          } else {
            // Viewer -> host
            const viewerId = room.viewerUserIds.get(ws) || senderMeta.user?.userId || senderMeta.socketId;
            safeSend(room.hostSocket, {
              type: 'live:signal',
              streamId,
              senderId: viewerId,
              signal: data.signal,
            });
          }
          break;
        }

        case 'live:chat': {
          const streamId = String(data.streamId || '');
          const room = liveRooms.get(streamId);
          const payload = {
            type: 'live:chat',
            streamId,
            comment: data.comment,
          };
          if (room) {
            safeSend(room.hostSocket, payload);
            for (const viewer of room.viewers) {
              if (viewer !== ws) safeSend(viewer, payload);
            }
          } else {
            broadcastAll(payload, ws);
          }
          break;
        }

        case 'live:like': {
          const streamId = String(data.streamId || '');
          const room = liveRooms.get(streamId);
          if (room) {
            room.likesCount += 1;
            const payload = {
              type: 'live:like',
              streamId,
              likesCount: room.likesCount,
            };
            safeSend(room.hostSocket, payload);
            for (const viewer of room.viewers) {
              safeSend(viewer, payload);
            }
          }
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('WebSocket message parsing error:', err);
    }
  });

  ws.on('close', () => {
    leaveAllLiveRooms(ws);
    clients.delete(ws);
    broadcastOnlineUsers();
  });
});

// REST API Health & Server Status
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    connectedClients: clients.size,
    activeLiveStreams: liveRooms.size,
    timestamp: new Date().toISOString(),
  });
});

app.get('/manifest.webmanifest', (req, res) => {
  const manifestPath = path.join(process.cwd(), 'public', 'manifest.webmanifest');
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(manifestPath);
});

app.get('/bg-sw.js', (_req, res) => {
  const swPath = path.join(process.cwd(), 'public', 'bg-sw.js');
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Service-Worker-Allowed', '/');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(swPath);
});

app.get('/api/live/rooms', (_req, res) => {
  res.json({ rooms: getLiveRoomsSummary() });
});

app.get(
  ['/wusool-app.html', '/wusool-app-v2.html', '/wusool-app.zip', '/wusool-app-v2.zip'],
  async (req, res) => {
    try {
      const isZip = req.path.endsWith('.zip');
      const rootDir = process.cwd();
      const filePath = isZip
        ? await getOrBuildProjectZip(rootDir)
        : await getOrBuildStandaloneHtml(rootDir);
      const downloadName = isZip ? 'wusool-app-v2.zip' : 'wusool-app-v2.html';

      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('X-Wusool-Download', '1');
      res.setHeader('Access-Control-Expose-Headers', 'X-Wusool-Download, Content-Disposition');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('Content-Type', isZip ? 'application/zip' : 'text/html; charset=utf-8');
      res.setHeader('Content-Length', fs.statSync(filePath).size);
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      console.error('Download build error:', err);
      res.status(500).json({ error: 'Failed to prepare download bundle' });
    }
  }
);

async function startServer() {
  const isDev = process.env.NODE_ENV !== 'production';

  if (isDev) {
    process.env.DISABLE_HMR = 'true';
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      appType: 'spa',
    });

    // HMR is disabled in AI Studio; provide Vite client runtime helpers without opening a failing HMR WebSocket
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript');
      res.send(`
export class ErrorOverlay extends HTMLElement {}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) {
  return url;
}
`);
    });

    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (_req, res) => {
      res.sendFile('dist/index.html', { root: '.' });
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Wusool Server & WebSocket running on http://0.0.0.0:${port}`);
  });
}

startServer();
