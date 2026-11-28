// La app debe negarse a arrancar con una configuración insegura o incompleta.
function loadEnvWith(overrides) {
  let result;
  jest.isolateModules(() => {
    const saved = { ...process.env };
    Object.assign(process.env, overrides);
    for (const [k, v] of Object.entries(overrides)) if (v === undefined) delete process.env[k];
    try {
      result = require('../src/config/env');
    } finally {
      process.env = saved;
    }
  });
  return result;
}

describe('config/env', () => {
  test('falla si falta JWT_SECRET', () => {
    expect(() => loadEnvWith({ JWT_SECRET: undefined })).toThrow(/JWT_SECRET/);
  });

  test('falla si JWT_SECRET es demasiado corto', () => {
    expect(() => loadEnvWith({ JWT_SECRET: 'corto' })).toThrow(/al menos 16/);
  });

  test('falla si falta DATABASE_URL', () => {
    expect(() => loadEnvWith({ DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  test('aplica valores por defecto y parsea CORS_ORIGINS', () => {
    const env = loadEnvWith({ CORS_ORIGINS: 'https://a.com, https://b.com', PORT: undefined });
    expect(env.PORT).toBe(3000);
    expect(env.corsOrigins).toEqual(['https://a.com', 'https://b.com']);
  });
});
