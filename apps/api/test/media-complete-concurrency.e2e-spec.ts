import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { MAX_COMPLETES_IN_FLIGHT, MAX_COMPLETES_PER_USER, MediaService } from '../src/modules/media/media.service.js';
import { mediaAssets } from '../src/platform/database/schema.js';
import { S3ObjectStorage } from '../src/platform/storage/s3.storage.js';
import { bearer, createTestApp, type TestContext } from './helpers/app.js';
import { createCustomer, createMerchant, createStoreViaApi, ensureLegalDocs, jpegBuffer, memoryStorage } from './helpers/fixtures.js';

type User = Awaited<ReturnType<typeof createCustomer>>;

/** BUG-067 e SEC-246/DT-128: `complete` repetido ou simultâneo processa uma vez só, nunca apaga foto válida, e a fila tem teto sem descartar o envio. */
describe('POST /v1/uploads/{id}/complete: repetição, concorrência e teto', () => {
  let ctx: TestContext;
  let photo: Buffer;

  beforeAll(async () => {
    ctx = await createTestApp();
    await ensureLegalDocs(ctx);
    photo = await jpegBuffer(600, 400);
  });
  afterAll(async () => {
    await ctx.close();
  });
  beforeEach(async () => {
    await ctx.redis.flushdb(); // limite por IP do upload
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Upload de foto de troca (cliente) já enviado ao armazenamento, sem `complete`. */
  async function sent(user: User, body: Buffer = photo) {
    const created = await ctx.http.post('/v1/uploads').set(bearer(user.accessToken)).send({ purpose: 'exchange_photo', contentType: 'image/jpeg', sizeBytes: body.length }).expect(201);
    const { id, upload } = created.body as { id: string; upload: { fields: { key: string } } };
    expect(memoryStorage(ctx).upload('private', upload.fields.key, body, 'image/jpeg')).toBe(204);
    return { id, key: upload.fields.key };
  }
  /** supertest só dispara no `then`: chamar já começa a requisição. */
  const complete = (user: User, id: string) =>
    ctx.http
      .post(`/v1/uploads/${id}/complete`)
      .set(bearer(user.accessToken))
      .send({})
      .then((r) => r);
  const row = async (id: string) => (await ctx.db.select().from(mediaAssets).where(eq(mediaAssets.id, id)))[0]!;

  /** Segura a leitura ou a gravação no armazenamento até `open()`. */
  function hold(method: 'getObject' | 'putObject') {
    const storage: unknown = memoryStorage(ctx);
    const target = storage as Record<typeof method, (...args: unknown[]) => Promise<unknown>>;
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const original = target[method].bind(target);
    const spy = vi.spyOn(target, method).mockImplementation(async (...args) => {
      await gate;
      return original(...args);
    });
    return { spy, open };
  }

  it('2º complete DEPOIS de o original virar WebP não recusa nem apaga a foto (BUG-067)', async () => {
    const user = await createCustomer(ctx);
    const { id, key } = await sent(user);
    const storage = memoryStorage(ctx);
    const realPut = storage.putObject.bind(storage);
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    // Grava o WebP por cima do original e segura a 1ª chamada com o asset ainda `pending`: a janela do bug.
    const put = vi.spyOn(storage, 'putObject').mockImplementation(async (...args) => {
      await realPut(...args);
      await gate;
    });
    const service: unknown = ctx.app.get(MediaService);
    const owned = vi.spyOn(service as { ownedAsset: (...args: unknown[]) => Promise<unknown> }, 'ownedAsset');

    const first = complete(user, id);
    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    const second = complete(user, id);
    await vi.waitFor(() => expect(owned.mock.settledResults.filter((r) => r.type === 'fulfilled')).toHaveLength(2));
    open();

    const [a, b] = await Promise.all([first, second]);
    expect([a.status, a.body.status, b.status, b.body.status]).toEqual([200, 'ready', 200, 'ready']);
    expect((await row(id)).status).toBe('ready');
    expect(storage.has('private', key)).toBe(true);
  });

  it('5 complete simultâneos do mesmo asset leem e processam uma vez só, e todos recebem o mesmo resultado (SEC-246)', async () => {
    const user = await createCustomer(ctx);
    const { id } = await sent(user);
    const read = hold('getObject');
    const calls = Array.from({ length: 5 }, () => complete(user, id));
    await vi.waitFor(() => expect(read.spy).toHaveBeenCalled());
    read.open();
    const results = await Promise.all(calls);
    expect(results.map((r) => [r.status, r.body.status])).toEqual(Array.from({ length: 5 }, () => [200, 'ready']));
    expect(read.spy).toHaveBeenCalledTimes(1);
  });

  it('recusa simultânea: uma leitura, uma exclusão, e todos recebem o mesmo motivo', async () => {
    const user = await createCustomer(ctx);
    const { id, key } = await sent(user, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'));
    const read = hold('getObject');
    const remove = vi.spyOn(memoryStorage(ctx), 'deleteObject');
    const service: unknown = ctx.app.get(MediaService);
    const owned = vi.spyOn(service as { ownedAsset: (...args: unknown[]) => Promise<unknown> }, 'ownedAsset');
    const calls = [complete(user, id), complete(user, id)];
    // A leitura só é liberada com as 2 chamadas dentro: se a 2ª chegasse depois da recusa, responderia 200 `rejected` (teste instável).
    await vi.waitFor(() => expect(read.spy).toHaveBeenCalled());
    await vi.waitFor(() => expect(owned.mock.settledResults.filter((r) => r.type === 'fulfilled')).toHaveLength(2));
    read.open();
    const results = await Promise.all(calls);
    expect(results.map((r) => [r.status, r.body.code])).toEqual([[422, 'UPLOAD_REJECTED'], [422, 'UPLOAD_REJECTED']]);
    expect(read.spy).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect((await row(id)).status).toBe('rejected');
    expect(memoryStorage(ctx).has('private', key)).toBe(false);
  });

  it('asset reservado no banco (outro processo): 503 com Retry-After sem tocar no arquivo; reserva vencida é retomada', async () => {
    const user = await createCustomer(ctx);
    const { id, key } = await sent(user);
    await ctx.db.update(mediaAssets).set({ processingUntil: new Date(Date.now() + 60_000) }).where(eq(mediaAssets.id, id));
    const read = vi.spyOn(memoryStorage(ctx), 'getObject');
    const busy = await complete(user, id);
    expect([busy.status, busy.body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
    expect(Number(busy.headers['retry-after'])).toBeGreaterThan(0);
    expect(read).not.toHaveBeenCalled();
    expect((await row(id)).status).toBe('pending');
    expect(memoryStorage(ctx).has('private', key)).toBe(true);

    await ctx.db.update(mediaAssets).set({ processingUntil: new Date(Date.now() - 1_000) }).where(eq(mediaAssets.id, id));
    expect((await complete(user, id)).body.status).toBe('ready');
    expect((await row(id)).processingUntil).toBeNull();
  });

  it('falha passageira ao gravar a variante: a reserva é solta e a repetição conclui, sem recusar nem apagar a foto (BUG-067)', async () => {
    const merchant = await createMerchant(ctx);
    const { id: storeId } = await createStoreViaApi(ctx, merchant);
    const storage = memoryStorage(ctx);
    const created = await ctx.http.post('/v1/uploads').set(bearer(merchant.accessToken)).send({ storeId, purpose: 'product_image', contentType: 'image/jpeg', sizeBytes: photo.length }).expect(201);
    const { id, upload } = created.body as { id: string; upload: { fields: { key: string } } };
    expect(storage.upload('private', upload.fields.key, photo, 'image/jpeg')).toBe(204);

    const realPut = storage.putObject.bind(storage);
    let fail = true;
    vi.spyOn(storage, 'putObject').mockImplementation(async (bucket, ...rest) => {
      if (bucket === 'public' && fail) {
        fail = false;
        throw new Error('storage fora');
      }
      await realPut(bucket, ...rest);
    });
    expect((await complete(merchant, id)).status).toBe(500);
    expect(await row(id)).toMatchObject({ status: 'pending', processingUntil: null });
    expect(storage.has('private', upload.fields.key)).toBe(true);
    const retry = await complete(merchant, id);
    expect([retry.status, retry.body.status, retry.body.contentType]).toEqual([200, 'ready', 'image/webp']);
  });

  it('fila cheia: teto por conta e global com 503, nada é descartado e a repetição conclui', async () => {
    const users = await Promise.all(Array.from({ length: Math.floor(MAX_COMPLETES_IN_FLIGHT / MAX_COMPLETES_PER_USER) + 1 }, () => createCustomer(ctx)));
    const [first, second, third] = users as [User, User, User];
    const uploads = async (user: User, n: number) => {
      const list = [];
      for (let i = 0; i < n; i++) list.push(await sent(user));
      return list;
    };
    const mine = await uploads(first, MAX_COMPLETES_PER_USER + 1);
    const theirs = await uploads(second, MAX_COMPLETES_PER_USER);
    const [late] = await uploads(third, 1);
    const read = hold('getObject');
    const service: unknown = ctx.app.get(MediaService);
    (service as { busyLog: Map<string, unknown> }).busyLog.clear();
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const running = mine.slice(0, MAX_COMPLETES_PER_USER).map((u) => complete(first, u.id));
    await vi.waitFor(() => expect(read.spy).toHaveBeenCalledTimes(MAX_COMPLETES_PER_USER));
    const overUser = mine[MAX_COMPLETES_PER_USER]!;
    const refusedByUser = await complete(first, overUser.id);
    expect([refusedByUser.status, refusedByUser.body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
    const busyWarnings = () => warn.mock.calls.map(([first]) => first as unknown);
    expect(busyWarnings()).toContainEqual(expect.objectContaining({ event: 'media.complete_busy', reason: 'user_limit', inFlight: MAX_COMPLETES_PER_USER }));

    running.push(...theirs.map((u) => complete(second, u.id)));
    await vi.waitFor(() => expect(read.spy).toHaveBeenCalledTimes(MAX_COMPLETES_IN_FLIGHT));
    const refusedGlobal = await complete(third, late!.id);
    expect([refusedGlobal.status, refusedGlobal.body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
    expect(busyWarnings()).toContainEqual(expect.objectContaining({ event: 'media.complete_busy', reason: 'process_limit', inFlight: MAX_COMPLETES_IN_FLIGHT }));
    expect(Number(refusedGlobal.headers['retry-after'])).toBeGreaterThan(0);
    expect(read.spy).toHaveBeenCalledTimes(MAX_COMPLETES_IN_FLIGHT); // o recusado não baixou o arquivo

    read.open();
    expect((await Promise.all(running)).map((r) => r.body.status)).toEqual(Array.from({ length: MAX_COMPLETES_IN_FLIGHT }, () => 'ready'));
    for (const [user, upload] of [[first, overUser], [third, late!]] as const) {
      expect(await row(upload.id)).toMatchObject({ status: 'pending', processingUntil: null });
      expect(memoryStorage(ctx).has('private', upload.key)).toBe(true);
      expect((await complete(user, upload.id)).body.status).toBe('ready');
    }
  });

  it('outro usuário durante a reserva do dono: 404 sem efeito, e a conclusão do dono não muda', async () => {
    const [owner, other] = await Promise.all([createCustomer(ctx), createCustomer(ctx)]);
    const { id, key } = await sent(owner);
    const read = hold('getObject');
    const remove = vi.spyOn(memoryStorage(ctx), 'deleteObject');
    const running = complete(owner, id);
    await vi.waitFor(() => expect(read.spy).toHaveBeenCalledTimes(1));
    const reserved = await row(id);
    expect(reserved.processingUntil).not.toBeNull();

    const intruder = await complete(other, id);
    expect([intruder.status, intruder.body.code]).toEqual([404, 'NOT_FOUND']); // nem 503 (revelaria que existe) nem o resultado do dono
    expect(await row(id)).toEqual(reserved);
    expect(read.spy).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();

    read.open();
    const done = await running;
    expect([done.status, done.body.status]).toEqual([200, 'ready']);
    expect(memoryStorage(ctx).has('private', key)).toBe(true);
    expect((await complete(other, id)).status).toBe(404);
  });

  it('armazenamento travado não prende a vaga: o prazo vence, a reserva é solta e o upload volta a andar (DT-130)', async () => {
    const user = await createCustomer(ctx);
    const list = [];
    for (let i = 0; i <= MAX_COMPLETES_PER_USER; i++) list.push(await sent(user));
    const late = list[MAX_COMPLETES_PER_USER]!;

    // Servidor S3 que aceita a conexão e nunca responde; o driver é o de produção, só com prazos curtos.
    const server = createServer((req) => void req.resume());
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const stalled = new S3ObjectStorage({
      endpoint, region: 'us-east-1', accessKey: 'key', secretKey: 'secret', bucketPublic: 'pub', bucketPrivate: 'priv', publicUrl: endpoint, forcePathStyle: true,
      timeouts: { connectMs: 500, idleMs: 2_000, totalMs: 3_000 },
    });
    const storage = memoryStorage(ctx);
    const realGet = storage.getObject.bind(storage);
    let down = true;
    const read = vi.spyOn(storage, 'getObject').mockImplementation((bucket, key, options) => (down ? stalled.getObject(bucket, key, options) : realGet(bucket, key, options)));

    try {
      const running = list.slice(0, MAX_COMPLETES_PER_USER).map((u) => complete(user, u.id));
      await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(MAX_COMPLETES_PER_USER));
      expect((await complete(user, late.id)).status).toBe(503); // vagas da conta cheias

      expect((await Promise.all(running)).map((r) => r.status)).toEqual(Array.from({ length: MAX_COMPLETES_PER_USER }, () => 500));
      down = false;
      for (const upload of [late, list[0]!]) {
        const retry = await complete(user, upload.id);
        expect([retry.status, retry.body.status]).toEqual([200, 'ready']);
      }
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }, 20_000);

  it('503 por ocupação deixa evento de log agregado por janela, só com o id interno', async () => {
    const user = await createCustomer(ctx);
    const { id } = await sent(user);
    await ctx.db.update(mediaAssets).set({ processingUntil: new Date(Date.now() + 60_000) }).where(eq(mediaAssets.id, id));
    const userId = (await row(id)).ownerUserId;
    const service: unknown = ctx.app.get(MediaService);
    const windows = (service as { busyLog: Map<string, { loggedAt: number }> }).busyLog;
    windows.clear(); // os testes anteriores já abriram janelas
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const events = () => warn.mock.calls.map(([first]) => first as unknown).filter((entry) => (entry as { event?: string }).event === 'media.complete_busy');

    expect((await complete(user, id)).status).toBe(503);
    expect((await complete(user, id)).status).toBe(503);
    expect(events()).toEqual([{ event: 'media.complete_busy', reason: 'asset_reserved', userId, inFlight: 1, count: 1, windowMs: 10_000 }]);

    windows.get('asset_reserved')!.loggedAt -= 10_000; // a janela passou
    expect((await complete(user, id)).status).toBe(503);
    expect(events()[1]).toMatchObject({ count: 2 });
  });
});
