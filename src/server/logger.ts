export interface LogEntry {
  level: 'info' | 'warn' | 'error';
  timestamp: string;
  requestId: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  errorCode?: string;
}

export interface ServerLogger {
  log(entry: LogEntry): void;
}

const SENSITIVE_PATH_PATTERNS = [
  /token/i,
  /secret/i,
  /password/i,
  /authorization/i,
  /assignment/i
];

export function sanitizeLogPath(rawPath: string): string {
  const pathOnly = rawPath.split('?')[0];
  return pathOnly
    .split('/')
    .map(segment => {
      if (segment.length > 36 && SENSITIVE_PATH_PATTERNS.some(re => re.test(pathOnly))) {
        return '[redacted]';
      }
      return segment;
    })
    .join('/');
}

export const defaultServerLogger: ServerLogger = {
  log(entry: LogEntry): void {
    const safeEntry: LogEntry = {
      level: entry.level,
      timestamp: entry.timestamp,
      requestId: entry.requestId,
      method: entry.method,
      path: sanitizeLogPath(entry.path),
      status: entry.status,
      durationMs: entry.durationMs,
      ...(entry.errorCode ? { errorCode: entry.errorCode } : {})
    };
    const line = JSON.stringify(safeEntry);
    if (entry.level === 'error') {
      console.error(line);
    } else {
      console.log(line);
    }
  }
};
