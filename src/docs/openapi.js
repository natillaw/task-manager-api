// Especificación OpenAPI 3.0 de la API. Se sirve en /openapi.json y como Swagger UI en /docs.

const uuid = { type: 'string', format: 'uuid' };
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema) => ({ 'application/json': { schema } });
const errorResponse = (description) => ({ description, content: json(ref('Error')) });

const pageParams = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
];
const idParam = { name: 'id', in: 'path', required: true, schema: uuid };
const taskFilters = [
  { name: 'status', in: 'query', schema: ref('TaskStatus') },
  { name: 'priority', in: 'query', schema: ref('TaskPriority') },
  { name: 'assignedTo', in: 'query', schema: uuid },
  { name: 'overdue', in: 'query', description: 'true = fecha vencida y sin terminar', schema: { type: 'boolean' } },
  { name: 'q', in: 'query', description: 'Búsqueda por título (sin distinguir mayúsculas)', schema: { type: 'string' } },
  { name: 'sort', in: 'query', schema: { type: 'string', enum: ['createdAt', 'dueDate', 'priority', 'title'], default: 'createdAt' } },
  { name: 'order', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' } },
  ...pageParams,
];
const secured = [{ bearerAuth: [] }];
const common = {
  400: errorResponse('Datos inválidos'),
  401: errorResponse('No autenticado'),
  404: errorResponse('No encontrado'),
};

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'Task Manager API',
    version: '1.0.0',
    description:
      'API REST multi-organización para gestionar proyectos y tareas. Autenticación con JWT; ' +
      'todos los datos están aislados por organización y los permisos dependen del rol (ADMIN / MEMBER).',
  },
  tags: [
    { name: 'Auth' }, { name: 'Organization' }, { name: 'Projects' }, { name: 'Tasks' }, { name: 'System' },
  ],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'BAD_REQUEST' },
              message: { type: 'string' },
              details: { type: 'array', items: { type: 'object' } },
            },
          },
        },
      },
      TaskStatus: { type: 'string', enum: ['PENDING', 'IN_PROGRESS', 'DONE'] },
      TaskPriority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] },
      Role: { type: 'string', enum: ['ADMIN', 'MEMBER'] },
      User: {
        type: 'object',
        properties: { id: uuid, email: { type: 'string', format: 'email' }, name: { type: 'string' } },
      },
      OrganizationRole: {
        type: 'object',
        properties: { id: uuid, name: { type: 'string' }, role: ref('Role') },
      },
      AuthResponse: {
        type: 'object',
        properties: { token: { type: 'string' }, user: ref('User'), organization: ref('OrganizationRole') },
      },
      Project: {
        type: 'object',
        properties: {
          id: uuid, name: { type: 'string' }, organizationId: uuid,
          createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' },
          taskCount: { type: 'integer' },
        },
      },
      Task: {
        type: 'object',
        properties: {
          id: uuid, projectId: uuid, title: { type: 'string' }, description: { type: 'string', nullable: true },
          status: ref('TaskStatus'), priority: ref('TaskPriority'),
          dueDate: { type: 'string', format: 'date-time', nullable: true },
          assignedTo: { ...uuid, nullable: true },
          assignee: { nullable: true, allOf: [ref('User')] },
          createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      TaskInput: {
        type: 'object',
        properties: {
          title: { type: 'string', maxLength: 200 },
          description: { type: 'string', maxLength: 2000, nullable: true },
          status: ref('TaskStatus'), priority: ref('TaskPriority'),
          dueDate: { type: 'string', description: 'ISO 8601 (fecha u fecha-hora)', nullable: true, example: '2026-12-31' },
          assignedTo: { ...uuid, nullable: true, description: 'Debe ser miembro de la organización' },
        },
      },
      Member: {
        type: 'object',
        properties: { id: uuid, email: { type: 'string' }, name: { type: 'string' }, role: ref('Role'), joinedAt: { type: 'string', format: 'date-time' } },
      },
      PageMeta: {
        type: 'object',
        properties: { page: { type: 'integer' }, limit: { type: 'integer' }, total: { type: 'integer' }, totalPages: { type: 'integer' } },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'], summary: 'Estado del servicio y de la base de datos',
        responses: { 200: { description: 'OK' }, 503: { description: 'Base de datos caída' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'], summary: 'Crea un usuario y su organización (queda como ADMIN)',
        requestBody: {
          required: true,
          content: json({
            type: 'object', required: ['email', 'password', 'name', 'organizationName'],
            properties: {
              email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8, maxLength: 72 },
              name: { type: 'string' }, organizationName: { type: 'string' },
            },
          }),
        },
        responses: { 201: { description: 'Creado', content: json(ref('AuthResponse')) }, 400: common[400], 409: errorResponse('Email ya registrado') },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'], summary: 'Inicia sesión; opcionalmente elige organización',
        requestBody: {
          required: true,
          content: json({
            type: 'object', required: ['email', 'password'],
            properties: { email: { type: 'string' }, password: { type: 'string' }, organizationId: uuid },
          }),
        },
        responses: { 200: { description: 'OK', content: json(ref('AuthResponse')) }, 400: common[400], 401: common[401], 403: errorResponse('Sin acceso a esa organización'), 429: errorResponse('Demasiados intentos') },
      },
    },
    '/auth/me': {
      get: { tags: ['Auth'], summary: 'Usuario actual y sus organizaciones', security: secured, responses: { 200: { description: 'OK' }, 401: common[401] } },
    },
    '/organization': {
      get: { tags: ['Organization'], summary: 'Organización actual', security: secured, responses: { 200: { description: 'OK' }, 401: common[401] } },
    },
    '/organization/members': {
      get: { tags: ['Organization'], summary: 'Lista de miembros', security: secured, responses: { 200: { description: 'OK' }, 401: common[401] } },
      post: {
        tags: ['Organization'], summary: 'Añade a un usuario ya registrado (solo ADMIN)', security: secured,
        requestBody: { required: true, content: json({ type: 'object', required: ['email'], properties: { email: { type: 'string' }, role: ref('Role') } }) },
        responses: { 201: { description: 'Creado', content: json(ref('Member')) }, 403: errorResponse('Solo ADMIN'), 404: common[404], 409: errorResponse('Ya es miembro') },
      },
    },
    '/organization/members/{userId}': {
      patch: {
        tags: ['Organization'], summary: 'Cambia el rol de un miembro (solo ADMIN)', security: secured,
        parameters: [{ name: 'userId', in: 'path', required: true, schema: uuid }],
        requestBody: { required: true, content: json({ type: 'object', required: ['role'], properties: { role: ref('Role') } }) },
        responses: { 200: { description: 'OK' }, 403: errorResponse('Solo ADMIN'), 404: common[404], 409: errorResponse('Debe quedar al menos un ADMIN') },
      },
      delete: {
        tags: ['Organization'], summary: 'Quita a un miembro (solo ADMIN); sus tareas quedan sin asignar', security: secured,
        parameters: [{ name: 'userId', in: 'path', required: true, schema: uuid }],
        responses: { 204: { description: 'Eliminado' }, 403: errorResponse('Solo ADMIN'), 404: common[404], 409: errorResponse('Debe quedar al menos un ADMIN') },
      },
    },
    '/projects': {
      get: {
        tags: ['Projects'], summary: 'Lista proyectos de la organización', security: secured,
        parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }, ...pageParams],
        responses: {
          200: { description: 'OK', content: json({ type: 'object', properties: { data: { type: 'array', items: ref('Project') }, meta: ref('PageMeta') } }) },
          401: common[401],
        },
      },
      post: {
        tags: ['Projects'], summary: 'Crea un proyecto', security: secured,
        requestBody: { required: true, content: json({ type: 'object', required: ['name'], properties: { name: { type: 'string' } } }) },
        responses: { 201: { description: 'Creado', content: json(ref('Project')) }, 400: common[400], 401: common[401] },
      },
    },
    '/projects/{id}': {
      get: { tags: ['Projects'], summary: 'Detalle con conteo de tareas por estado', security: secured, parameters: [idParam], responses: { 200: { description: 'OK', content: json(ref('Project')) }, 404: common[404] } },
      patch: {
        tags: ['Projects'], summary: 'Renombra un proyecto', security: secured, parameters: [idParam],
        requestBody: { required: true, content: json({ type: 'object', required: ['name'], properties: { name: { type: 'string' } } }) },
        responses: { 200: { description: 'OK', content: json(ref('Project')) }, 400: common[400], 404: common[404] },
      },
      delete: { tags: ['Projects'], summary: 'Elimina un proyecto y sus tareas (solo ADMIN)', security: secured, parameters: [idParam], responses: { 204: { description: 'Eliminado' }, 403: errorResponse('Solo ADMIN'), 404: common[404] } },
    },
    '/projects/{projectId}/tasks': {
      get: {
        tags: ['Tasks'], summary: 'Lista tareas de un proyecto (filtros, orden y paginación)', security: secured,
        parameters: [{ name: 'projectId', in: 'path', required: true, schema: uuid }, ...taskFilters],
        responses: { 200: { description: 'OK', content: json({ type: 'object', properties: { data: { type: 'array', items: ref('Task') }, meta: ref('PageMeta') } }) }, 404: common[404] },
      },
      post: {
        tags: ['Tasks'], summary: 'Crea una tarea', security: secured,
        parameters: [{ name: 'projectId', in: 'path', required: true, schema: uuid }],
        requestBody: { required: true, content: json({ allOf: [ref('TaskInput')], required: ['title'] }) },
        responses: { 201: { description: 'Creada', content: json(ref('Task')) }, 400: common[400], 404: common[404] },
      },
    },
    '/tasks/mine': {
      get: { tags: ['Tasks'], summary: 'Tareas asignadas a mí en la organización actual', security: secured, parameters: taskFilters, responses: { 200: { description: 'OK' }, 401: common[401] } },
    },
    '/tasks/{id}': {
      get: { tags: ['Tasks'], summary: 'Detalle de una tarea', security: secured, parameters: [idParam], responses: { 200: { description: 'OK', content: json(ref('Task')) }, 404: common[404] } },
      patch: {
        tags: ['Tasks'], summary: 'Actualiza campos de una tarea (cambiar estado, reasignar...)', security: secured, parameters: [idParam],
        requestBody: { required: true, content: json(ref('TaskInput')) },
        responses: { 200: { description: 'OK', content: json(ref('Task')) }, 400: common[400], 404: common[404] },
      },
      delete: { tags: ['Tasks'], summary: 'Elimina una tarea', security: secured, parameters: [idParam], responses: { 204: { description: 'Eliminada' }, 404: common[404] } },
    },
  },
};
