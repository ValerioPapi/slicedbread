// Free port and shutdown of the test service. The MCP server starts the service
// detached and leaves it on: a later test on the same port would use the old one,
// with the previous code and data.
import { execFileSync } from 'node:child_process';
import net from 'node:net';

/** A port nobody is listening on. */
export function freePort(): Promise<string> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as net.AddressInfo;
      srv.close(() => resolve(String(port)));
    });
  });
}

/** Stops the process listening on the port (the service started by the MCP server). */
export function stopService(port: string): void {
  let out = '';
  try {
    out = execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' });
  } catch {
    return; // nobody listening
  }
  for (const pid of out.split('\n').map(Number).filter(Boolean)) {
    try {
      process.kill(pid);
    } catch {
      /* already closed */
    }
  }
}
