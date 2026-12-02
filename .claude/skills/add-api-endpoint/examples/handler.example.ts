// Primer handlerja in poti po konvencijah projekta (dejanski primer: backend/src/tradesExport.ts).
// Datoteka je samo predloga za agenta; ni del gradnje.
import type { Pool } from 'pg';
import type { Result, User } from './auth.ts';
import { viewableBy } from './backtestsApi.ts';

const NOT_FOUND: Result = { status: 404, body: { error: 'Test ne obstaja' } };

// Kratek slovenski komentar: kaj vrne, kdo sme, katera zgodba (US-xx).
export async function getSomething(pool: Pool, user: User, id: string): Promise<Result> {
  if (!/^\d{1,15}$/.test(id)) return NOT_FOUND;
  // $1 = id testa, $2 = user.id (viewableBy privzeto uporabi $2)
  const { rows } = await pool.query(`SELECT b.id::int AS id FROM backtests b WHERE b.id = $1 AND ${viewableBy(user)}`, [id, user.id]);
  if (!rows[0]) return NOT_FOUND;
  return { status: 200, body: rows[0] };
}

// Odgovor, ki ni JSON: telo je niz, Content-Type ni application/json (send v app.ts ga pošlje nespremenjenega).
export async function exportSomething(): Promise<Result> {
  return {
    status: 200,
    body: '﻿a,b\r\n',
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="izvoz.csv"' },
  };
}

// Pot v tabeli routes v backend/src/app.ts (ob sorodnih poteh):
// '/api/backtests/:id/something': { GET: guarded(['trader', 'mentor'], async ({ pool, user, params }) => getSomething(pool, user!, params.id!)) },
