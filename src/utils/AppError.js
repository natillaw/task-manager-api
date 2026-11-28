/** Error esperado de la aplicación: se convierte en una respuesta HTTP con código estable. */
class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, details) { return new AppError(400, 'BAD_REQUEST', message, details); }
  static unauthorized(message = 'No autenticado') { return new AppError(401, 'UNAUTHORIZED', message); }
  static forbidden(message = 'No tienes permiso para esto') { return new AppError(403, 'FORBIDDEN', message); }
  static notFound(message = 'Recurso no encontrado') { return new AppError(404, 'NOT_FOUND', message); }
  static conflict(message) { return new AppError(409, 'CONFLICT', message); }
}

module.exports = AppError;
