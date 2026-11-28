const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const pino = require('pino');
const pinoHttp = require('pino-http');
const swaggerUi = require('swagger-ui-express');

const env = require('./config/env');
const openapi = require('./docs/openapi');
const routes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

// Nunca se registran credenciales (JWT, cookies) ni cabeceras completas.
const logger = pino({
  level: env.isTest ? 'silent' : env.LOG_LEVEL,
  redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
});

const app = express();
app.disable('x-powered-by');

// Swagger UI necesita scripts/estilos en línea, así que /docs va sin la CSP estricta de helmet.
app.use('/docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(openapi));
app.use(helmet());
app.use(cors({ origin: env.corsOrigins }));
app.use(
  pinoHttp({
    logger,
    autoLogging: { ignore: (req) => req.url === '/health' },
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  }),
);
app.use(express.json({ limit: '100kb' }));

app.get('/openapi.json', (_req, res) => res.json(openapi));
app.use(routes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
