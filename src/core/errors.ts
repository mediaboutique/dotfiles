export class UserError extends Error {
  readonly exitCode = 1;
}

export class OperationalError extends Error {
  readonly exitCode = 2;
}
