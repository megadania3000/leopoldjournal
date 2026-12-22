// Спільний модуль утиліт для клієнтських сторінок щоденника улюбленців.
// Експортує константи API/ключів, безпечне читання/запис localStorage,
// транслітерацію, екранування HTML, нормалізацію профілів та форматування дат.
window.PetShared = (() => {
  // Базові маршрути серверного Cloudflare Worker.
  const API = {
    weights: '/api/weights',
    pets: '/api/pets'
  };

  // Ключі localStorage для кешування профілів, міграції та стану видалення.
  const KEYS = {
    customPets: 'custom_pets_v1',
    petsCache: 'pets_index_cache_v1',
    petsMigrated: 'pets_migrated_v1',
    deletedPets: 'deleted_pets_v1',
    selectedPet: 'selected_pet_id'
  };

  // Таблиця транслітерації українських літер у латиницю для формування безпечних id та шляхів до фото.
  const UA_MAP = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'h', 'ґ': 'g', 'д': 'd', 'е': 'e', 'є': 'ye',
    'ж': 'zh', 'з': 'z', 'и': 'y', 'і': 'i', 'ї': 'yi', 'й': 'y', 'к': 'k', 'л': 'l',
    'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
    'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ь': '',
    'ю': 'yu', 'я': 'ya', 'ʼ': '', "'": '', '’': ''
  };

  /**
   * Перетворює ім'я або id улюбленця на безпечний slug (латиниця, цифри, '-' та '_').
   * Використовується для id профілю, ключів сховища та шляху /avatars/<slug>.png.
   */
  function nameToSlug(name) {
    const lower = String(name || '').trim().toLowerCase();
    let out = '';
    for (const ch of lower) {
      out += Object.prototype.hasOwnProperty.call(UA_MAP, ch) ? UA_MAP[ch] : ch;
    }
    return out.replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'pet';
  }

  /**
   * Екранує спецсимволи HTML, щоб уникнути XSS при підстановці даних у шаблонні рядки.
   */
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Безпечно читає та парсить JSON із localStorage.
   * Повертає fallback, якщо ключ відсутній або дані пошкоджені.
   */
  function readJson(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  /**
   * Читає значення з localStorage і гарантує повернення масиву.
   */
  function readJsonArray(key) {
    const parsed = readJson(key, []);
    return Array.isArray(parsed) ? parsed : [];
  }

  /**
   * Безпечно серіалізує та записує значення у localStorage.
   * Повертає true у разі успіху або false, якщо сховище недоступне/переповнене.
   */
  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Повертає ключ localStorage для записів ваги конкретного улюбленця.
   */
  function getStorageKey(petId) {
    const slug = nameToSlug(petId);
    return `${slug}_weight_records_v1`;
  }

  /**
   * Повертає ключ-прапорець несинхронізованих локальних змін ваги.
   */
  function getDirtyKey(petId) {
    return `${getStorageKey(petId)}_dirty`;
  }

  /**
   * Приводить сирий об'єкт профілю (з API або localStorage) до єдиної структури,
   * щоб index.html та pet.html однаково читали поля, фото й ключі кешу.
   */
  function normalizePet(raw) {
    const id = nameToSlug(raw?.id || raw?.name || 'pet');
    const isDog = raw?.species === 'dog';
    const storageKey = raw?.storageKey || getStorageKey(id);

    return {
      id,
      name: String(raw?.name || id).trim(),
      species: isDog ? 'dog' : 'cat',
      speciesLabel: raw?.speciesLabel || (isDog ? 'Пес' : 'Кіт'),
      emoji: raw?.emoji || (isDog ? '🐶' : '🐱'),
      breed: String(raw?.breed || (isDog ? 'Пес' : 'Кіт')).trim(),
      photo: raw?.photo || `/avatars/${id}.png?v=1`,
      fallbackPhoto: isDog
        ? 'https://placehold.co/240x240/e0f2fe/075985?text=🐶'
        : '/apple-touch-icon.png?v=1',
      birthDate: String(raw?.birthDate || ''),
      adoptedDate: String(raw?.adoptedDate || ''),
      storageKey,
      dirtyKey: `${storageKey}_dirty`,
      useCloudApi: raw?.useCloudApi !== false
    };
  }

  /**
   * Безпечно перетворює ISO-рядок на Date; повертає null для порожніх або невалідних дат.
   */
  function parseDateSafe(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  /**
   * Форматує дату у вигляді ДД.ММ.РРРР для української локалі.
   */
  function formatDateOnly(iso) {
    const d = parseDateSafe(iso);
    if (!d) return '—';
    return d.toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  /**
   * Форматує дату та час (ДД.ММ.РРРР, ГГ:ХХ) для списку історії та підказок графіка.
   */
  function formatDateTime(iso) {
    const d = parseDateSafe(iso);
    if (!d) return '—';
    return d.toLocaleString('uk-UA', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Форматує коротку дату (ДД.ММ) для підписів осі X на SVG-графіку.
   */
  function formatShortDate(iso) {
    const d = parseDateSafe(iso);
    if (!d) return '—';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}.${month}`;
  }

  /**
   * Рахує та форматує тривалість від заданої дати до сьогодні (наприклад, "2 р. 7 міс.").
   */
  function formatDuration(fromIso) {
    const start = parseDateSafe(fromIso);
    if (!start) return '—';
    const now = new Date();
    let years = now.getFullYear() - start.getFullYear();
    let months = now.getMonth() - start.getMonth();
    // Коригуємо місяць, якщо поточний день місяця ще не настав.
    if (now.getDate() < start.getDate()) months--;
    if (months < 0) {
      years--;
      months += 12;
    }
    if (years <= 0 && months <= 0) return 'менше місяця';
    const parts = [];
    if (years > 0) parts.push(`${years} р.`);
    if (months > 0) parts.push(`${months} міс.`);
    return parts.join(' ');
  }

  // Публічний API модуля для підключення через <script src="/shared.js"></script>.
  return {
    API,
    KEYS,
    nameToSlug,
    escapeHtml,
    readJson,
    readJsonArray,
    writeJson,
    getStorageKey,
    getDirtyKey,
    normalizePet,
    formatDateOnly,
    formatDateTime,
    formatShortDate,
    formatDuration
  };
})();