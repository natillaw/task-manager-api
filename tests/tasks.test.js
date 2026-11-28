const { app, prisma, request, resetDb, registerUser, joinOrganization, createProject } = require('./helpers');

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const addTask = (user, projectId, body) =>
  request(app).post(`/projects/${projectId}/tasks`).set(user.auth).send(body);

describe('tareas', () => {
  test('crea con valores por defecto y las consulta', async () => {
    const admin = await registerUser();
    const project = await createProject(admin);

    const res = await addTask(admin, project.id, { title: 'Escribir README' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ title: 'Escribir README', status: 'PENDING', priority: 'MEDIUM', assignedTo: null, dueDate: null });

    const got = await request(app).get(`/tasks/${res.body.id}`).set(admin.auth);
    expect(got.status).toBe(200);
    expect(got.body.id).toBe(res.body.id);
  });

  test('valida título, enums, fechas y ids', async () => {
    const admin = await registerUser();
    const project = await createProject(admin);
    for (const body of [
      {},
      { title: '' },
      { title: 'x', status: 'NOPE' },
      { title: 'x', priority: 'URGENT' },
      { title: 'x', dueDate: 'mañana' },
      { title: 'x', assignedTo: 'no-uuid' },
      { title: 'x'.repeat(201) },
    ]) {
      expect((await addTask(admin, project.id, body)).status).toBe(400);
    }
    expect((await request(app).post('/projects/no-uuid/tasks').set(admin.auth).send({ title: 'x' })).status).toBe(400);
  });

  test('acepta fecha sola (YYYY-MM-DD) y fecha-hora ISO', async () => {
    const admin = await registerUser();
    const project = await createProject(admin);
    const a = await addTask(admin, project.id, { title: 'A', dueDate: '2030-01-15' });
    const b = await addTask(admin, project.id, { title: 'B', dueDate: '2030-01-15T10:00:00Z' });
    expect(a.status).toBe(201);
    expect(new Date(a.body.dueDate).toISOString()).toBe('2030-01-15T00:00:00.000Z');
    expect(b.status).toBe(201);
  });

  test('PATCH cambia estado/campos; exige al menos un campo; permite limpiar con null', async () => {
    const admin = await registerUser();
    const project = await createProject(admin);
    const task = (await addTask(admin, project.id, { title: 'T', description: 'algo', dueDate: '2030-01-01' })).body;

    const done = await request(app).patch(`/tasks/${task.id}`).set(admin.auth).send({ status: 'DONE' });
    expect(done.body.status).toBe('DONE');
    expect(done.body.title).toBe('T');

    const cleared = await request(app).patch(`/tasks/${task.id}`).set(admin.auth).send({ description: null, dueDate: null });
    expect(cleared.body.description).toBeNull();
    expect(cleared.body.dueDate).toBeNull();

    expect((await request(app).patch(`/tasks/${task.id}`).set(admin.auth).send({})).status).toBe(400);
    expect((await request(app).patch(`/tasks/${task.id}`).set(admin.auth).send({ status: 'X' })).status).toBe(400);
  });

  test('solo se asigna a miembros de la organización', async () => {
    const admin = await registerUser();
    const member = await registerUser();
    const outsider = await registerUser();
    await joinOrganization(admin, member);
    const project = await createProject(admin);

    const ok = await addTask(admin, project.id, { title: 'Con dueño', assignedTo: member.user.id });
    expect(ok.status).toBe(201);
    expect(ok.body.assignee).toMatchObject({ id: member.user.id });

    expect((await addTask(admin, project.id, { title: 'Ajeno', assignedTo: outsider.user.id })).status).toBe(400);
    expect((await request(app).patch(`/tasks/${ok.body.id}`).set(admin.auth).send({ assignedTo: outsider.user.id })).status).toBe(400);
  });

  test('filtros, búsqueda, orden y paginación', async () => {
    const admin = await registerUser();
    const project = await createProject(admin);
    await addTask(admin, project.id, { title: 'Diseñar logo', priority: 'LOW', status: 'DONE' });
    await addTask(admin, project.id, { title: 'Diseñar landing', priority: 'HIGH' });
    await addTask(admin, project.id, { title: 'Programar API', priority: 'HIGH', status: 'IN_PROGRESS' });
    await addTask(admin, project.id, { title: 'Desplegar', priority: 'MEDIUM' });
    const url = `/projects/${project.id}/tasks`;
    const get = (qs) => request(app).get(`${url}?${qs}`).set(admin.auth);

    expect((await get('status=DONE')).body.data.map((t) => t.title)).toEqual(['Diseñar logo']);
    expect((await get('priority=HIGH&sort=title&order=asc')).body.data.map((t) => t.title)).toEqual(['Diseñar landing', 'Programar API']);
    expect((await get('q=DISEÑAR&sort=title&order=asc')).body.data.map((t) => t.title)).toEqual(['Diseñar landing', 'Diseñar logo']);
    expect((await get('sort=priority&order=desc')).body.data[0].priority).toBe('HIGH');

    const p1 = await get('limit=3&page=1&sort=title&order=asc');
    const p2 = await get('limit=3&page=2&sort=title&order=asc');
    expect(p1.body.meta).toEqual({ page: 1, limit: 3, total: 4, totalPages: 2 });
    expect(p1.body.data).toHaveLength(3);
    expect(p2.body.data).toHaveLength(1);
    expect([...p1.body.data, ...p2.body.data].map((t) => t.title)).toEqual(['Desplegar', 'Diseñar landing', 'Diseñar logo', 'Programar API']);

    expect((await get('status=NOPE')).status).toBe(400);
  });

  test('overdue = con fecha pasada y sin terminar', async () => {
    const admin = await registerUser();
    const project = await createProject(admin);
    await addTask(admin, project.id, { title: 'Vencida', dueDate: '2020-01-01' });
    await addTask(admin, project.id, { title: 'Vencida pero hecha', dueDate: '2020-01-01', status: 'DONE' });
    await addTask(admin, project.id, { title: 'Futura', dueDate: '2099-01-01' });
    await addTask(admin, project.id, { title: 'Sin fecha' });

    const res = await request(app).get(`/projects/${project.id}/tasks?overdue=true`).set(admin.auth);
    expect(res.body.data.map((t) => t.title)).toEqual(['Vencida']);
  });

  test('GET /tasks/mine lista solo mis tareas de la organización actual', async () => {
    const admin = await registerUser();
    const member = await joinOrganization(admin, await registerUser());
    const project = await createProject(admin);
    await addTask(admin, project.id, { title: 'Mía', assignedTo: member.user.id });
    await addTask(admin, project.id, { title: 'De otro', assignedTo: admin.user.id });
    await addTask(admin, project.id, { title: 'Sin asignar' });

    const res = await request(app).get('/tasks/mine').set(member.auth);
    expect(res.status).toBe(200);
    expect(res.body.data.map((t) => t.title)).toEqual(['Mía']);
  });

  test('aislamiento entre organizaciones', async () => {
    const a = await registerUser();
    const b = await registerUser();
    const project = await createProject(a);
    const task = (await addTask(a, project.id, { title: 'Privada' })).body;

    expect((await request(app).get(`/projects/${project.id}/tasks`).set(b.auth)).status).toBe(404);
    expect((await addTask(b, project.id, { title: 'Intruso' })).status).toBe(404);
    expect((await request(app).get(`/tasks/${task.id}`).set(b.auth)).status).toBe(404);
    expect((await request(app).patch(`/tasks/${task.id}`).set(b.auth).send({ title: 'Hack' })).status).toBe(404);
    expect((await request(app).delete(`/tasks/${task.id}`).set(b.auth)).status).toBe(404);
    expect((await prisma.task.findUnique({ where: { id: task.id } })).title).toBe('Privada');
  });

  test('DELETE elimina la tarea', async () => {
    const admin = await registerUser();
    const project = await createProject(admin);
    const task = (await addTask(admin, project.id, { title: 'Borrar' })).body;
    await request(app).delete(`/tasks/${task.id}`).set(admin.auth).expect(204);
    await request(app).get(`/tasks/${task.id}`).set(admin.auth).expect(404);
  });
});
