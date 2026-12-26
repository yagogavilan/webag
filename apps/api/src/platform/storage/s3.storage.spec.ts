import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { S3ObjectStorage, type S3Options } from './s3.storage.js';

/**
 * BUG-051 / DEC-168: em produção o endereço público do armazenamento recusa PUT e DELETE (nginx). Gravar, ler e apagar têm de
 * ir pela rede interna; só o que o navegador ou o app recebem (links assinados e URL pública) usa o endereço público.
 * Dois servidores HTTP de verdade: o "público" imita o nginx (403 em PUT/DELETE), o "interno" aceita.
 */
describe('S3ObjectStorage com endereço interno', () => {
  const seen: { server: 'public' | 'internal'; method: string; path: string }[] = [];
  const servers: Server[] = [];
  let publicUrl = '';
  let internalUrl = '';

  const listen = async (name: 'public' | 'internal'): Promise<string> => {
    const server = createServer((req, res) => {
      seen.push({ server: name, method: req.method!, path: new URL(req.url!, 'http://x').pathname });
      req.resume();
      req.on('end', () => {
        if (name === 'public' && (req.method === 'PUT' || req.method === 'DELETE')) return res.writeHead(403).end();
        if (req.method === 'GET') return res.writeHead(200, { 'content-type': 'image/webp' }).end('bytes');
        return res.writeHead(req.method === 'DELETE' ? 204 : 200).end();
      });
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };

  const options = (): S3Options => ({
    endpoint: publicUrl,
    internalEndpoint: internalUrl,
    region: 'us-east-1',
    accessKey: 'key',
    secretKey: 'secret',
    bucketPublic: 'pub',
    bucketPrivate: 'priv',
    publicUrl: `${publicUrl}/pub`,
    forcePathStyle: true,
  });

  beforeAll(async () => {
    publicUrl = await listen('public');
    internalUrl = await listen('internal');
  });
  afterAll(() => servers.forEach((s) => s.close()));
  beforeEach(() => seen.splice(0));

  it('grava, lê e apaga pelo endereço interno, nunca pelo público', async () => {
    const storage = new S3ObjectStorage(options());

    await storage.putObject('public', 'media/a/400.webp', Buffer.from('x'), 'image/webp');
    expect(await storage.getObject('private', 'uploads/a', { maxBytes: 100 })).toEqual(Buffer.from('bytes'));
    await storage.deleteObject('private', 'uploads/a');

    expect(seen).toEqual([
      { server: 'internal', method: 'PUT', path: '/pub/media/a/400.webp' },
      { server: 'internal', method: 'GET', path: '/priv/uploads/a' },
      { server: 'internal', method: 'DELETE', path: '/priv/uploads/a' },
    ]);
  });

  it('links assinados e URL pública continuam no endereço público', async () => {
    const storage = new S3ObjectStorage(options());

    const post = await storage.presignedPost('private', 'uploads/a', { contentType: 'image/jpeg', maxBytes: 10, expiresSeconds: 60 });
    const get = await storage.presignedGetUrl('private', 'uploads/a', { expiresSeconds: 60, contentType: 'image/jpeg' });

    expect(new URL(post.url).origin).toBe(publicUrl);
    expect(new URL(get).origin).toBe(publicUrl);
    expect(storage.publicUrl('media/a/400.webp')).toBe(`${publicUrl}/pub/media/a/400.webp`);
    expect(seen).toEqual([]);
  });

  it('sem endereço interno (R2/S3) usa o mesmo endereço para tudo', async () => {
    const storage = new S3ObjectStorage({ ...options(), internalEndpoint: undefined, endpoint: internalUrl });

    await storage.putObject('private', 'uploads/b', Buffer.from('x'), 'image/webp');

    expect(seen).toEqual([{ server: 'internal', method: 'PUT', path: '/priv/uploads/b' }]);
  });
});

/**
 * DT-130: o SDK não tem prazo por padrão. Um storage que aceita a conexão e não anda prendia o `complete` (e a vaga da fila de imagens) até reiniciar.
 * Servidor HTTP de verdade, com os três jeitos de travar.
 */
describe('S3ObjectStorage com armazenamento travado', () => {
  let server: Server;
  let endpoint = '';
  const timers: NodeJS.Timeout[] = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      req.resume();
      if (req.url!.includes('mudo')) return; // nunca responde
      res.writeHead(200, { 'content-type': 'image/webp', 'content-length': '1000' });
      res.write('a'); // cabeçalhos e o começo do corpo, depois para
      if (req.url!.includes('gotejando')) timers.push(setInterval(() => res.write('a'), 50)); // nunca fica ocioso, nunca termina
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    timers.forEach(clearInterval);
    server.closeAllConnections();
    server.close();
  });

  const storage = (timeouts: S3Options['timeouts']) =>
    new S3ObjectStorage({ endpoint, region: 'us-east-1', accessKey: 'key', secretKey: 'secret', bucketPublic: 'pub', bucketPrivate: 'priv', publicUrl: endpoint, forcePathStyle: true, timeouts });
  const idle = { connectMs: 500, idleMs: 200, totalMs: 5_000 };
  const total = { connectMs: 500, idleMs: 2_000, totalMs: 600 };

  it.each([
    ['sem resposta (leitura)', (s: S3ObjectStorage) => s.getObject('private', 'mudo', { maxBytes: 2000 })],
    ['sem resposta (gravação)', (s: S3ObjectStorage) => s.putObject('private', 'mudo', Buffer.from('x'), 'image/webp')],
    ['sem resposta (exclusão)', (s: S3ObjectStorage) => s.deleteObject('private', 'mudo')],
    ['corpo parado no meio', (s: S3ObjectStorage) => s.getObject('private', 'parado', { maxBytes: 2000 })],
  ])('%s: falha em vez de esperar para sempre', async (_name, call) => {
    await expect(call(storage(total))).rejects.toThrow();
  });

  it('inatividade corta antes do prazo total', async () => {
    const started = Date.now();
    await expect(storage(idle).getObject('private', 'parado', { maxBytes: 2000 })).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(idle.totalMs);
  });

  it('corpo gotejando, que nunca fica ocioso, é cortado pelo prazo total', async () => {
    await expect(storage(total).getObject('private', 'gotejando', { maxBytes: 2000 })).rejects.toThrow();
  });
});
