const { app, prisma, request, resetDb, registerUser, joinOrganization, createProject } = require('./helpers');

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('proyectos', () => {
  test('CRUD completo', async () => {
    const admin = await registerUser();

    const created = await request(app).post('/projects').set(admin.auth).send({ name: '  Lanzamiento  ' });
    expect(created.status).toBe(201);
    expect(created.body.name).toBe('Lanzamiento');
    const id = created.body.id;

    const got = await request(app).get(`/projects/${id}`).set(admin.auth);
    expect(got.body.taskCounts).toEqual({ PENDING: 0, IN_PROGRESS: 0, DONE: 0 });

    const renamed = await request(app).patch(`/projects/${id}`).set(admin.auth).send({ name: 'Lanzamiento v2' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.name).toBe('Lanzamiento v2');

    await request(app).delete(`/projects/${id}`).set(admin.auth).expect(204);
    await request(app).get(`/projects/${id}`).set(admin.auth).expect(404);
  });

  test('valida el nombre y el formato del id', async () => {
    const admin = await registerUser();
    expect((await request(app).post('/projects').set(admin.auth).send({ name: '' })).status).toBe(400);
    expect((await request(app).post('/projects').set(admin.auth).send({})).status).toBe(400);
    expect((await request(app).get('/projects/no-es-uuid').set(admin.auth)).status).toBe(400);
  });

  test('pagina, busca y cuenta tareas', async () => {
    const admin = await registerUser();
    for (const name of ['Alfa', 'Beta', 'Gamma', 'Alfabeto']) await createProject(admin, name);

    const page1 = await request(app).get('/projects?limit=3&page=1').set(admin.auth);
    expect(page1.body.data).toHaveLength(3);
    expect(page1.body.meta).toEqual({ page: 1, limit: 3, total: 4, totalPages: 2 });
    const page2 = await request(app).get('/projects?limit=3&page=2').set(admin.auth);
    expect(page2.body.data).toHaveLength(1);

    const search = await request(app).get('/projects?q=alfa').set(admin.auth);
    expect(search.body.data.map((p) => p.name).sort()).toEqual(['Alfa', 'Alfabeto']);

    expect((await request(app).get('/projects?limit=1000').set(admin.auth)).status).toBe(400);
  });

  test('aislamiento: otra organización no ve, edita ni borra mis proyectos', async () => {
    const a = await registerUser();
    const b = await registerUser();
    const project = await createProject(a, 'Secreto');

    expect((await request(app).get('/projects').set(b.auth)).body.data).toHaveLength(0);
    expect((await request(app).get(`/projects/${project.id}`).set(b.auth)).status).toBe(404);
    expect((await request(app).patch(`/projects/${project.id}`).set(b.auth).send({ name: 'Hack' })).status).toBe(404);
    expect((await request(app).delete(`/projects/${project.id}`).set(b.auth)).status).toBe(404);
    expect(await prisma.project.findUnique({ where: { id: project.id } })).toMatchObject({ name: 'Secreto' });
  });

  test('solo un ADMIN puede borrar (MEMBER recibe 403) pero sí puede crear y editar', async () => {
    const admin = await registerUser();
    const member = await joinOrganization(admin, await registerUser());
    const project = await createProject(admin, 'Compartido');

    expect((await request(app).post('/projects').set(member.auth).send({ name: 'Del miembro' })).status).toBe(201);
    expect((await request(app).patch(`/projects/${project.id}`).set(member.auth).send({ name: 'Editado' })).status).toBe(200);
    expect((await request(app).delete(`/projects/${project.id}`).set(member.auth)).status).toBe(403);
    expect((await request(app).delete(`/projects/${project.id}`).set(admin.auth)).status).toBe(204);
  });

  test('borrar un proyecto borra sus tareas (cascada)', async () => {
    const admin = await registerUser();
    const project = await createProject(admin);
    await request(app).post(`/projects/${project.id}/tasks`).set(admin.auth).send({ title: 'T1' }).expect(201);
    await request(app).delete(`/projects/${project.id}`).set(admin.auth).expect(204);
    expect(await prisma.task.count()).toBe(0);
  });

  test('requiere autenticación', async () => {
    expect((await request(app).get('/projects')).status).toBe(401);
  });
});
