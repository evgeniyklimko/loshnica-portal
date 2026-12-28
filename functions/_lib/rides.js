export function isSameOrigin(request) {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(request.url).origin);
}

export function cleanText(value, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function parseRideInput(body) {
  const mode = cleanText(body?.mode, 20);
  const origin = cleanText(body?.origin, 120);
  const destination = cleanText(body?.destination, 120);
  const via = cleanText(body?.via, 300);
  const fare = cleanText(body?.fare, 80) || "Договорная";
  const contact = cleanText(body?.contact, 120);
  const departureAt = cleanText(body?.departure_at, 40);
  const recurrence = cleanText(body?.recurrence, 20) || "none";
  const seats = Number(body?.seats ?? 1);
  const timezoneOffset = Number(body?.timezone_offset_minutes ?? 0);
  const departure = new Date(departureAt);

  if (!["driver", "passenger"].includes(mode)) return { error: "Выберите, едете вы за рулём или ищете машину." };
  if (origin.length < 2 || destination.length < 2) return { error: "Укажите место отправления и назначения." };
  if (!departureAt || Number.isNaN(departure.getTime())) return { error: "Укажите корректные дату и время поездки." };
  if (departure.getTime() < Date.now() - 60 * 60 * 1000 || departure.getTime() > Date.now() + 90 * 86400000) {
    return { error: "Дата поездки должна быть в пределах ближайших 90 дней." };
  }
  if (!Number.isInteger(seats) || seats < 1 || seats > 8) return { error: "Количество мест должно быть от 1 до 8." };
  if (!Number.isInteger(timezoneOffset) || timezoneOffset < -840 || timezoneOffset > 840) return { error: "Некорректный часовой пояс." };
  if (contact.length < 2) return { error: "Укажите способ связи." };
  if (!["none", "weekdays"].includes(recurrence)) return { error: "Некорректная периодичность поездки." };

  const expiresAt = new Date(departure.getTime() + (recurrence === "weekdays" ? 30 : 1) * 86400000).toISOString();
  return {
    value: {
      mode, origin, destination, via: via || null, departure_at: departure.toISOString(),
      time_flexible: body?.time_flexible === true ? 1 : 0, seats, fare,
      luggage: body?.luggage === true ? 1 : 0,
      child_seat: body?.child_seat === true ? 1 : 0,
      pets: body?.pets === true ? 1 : 0,
      parcel: body?.parcel === true ? 1 : 0,
      contact, contact_public: body?.contact_public === true ? 1 : 0,
      recurrence, timezone_offset_minutes: timezoneOffset, expires_at: expiresAt
    }
  };
}

export function rideSelectSql(publicOnly = true) {
  return "SELECT r.id, r.mode, r.origin, r.destination, r.via, r.departure_at, r.time_flexible, " +
    "CASE WHEN r.mode = 'driver' THEN MAX(0, r.seats - COALESCE((SELECT SUM(rrc.requested_seats) " +
    "FROM ride_conversations cc JOIN ride_requests rrc ON rrc.id = cc.request_id " +
    "WHERE cc.ride_id = r.id AND cc.status = 'confirmed'), 0)) ELSE r.seats END AS seats, " +
    "r.fare, r.luggage, r.child_seat, r.pets, r.parcel, " +
    (publicOnly ? "CASE WHEN r.contact_public = 1 THEN r.contact ELSE NULL END AS contact, " : "r.contact, ") +
    "r.contact_public, r.recurrence, r.timezone_offset_minutes, r.expires_at, " +
    "CASE WHEN r.status NOT IN ('active', 'full') THEN r.status " +
    "WHEN datetime(r.expires_at) <= CURRENT_TIMESTAMP OR (r.recurrence <> 'weekdays' AND datetime(r.departure_at) <= CURRENT_TIMESTAMP) THEN 'expired' " +
    "WHEN r.mode = 'driver' AND (r.seats - COALESCE((SELECT SUM(rrc.requested_seats) " +
    "FROM ride_conversations cc JOIN ride_requests rrc ON rrc.id = cc.request_id " +
    "WHERE cc.ride_id = r.id AND cc.status = 'confirmed'), 0)) <= 0 THEN 'full' " +
    "WHEN r.mode = 'passenger' AND EXISTS (SELECT 1 FROM ride_conversations cc " +
    "WHERE cc.ride_id = r.id AND cc.status = 'confirmed') THEN 'matched' " +
    "ELSE r.status END AS status, r.created_at, " +
    "u.display_name AS author_name, u.telegram_picture_url AS author_avatar, " +
    "CASE WHEN u.honorary_resident_awarded_at IS NOT NULL THEN 'Почётный житель' ELSE u.participant_type END AS author_badge " +
    "FROM rides r JOIN users u ON u.id = r.author_id ";
}
