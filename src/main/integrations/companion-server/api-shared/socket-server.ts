import { Server } from "socket.io";

function isSocketServer(value: unknown): value is Server {
  return value instanceof Server;
}

export function socketServer(server: { io?: unknown }): Server {
  const io: unknown = server.io;
  if (!isSocketServer(io)) throw new Error("Companion socket server is unavailable");
  return io;
}
