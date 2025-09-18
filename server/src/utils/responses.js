export function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export function sendValidationError(res, message) {
  sendJson(res, 400, { message });
}

export function sendNotFound(res) {
  sendJson(res, 404, { message: 'Resource not found' });
}
