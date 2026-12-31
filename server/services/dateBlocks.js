/**
 * Blocked dates of a venue (maintenance, private use...). They are private to the
 * team: guests and agents only see those days as taken.
 *
 * Availability checks work over the venue's bookings (date + duration in seconds),
 * so a block is turned into a booking-like row that covers the same days.
 */

const DAY = 24 * 60 * 60 * 1000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isoDay = (d) => new Date(d).toISOString().slice(0, 10);

/** Booking-like row covering the block's days, both included. */
function blockAsBooking(block) {
  const start = new Date(block.start_date);
  const days = Math.round((new Date(block.end_date) - start) / DAY);
  return {
    id: block.id,
    venue: block.venue_id,
    date: start,
    // Ends at noon of the last day, like a day pass, so that day counts as taken.
    duration: days * 86400 + 43200,
    blocked: true,
    description: block.description
  };
}

/** Blocks of these venues that have not ended yet, as booking-like rows. */
async function blockedBookings(prisma, venueIds) {
  const ids = (Array.isArray(venueIds) ? venueIds : [venueIds]).filter(Boolean);
  if (!ids.length) return [];
  const today = new Date(`${isoDay(new Date())}T00:00:00.000Z`);
  const blocks = await prisma.venue_date_blocks.findMany({
    where: { venue_id: { in: ids }, end_date: { gte: new Date(today.getTime() - DAY) } }
  });
  return blocks.map(blockAsBooking);
}

/**
 * The block that overlaps a stay of the venue (date + duration in seconds), or null.
 * Same day rule as the availability checks: the first and last day of the stay count.
 */
async function findBlockOverlap(prisma, venueId, date, durationSeconds) {
  if (!venueId || !date) return null;
  const start = new Date(date);
  if (isNaN(start)) return null;
  const end = new Date(start.getTime() + (parseInt(durationSeconds) || 43200) * 1000);
  const blocks = await prisma.venue_date_blocks.findMany({
    where: {
      venue_id: venueId,
      start_date: { lte: new Date(`${isoDay(end)}T00:00:00.000Z`) },
      end_date: { gte: new Date(`${isoDay(start)}T00:00:00.000Z`) }
    },
    orderBy: { start_date: 'asc' },
    take: 1
  });
  return blocks[0] || null;
}

/** Message for a stay that falls on blocked days. */
function blockedMessage(block) {
  const range = isoDay(block.start_date) === isoDay(block.end_date)
    ? `el ${isoDay(block.start_date)}`
    : `del ${isoDay(block.start_date)} al ${isoDay(block.end_date)}`;
  return `La cabaña tiene fechas bloqueadas ${range} (${block.description}). Quita el bloqueo para poder reservar esos días.`;
}

/** Validated { start_date, end_date, description } from a request body, or { error }. */
function parseBlock(body = {}) {
  const start = String(body.start_date || '').slice(0, 10);
  const end = String(body.end_date || body.start_date || '').slice(0, 10);
  if (!DAY_PATTERN.test(start) || !DAY_PATTERN.test(end)) return { error: 'Indica las fechas en formato AAAA-MM-DD' };
  const startDate = new Date(`${start}T00:00:00.000Z`);
  const endDate = new Date(`${end}T00:00:00.000Z`);
  if (isNaN(startDate) || isNaN(endDate)) return { error: 'Fecha no válida' };
  if (endDate < startDate) return { error: 'La fecha final debe ser igual o posterior a la inicial' };
  if ((endDate - startDate) / DAY > 366) return { error: 'Bloquea como máximo un año a la vez' };
  const description = String(body.description || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!description) return { error: 'Escribe una descripción (por ejemplo: Mantenimiento)' };
  return { start_date: startDate, end_date: endDate, description };
}

function registerDateBlockRoutes(app, { prisma, isAuthenticated, hasPermission, getAccessibleVenueIds }) {
  async function canAccessVenue(req, venueId, permission) {
    if (!UUID.test(venueId || '')) return false;
    if (req.userPermissions?.isSuperAdmin) return true;
    if (permission && !hasPermission(req.userPermissions, permission)) return false;
    const venueIds = await getAccessibleVenueIds(req.userPermissions);
    return venueIds === null || venueIds.includes(venueId);
  }

  const view = (b) => ({
    id: b.id,
    venue_id: b.venue_id,
    start_date: isoDay(b.start_date),
    end_date: isoDay(b.end_date),
    description: b.description,
    created_at: b.created_at
  });

  // GET /api/date-blocks?venue_ids=a,b&from_date=YYYY-MM-DD — blocks of several venues (Próximos).
  app.get('/api/date-blocks', isAuthenticated, async (req, res) => {
    try {
      let ids = String(req.query.venue_ids || '').split(',').filter(id => UUID.test(id));
      if (!ids.length) return res.json([]);
      if (!req.userPermissions?.isSuperAdmin) {
        const accessible = await getAccessibleVenueIds(req.userPermissions);
        if (accessible !== null) ids = ids.filter(id => accessible.includes(id));
      }
      if (!ids.length) return res.json([]);
      const from = DAY_PATTERN.test(req.query.from_date || '') ? req.query.from_date : isoDay(new Date());
      const blocks = await prisma.venue_date_blocks.findMany({
        where: { venue_id: { in: ids }, end_date: { gte: new Date(`${from}T00:00:00.000Z`) } },
        include: { venue: { select: { id: true, name: true } } },
        orderBy: { start_date: 'asc' }
      });
      res.json(blocks.map(b => ({ ...view(b), venue_data: b.venue })));
    } catch (error) {
      console.error('[date-blocks] List all failed', error);
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/venues/:id/date-blocks?past=true — upcoming blocks (and past ones on request).
  app.get('/api/venues/:id/date-blocks', isAuthenticated, async (req, res) => {
    try {
      if (!(await canAccessVenue(req, req.params.id))) return res.status(403).json({ error: 'No tienes acceso a esta cabaña' });
      const today = new Date(`${isoDay(new Date())}T00:00:00.000Z`);
      const blocks = await prisma.venue_date_blocks.findMany({
        where: { venue_id: req.params.id, ...(req.query.past === 'true' ? {} : { end_date: { gte: today } }) },
        orderBy: { start_date: 'asc' }
      });
      res.json(blocks.map(view));
    } catch (error) {
      console.error('[date-blocks] List failed', error);
      res.status(500).json({ error: error.message });
    }
  });

  // POST /api/venues/:id/date-blocks { start_date, end_date, description }
  app.post('/api/venues/:id/date-blocks', isAuthenticated, async (req, res) => {
    try {
      if (!(await canAccessVenue(req, req.params.id, 'venues:edit'))) return res.status(403).json({ error: 'No tienes permiso para editar esta cabaña' });
      const data = parseBlock(req.body);
      if (data.error) return res.status(400).json({ error: data.error });
      // Bookings already on those days are kept: the team is told so it can move them.
      const bookings = await prisma.accommodations.findMany({
        where: { venue: req.params.id, cancelled_at: null, date: { gte: new Date(data.start_date.getTime() - 3 * DAY), lte: data.end_date } },
        select: { id: true, date: true, duration: true }
      });
      const overlapping = bookings.filter(b => {
        const start = new Date(b.date);
        const end = new Date(start.getTime() + (parseInt(b.duration) || 43200) * 1000);
        return isoDay(start) <= isoDay(data.end_date) && isoDay(end) >= isoDay(data.start_date);
      });
      const block = await prisma.venue_date_blocks.create({
        data: { ...data, venue_id: req.params.id, created_by: req.user?.claims?.sub ? String(req.user.claims.sub) : null }
      });
      res.json({ ...view(block), overlapping_bookings: overlapping.map(b => ({ id: b.id, date: isoDay(b.date) })) });
    } catch (error) {
      console.error('[date-blocks] Create failed', error);
      res.status(500).json({ error: error.message });
    }
  });

  // DELETE /api/venues/:id/date-blocks/:blockId — the days are free again.
  app.delete('/api/venues/:id/date-blocks/:blockId', isAuthenticated, async (req, res) => {
    try {
      if (!(await canAccessVenue(req, req.params.id, 'venues:edit'))) return res.status(403).json({ error: 'No tienes permiso para editar esta cabaña' });
      if (!UUID.test(req.params.blockId)) return res.status(404).json({ error: 'Bloqueo no encontrado' });
      const deleted = await prisma.venue_date_blocks.deleteMany({ where: { id: req.params.blockId, venue_id: req.params.id } });
      if (!deleted.count) return res.status(404).json({ error: 'Bloqueo no encontrado' });
      res.json({ success: true });
    } catch (error) {
      console.error('[date-blocks] Delete failed', error);
      res.status(500).json({ error: error.message });
    }
  });
}

module.exports = { blockAsBooking, blockedBookings, findBlockOverlap, blockedMessage, parseBlock, registerDateBlockRoutes };
