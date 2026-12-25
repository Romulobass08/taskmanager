import type { Response } from 'express'

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

export function reply(res: Response, code: number, mensagem: string, resultado: unknown[] = []) {
  res.status(code).json({ status: code < 400, mensagem, resultado })
}
