const CYRILLIC_REGEX = /[\u0400-\u04FF]/;

const CYRILLIC_TO_LATIN_LOWER: Record<string, string> = {
  // Russian (Lexilogos / ISO 9 scientific transliteration)
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'ë',
  ж: 'ž',
  з: 'z',
  и: 'i',
  й: 'j',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'č',
  ш: 'š',
  щ: 'šč',
  ъ: 'ʺ',
  ы: 'y',
  ь: "'",
  э: 'è',
  ю: 'ju',
  я: 'ja',
  // Ukrainian / Belarusian / South Slavic extras
  є: 'je',
  і: 'i',
  ї: 'ji',
  ґ: 'g',
  ў: 'ŭ',
  ђ: 'đ',
  ј: 'j',
  љ: 'lj',
  њ: 'nj',
  ћ: 'ć',
  џ: 'dž',
};

function isUpperCyrillic(ch: string | undefined): boolean {
  if (!ch) return false;
  const lower = ch.toLowerCase();
  return lower !== ch && lower in CYRILLIC_TO_LATIN_LOWER;
}

export function hasCyrillic(text: string): boolean {
  return CYRILLIC_REGEX.test(text);
}

/**
 * Transliterates Cyrillic text to Latin using Lexilogos / ISO 9 Russian rules
 * (e.g. "Я забираю снова этот кэш" -> "Ja zabiraju snova ètot kèš").
 */
export function transliterateCyrillicToLatin(text: string): string {
  if (!text || !CYRILLIC_REGEX.test(text)) return text;

  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const lower = ch.toLowerCase();
    const mapped = CYRILLIC_TO_LATIN_LOWER[lower];
    if (mapped === undefined) {
      out += ch;
      continue;
    }

    const isUpper = ch !== lower;
    if (!isUpper || mapped.length === 0) {
      out += isUpper ? mapped.toUpperCase() : mapped;
      continue;
    }

    if (mapped.length === 1) {
      out += mapped.toUpperCase();
      continue;
    }

    // For multi-letter mappings (Ja, Ju, Šč, etc.), use ALL CAPS only inside ALL-CAPS words
    const prevUpper = isUpperCyrillic(text[i - 1]);
    const nextUpper = isUpperCyrillic(text[i + 1]);
    if (prevUpper || nextUpper) {
      out += mapped.toUpperCase();
    } else {
      out += mapped[0].toUpperCase() + mapped.slice(1);
    }
  }

  return out;
}
