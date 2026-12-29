const levels = {
  connecting: 'info',
  ready: 'info',
  draining: 'info',
  open: 'info',
  room_open: 'info',
  room_close: 'info',
  http_error: 'error',
  auth_error: 'error',
  database_error: 'error',
  redis_error: 'error',
  journal_deferred: 'error',
  apply_deferred: 'error',
  delivery_error: 'error',
  startup_error: 'error',
  shutdown_error: 'error',
  shutdown_timeout: 'error',
  uncaught_exception: 'error',
  unhandled_rejection: 'error',
} as const;
type Context = { request?: string; room?: string; status?: number; code?: string };
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

/** Write only server-generated event fields. Never serialize an error, URL, headers or a client-supplied identifier. */
export function log(event: keyof typeof levels, { request, room, status, code }: Context = {}) {
  const level = levels[event];
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    event,
    request: request && uuid.test(request) ? request : undefined,
    room: room && (/^[a-zA-Z0-9_-]{9}$/.test(room) || uuid.test(room)) ? room : undefined,
    status: status && Number.isInteger(status) && status >= 100 && status < 600 ? status : undefined,
    code:
      code &&
      /^(?:[0-9]{2}[0-9A-Z]{3}|CONNECTION|REJECTED|INTERNAL|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|EHOSTUNREACH|ENOTFOUND)$/.test(
        code,
      )
        ? code
        : undefined,
  });
  if (level === 'error') console.error(line);
  else console.log(line);
}
