import { eq } from 'drizzle-orm';
import { MAX_COMPLETES_IN_FLIGHT, MAX_COMPLETES_PER_USER, MediaService } from '../src/modules/media/media.service.js';
import { mediaAssets } from '../src/platform/database/schema.js';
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
    const calls = [complete(user, id), complete(user, id)];
    await vi.waitFor(() => expect(read.spy).toHaveBeenCalled());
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

    const running = mine.slice(0, MAX_COMPLETES_PER_USER).map((u) => complete(first, u.id));
    await vi.waitFor(() => expect(read.spy).toHaveBeenCalledTimes(MAX_COMPLETES_PER_USER));
    const overUser = mine[MAX_COMPLETES_PER_USER]!;
    const refusedByUser = await complete(first, overUser.id);
    expect([refusedByUser.status, refusedByUser.body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);

    running.push(...theirs.map((u) => complete(second, u.id)));
    await vi.waitFor(() => expect(read.spy).toHaveBeenCalledTimes(MAX_COMPLETES_IN_FLIGHT));
    const refusedGlobal = await complete(third, late!.id);
    expect([refusedGlobal.status, refusedGlobal.body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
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
});
