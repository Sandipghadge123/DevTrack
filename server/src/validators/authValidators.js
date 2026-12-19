const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BCRYPT_BYTES = 72;

function invalidBody(res) {
  return res.status(400).json({
    status: "error",
    message: "Request body must be a JSON object",
  });
}

function validateCredentials(req, res, next, includeName) {
  const body = req.body;

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return invalidBody(res);
  }

  const { name, email, password } = body;

  if (
    (includeName && (typeof name !== "string" || !name.trim() || name.trim().length > 100)) ||
    typeof email !== "string" ||
    email.length > 254 ||
    !emailPattern.test(email.trim()) ||
    typeof password !== "string" ||
    !password ||
    Buffer.byteLength(password, "utf8") > MAX_BCRYPT_BYTES ||
    (includeName && password.length < 8)
  ) {
    return res.status(400).json({
      status: "error",
      message: includeName
        ? "Provide a name, valid email, and password between 8 and 72 bytes"
        : "Provide a valid email and password",
    });
  }

  req.validatedBody = {
    ...(includeName && { name: name.trim() }),
    email: email.trim().toLowerCase(),
    password,
  };

  return next();
}

export function validateRegistration(req, res, next) {
  return validateCredentials(req, res, next, true);
}

export function validateLogin(req, res, next) {
  return validateCredentials(req, res, next, false);
}
