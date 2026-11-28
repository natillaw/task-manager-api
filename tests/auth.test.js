const jwt = require('jsonwebtoken');
const { app, prisma, request, resetDb, registerUser, joinOrganization } = require('./helpers');

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('POST /auth/register', () => {
  test('crea usuario + organización (ADMIN) y devuelve token', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'Ana@Example.com ', password: 'password123', name: 'Ana', organizationName: 'Acme' });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({ id: expect.any(String), email: 'ana@example.com', name: 'Ana' });
    expect(res.body.organization).toMatchObject({ name: 'Acme', role: 'ADMIN' });
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.password).toBeUndefined();
  });

  test('guarda la contraseña hasheada', async () => {
    await registerUser({ email: 'hash@example.com' });
    const user = await prisma.user.findUnique({ where: { email: 'hash@example.com' } });
    expect(user.password).not.toBe('password123');
    expect(user.password).toMatch(/^\$2[aby]\$/);
  });

  test('409 si el email ya existe (sin distinguir mayúsculas)', async () => {
    await registerUser({ email: 'dup@example.com' });
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'DUP@example.com', password: 'password123', name: 'X', organizationName: 'Y' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  test.each([
    ['email inválido', { email: 'no-es-email' }],
    ['contraseña corta', { password: '1234567' }],
    ['contraseña demasiado larga para bcrypt', { password: 'a'.repeat(73) }],
    ['nombre vacío', { name: '   ' }],
    ['sin organización', { organizationName: undefined }],
  ])('400 con %s', async (_label, patch) => {
    const body = { email: 'a@example.com', password: 'password123', name: 'A', organizationName: 'O', ...patch };
    const res = await request(app).post('/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });
});

describe('POST /auth/login', () => {
  test('devuelve token con credenciales correctas', async () => {
    const { credentials } = await registerUser();
    const res = await request(app).post('/auth/login').send({ email: credentials.email, password: credentials.password });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.organization.role).toBe('ADMIN');
  });

  test('401 con contraseña incorrecta o usuario inexistente (mismo mensaje)', async () => {
    const { credentials } = await registerUser();
    const bad = await request(app).post('/auth/login').send({ email: credentials.email, password: 'otra-clave-1' });
    const ghost = await request(app).post('/auth/login').send({ email: 'nadie@example.com', password: 'otra-clave-1' });
    expect(bad.status).toBe(401);
    expect(ghost.status).toBe(401);
    expect(ghost.body.error.message).toBe(bad.body.error.message);
  });

  test('400 si faltan campos (antes provocaba un 500)', async () => {
    const res = await request(app).post('/auth/login').send({});
    expect(res.status).toBe(400);
  });

  test('permite elegir organización y rechaza una ajena', async () => {
    const admin = await registerUser();
    const other = await registerUser();
    await joinOrganization(admin, other);

    const own = await request(app)
      .post('/auth/login')
      .send({ ...{ email: other.credentials.email, password: other.credentials.password }, organizationId: other.organization.id });
    expect(own.body.organization.id).toBe(other.organization.id);

    const stranger = await registerUser();
    const denied = await request(app)
      .post('/auth/login')
      .send({ email: stranger.credentials.email, password: stranger.credentials.password, organizationId: admin.organization.id });
    expect(denied.status).toBe(403);
  });
});

describe('autenticación por token', () => {
  test('GET /auth/me devuelve usuario, rol y organizaciones', async () => {
    const user = await registerUser();
    const res = await request(app).get('/auth/me').set(user.auth);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(user.credentials.email);
    expect(res.body.current.role).toBe('ADMIN');
    expect(res.body.organizations).toHaveLength(1);
  });

  test('401 sin token, con token basura o con otro secreto', async () => {
    const user = await registerUser();
    expect((await request(app).get('/auth/me')).status).toBe(401);
    expect((await request(app).get('/auth/me').set('Authorization', 'Bearer basura')).status).toBe(401);

    const forged = jwt.sign({ userId: user.user.id, organizationId: user.organization.id }, 'otro-secreto-distinto-123');
    expect((await request(app).get('/auth/me').set('Authorization', `Bearer ${forged}`)).status).toBe(401);
  });

  test('401 con token expirado', async () => {
    const user = await registerUser();
    const expired = jwt.sign({ userId: user.user.id, organizationId: user.organization.id }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  test('rechaza tokens firmados con "none"', async () => {
    const user = await registerUser();
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ userId: user.user.id, organizationId: user.organization.id })).toString('base64url');
    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${header}.${payload}.`);
    expect(res.status).toBe(401);
  });

  test('un miembro eliminado pierde el acceso de inmediato aunque su token no haya expirado', async () => {
    const admin = await registerUser();
    const member = await registerUser();
    const joined = await joinOrganization(admin, member);
    expect((await request(app).get('/projects').set(joined.auth)).status).toBe(200);

    await request(app).delete(`/organization/members/${member.user.id}`).set(admin.auth).expect(204);
    expect((await request(app).get('/projects').set(joined.auth)).status).toBe(401);
  });
});
