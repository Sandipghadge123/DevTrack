import dotenv from "dotenv";

dotenv.config();

export const PORT = Number(process.env.PORT || 5000);

export function getRequiredEnv(name, { minLength = 1 } = {}) {
  const value = process.env[name];

  if (!value || value.length < minLength) {
    throw new Error(`${name} must be configured with at least ${minLength} characters`);
  }

  return value;
}
