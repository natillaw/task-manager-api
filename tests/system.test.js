const { app, prisma, request } = require('./helpers');
const AppError = require('../src/utils/AppError');
const { paginated, toSkipTake } = require('../src/utils/pagination');

afterAll(() => prisma.$disconnect());

describe('sistema', () => {
  test('GET /health comprueba la base de datos', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'up' });
  });

  test('sirve la especificación OpenAPI y Swagger UI', async () => {
    const spec = await request(app).get('/openapi.json');
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toMatch(/^3\./);
    expect(Object.keys(spec.body.paths)).toEqual(expect.arrayContaining(['/auth/login', '/projects', '/tasks/{id}']));
    expect((await request(app).get('/docs/').redirects(1)).status).toBe(200);
  });

  test('toda ruta documentada en OpenAPI existe en la app', async () => {
    // Una ruta que no existe respondería 404 con "Ruta no encontrada"; una real responde 401/400/etc.
    const spec = (await request(app).get('/openapi.json')).body;
    const fakeId = '00000000-0000-4000-8000-000000000000';
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const method of Object.keys(methods)) {
        const res = await request(app)[method](path.replace(/{\w+}/g, fakeId)).send({});
        const missing = res.status === 404 && /Ruta no encontrada/.test(res.body?.error?.message ?? '');
        expect({ route: `${method.toUpperCase()} ${path}`, missing }).toEqual({ route: `${method.toUpperCase()} ${path}`, missing: false });
      }
    }
  });

  test('rutas desconocidas devuelven 404 con formato de error', async () => {
    const res = await request(app).get('/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  test('JSON mal formado devuelve 400, no 500', async () => {
    const res = await request(app).post('/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('JSON inválido');
  });

  test('cuerpos enormes se rechazan con 413', async () => {
    const res = await request(app).post('/auth/login').send({ email: 'a@b.co', password: 'x'.repeat(200_000) });
    expect(res.status).toBe(413);
  });

  test('cabeceras de seguridad y sin x-powered-by', async () => {
    const res = await request(app).get('/');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('utilidades', () => {
  test('paginación', () => {
    expect(toSkipTake({ page: 3, limit: 10 })).toEqual({ skip: 20, take: 10 });
    expect(paginated([], 0, { page: 1, limit: 10 }).meta.totalPages).toBe(1);
    expect(paginated([], 25, { page: 1, limit: 10 }).meta.totalPages).toBe(3);
  });

  test('AppError expone estado y código', () => {
    const err = AppError.notFound('x');
    expect(err).toMatchObject({ status: 404, code: 'NOT_FOUND', message: 'x' });
    expect(err).toBeInstanceOf(Error);
  });
});
