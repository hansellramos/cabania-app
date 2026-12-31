const test = require('node:test');
const assert = require('node:assert');
const { blockAsBooking, parseBlock } = require('../services/dateBlocks');

const day = (d) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

test('a block covers its first and last day, and not the next one', () => {
  const b = blockAsBooking({ id: 'x', venue_id: 'v', start_date: new Date('2027-01-05T00:00:00Z'), end_date: new Date('2027-01-07T00:00:00Z'), description: 'Piscina' });
  const start = day(new Date(b.date));
  const end = day(new Date(b.date.getTime() + b.duration * 1000));
  assert.deepStrictEqual([start, end], [day(new Date('2027-01-05T00:00:00Z')), day(new Date('2027-01-07T00:00:00Z'))]);
  assert.ok(end < day(new Date('2027-01-08T00:00:00Z')));
});

test('a one-day block covers only that day', () => {
  const b = blockAsBooking({ id: 'x', venue_id: 'v', start_date: new Date('2027-02-01T00:00:00Z'), end_date: new Date('2027-02-01T00:00:00Z'), description: 'x' });
  assert.deepStrictEqual(day(new Date(b.date.getTime() + b.duration * 1000)), day(new Date('2027-02-01T00:00:00Z')));
});

test('parseBlock validates dates and description', () => {
  assert.ok(parseBlock({ start_date: '2027-01-05', end_date: '2027-01-04', description: 'x' }).error);
  assert.ok(parseBlock({ start_date: '2027-01-05', description: '  ' }).error);
  assert.ok(parseBlock({ start_date: 'mañana', description: 'x' }).error);
  const ok = parseBlock({ start_date: '2027-01-05', description: ' Mantenimiento ' });
  assert.strictEqual(ok.description, 'Mantenimiento');
  assert.strictEqual(ok.end_date.toISOString().slice(0, 10), '2027-01-05');
});

test('findBlockOverlap asks for blocks touching the stay days', async () => {
  const { findBlockOverlap } = require('../services/dateBlocks');
  let where;
  const prisma = { venue_date_blocks: { findMany: async (q) => { where = q.where; return [{ id: 'b1' }]; } } };
  const block = await findBlockOverlap(prisma, 'v1', new Date('2027-01-10T00:00:00Z'), 2 * 86400 + 43200);
  assert.equal(block.id, 'b1');
  assert.equal(where.start_date.lte.toISOString().slice(0, 10), '2027-01-12');
  assert.equal(where.end_date.gte.toISOString().slice(0, 10), '2027-01-10');
  assert.equal(await findBlockOverlap(prisma, null, new Date(), 1), null);
});
