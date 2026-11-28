const { app, prisma, request, resetDb, registerUser, joinOrganization, createProject } = require('./helpers');

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('organización y miembros', () => {
  test('GET /organization resume la organización actual', async () => {
    const admin = await registerUser({ organizationName: 'Acme' });
    await createProject(admin);
    const res = await request(app).get('/organization').set(admin.auth);
    expect(res.body).toMatchObject({ name: 'Acme', members: 1, projects: 1 });
  });

  test('ADMIN añade por email a un usuario registrado; rechaza duplicados e inexistentes', async () => {
    const admin = await registerUser();
    const other = await registerUser();

    const add = await request(app).post('/organization/members').set(admin.auth).send({ email: other.credentials.email });
    expect(add.status).toBe(201);
    expect(add.body.role).toBe('MEMBER');

    expect((await request(app).post('/organization/members').set(admin.auth).send({ email: other.credentials.email })).status).toBe(409);
    expect((await request(app).post('/organization/members').set(admin.auth).send({ email: 'nadie@example.com' })).status).toBe(404);
    expect((await request(app).post('/organization/members').set(admin.auth).send({ email: 'no-es-email' })).status).toBe(400);

    const list = await request(app).get('/organization/members').set(admin.auth);
    expect(list.body.data).toHaveLength(2);
  });

  test('un MEMBER puede ver miembros pero no administrarlos', async () => {
    const admin = await registerUser();
    const member = await joinOrganization(admin, await registerUser());
    const third = await registerUser();

    expect((await request(app).get('/organization/members').set(member.auth)).status).toBe(200);
    expect((await request(app).post('/organization/members').set(member.auth).send({ email: third.credentials.email })).status).toBe(403);
    expect((await request(app).patch(`/organization/members/${admin.user.id}`).set(member.auth).send({ role: 'MEMBER' })).status).toBe(403);
    expect((await request(app).delete(`/organization/members/${admin.user.id}`).set(member.auth)).status).toBe(403);
  });

  test('no se puede dejar la organización sin administradores', async () => {
    const admin = await registerUser();
    const other = await joinOrganization(admin, await registerUser());

    expect((await request(app).patch(`/organization/members/${admin.user.id}`).set(admin.auth).send({ role: 'MEMBER' })).status).toBe(409);
    expect((await request(app).delete(`/organization/members/${admin.user.id}`).set(admin.auth)).status).toBe(409);

    // Con un segundo ADMIN ya es posible
    await request(app).patch(`/organization/members/${other.user.id}`).set(admin.auth).send({ role: 'ADMIN' }).expect(200);
    await request(app).patch(`/organization/members/${admin.user.id}`).set(admin.auth).send({ role: 'MEMBER' }).expect(200);
  });

  test('quitar a un miembro deja sus tareas sin asignar', async () => {
    const admin = await registerUser();
    const member = await joinOrganization(admin, await registerUser());
    const project = await createProject(admin);
    const task = (await request(app).post(`/projects/${project.id}/tasks`).set(admin.auth).send({ title: 'T', assignedTo: member.user.id })).body;

    await request(app).delete(`/organization/members/${member.user.id}`).set(admin.auth).expect(204);
    const after = await request(app).get(`/tasks/${task.id}`).set(admin.auth);
    expect(after.body.assignedTo).toBeNull();
    // el usuario sigue existiendo, solo dejó la organización
    expect(await prisma.user.count({ where: { id: member.user.id } })).toBe(1);
  });

  test('cambio de rol surte efecto de inmediato', async () => {
    const admin = await registerUser();
    const member = await joinOrganization(admin, await registerUser());
    await request(app).patch(`/organization/members/${member.user.id}`).set(admin.auth).send({ role: 'ADMIN' }).expect(200);
    const project = await createProject(admin);
    expect((await request(app).delete(`/projects/${project.id}`).set(member.auth)).status).toBe(204);
  });

  test('un usuario con varias organizaciones ve cada una por separado', async () => {
    const admin = await registerUser();
    const multi = await registerUser();
    const joined = await joinOrganization(admin, multi);
    await createProject(admin, 'De la org de admin');

    expect((await request(app).get('/projects').set(joined.auth)).body.data).toHaveLength(1);
    expect((await request(app).get('/projects').set(multi.auth)).body.data).toHaveLength(0);
    const me = await request(app).get('/auth/me').set(multi.auth);
    expect(me.body.organizations).toHaveLength(2);
  });
});
