// Допоміжний модуль перевірки цілісності для записів ваги у Cloudflare KV.
// Відповідає за:
// - нормалізацію та відсіювання невалідних записів
// - обчислення SHA-256 контрольної суми
// - запис у KV з наступним контрольним читанням і звірянням

/**
 * Нормалізує масив записів ваги та рахує кількість відкинутих елементів.
 */
export function normalizeWeightRecords(rawRecords) {
  if (!Array.isArray(rawRecords)) {
    return { records: [], droppedInvalidCount: 0 };
  }

  let droppedInvalidCount = 0;
  const records = [];

  for (const item of rawRecords) {
    if (!item || typeof item !== 'object') {
      droppedInvalidCount += 1;
      continue;
    }

    const weight = Number(item.weight);
    const dateMs = Date.parse(item.date);

    if (!Number.isFinite(weight) || weight <= 0 || weight > 80 || Number.isNaN(dateMs)) {
      droppedInvalidCount += 1;
      continue;
    }

    const roundedWeight = Math.round(weight * 100) / 100;
    const isoDate = new Date(dateMs).toISOString();

    records.push({
      id: item.id ? String(item.id) : `${dateMs}_${roundedWeight.toFixed(2)}`,
      weight: roundedWeight,
      date: isoDate
    });
  }

  records.sort((a, b) => new Date(b.date) - new Date(a.date));

  return { records, droppedInvalidCount };
}

/**
 * Обчислює короткий SHA-256 хеш канонічного JSON-масиву записів.
 */
export async function computeIntegrityChecksum(records) {
  const canonical = JSON.stringify(Array.isArray(records) ? records : []);
  const bytes = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest('SHA-256', bytes);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}

/**
 * Записує нормалізований масив у KV і виконує контрольне читання з перевіркою цілісності.
 */
export async function saveAndVerifyWeightRecords(kv, kvKey, rawRecords) {
  const { records, droppedInvalidCount } = normalizeWeightRecords(rawRecords);
  const serialized = JSON.stringify(records);
  const expectedChecksum = await computeIntegrityChecksum(records);

  await kv.put(kvKey, serialized);

  const storedRaw = await kv.get(kvKey);
  let storedParsed = null;

  try {
    storedParsed = storedRaw ? JSON.parse(storedRaw) : null;
  } catch {
    storedParsed = null;
  }

  const storedArray = Array.isArray(storedParsed) ? storedParsed : [];
  const storedChecksum = await computeIntegrityChecksum(storedArray);

  const integrityOk =
    Array.isArray(storedParsed) &&
    storedArray.length === records.length &&
    storedChecksum === expectedChecksum;

  return {
    integrityOk,
    count: records.length,
    savedCount: storedArray.length,
    droppedInvalidCount,
    checksum: expectedChecksum,
    storedChecksum
  };
}