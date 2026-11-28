const AppError = require('../utils/AppError');

/**
 * Valida body/query/params con esquemas zod y deja el resultado en `req.valid`.
 * (En Express 5 `req.query` es de solo lectura, por eso no se reasigna.)
 */
function validate(schemas) {
  return (req, _res, next) => {
    const valid = {};
    const details = [];
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (result.success) {
        valid[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({ in: part, path: issue.path.join('.'), message: issue.message });
        }
      }
    }
    if (details.length) return next(AppError.badRequest('Datos inválidos', details));
    req.valid = valid;
    next();
  };
}

module.exports = validate;
