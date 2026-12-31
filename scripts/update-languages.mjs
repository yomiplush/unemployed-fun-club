#!/usr/bin/env node
/**
 * Builds src/i18n/languages.json from authoritative language registries.
 *
 * Sources (fetched at update time, never at site build time):
 *  - IANA Language Subtag Registry
 *  - ISO 639-3 Code Set (SIL)
 *  - Unicode CLDR: likelySubtags, language display names for the published
 *    UI locales, and the CLDR version.
 *  - Autonyms cached in scripts/sources/autonyms.json (CLDR via Babel).
 *
 * The build only reads the committed, validated languages.json. If fetching
 * fails, this script leaves the previous committed data untouched.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'src/i18n/languages.json');
const LOG_FILE = path.join(ROOT, 'scripts/sources/language-update-log.json');
const DOC_FILE = path.join(ROOT, 'docs/LANGUAGE-DATA.md');
const AUTONYM_FILE = path.join(ROOT, 'scripts/sources/autonyms.json');

const PUBLISHED = ['ja', 'en', 'ko', 'zh-Hans', 'es', 'pt-BR'];
const MACHINE = ['ko', 'zh-Hans', 'es', 'pt-BR'];
const UI_LOCALES = ['ja', 'en', 'ko', 'zh-Hans', 'es', 'pt-BR'];
const CLDR_LOCALE_FILE = {
  ja: 'ja',
  en: 'en',
  ko: 'ko',
  'zh-Hans': 'zh-Hans',
  es: 'es',
  'pt-BR': 'pt',
};

const URLS = {
  iana: 'https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry',
  iso6393: 'https://iso639-3.sil.org/sites/iso639-3/files/downloads/iso-639-3.tab',
  likelySubtags:
    'https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-core/supplemental/likelySubtags.json',
  cldrPackage:
    'https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-core/package.json',
  cldrLanguages: (locale) =>
    `https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-localenames-full/main/${locale}/languages.json`,
};

/** Scripts written right-to-left. */
const RTL_SCRIPTS = new Set([
  'Adlm', 'Arab', 'Armi', 'Avst', 'Chrs', 'Elym', 'Hatr', 'Hebr', 'Khar', 'Lydi',
  'Mand', 'Mani', 'Mend', 'Merc', 'Mero', 'Narb', 'Nbat', 'Nkoo', 'Ougr', 'Palm',
  'Phli', 'Phlp', 'Phnx', 'Prti', 'Rohg', 'Samr', 'Sarb', 'Sogd', 'Sogo', 'Syrc',
  'Thaa', 'Ugar', 'Yezi',
]);

/** Additional meaningful locale variants (never the full region × language grid). */
const VARIANTS = [
  {
    tag: 'zh-Hans',
    autonym: '简体中文',
    script: 'Hans',
    status: 'machine',
    fallback: null,
    aliases: ['Chinese (Simplified)', 'Simplified Mandarin Chinese', '中国語 (簡体字)'],
    names: {
      ja: '簡体中国語',
      en: 'Simplified Chinese',
      ko: '중국어(간체)',
      'zh-Hans': '简体中文',
      es: 'chino simplificado',
      'pt-BR': 'chinês simplificado',
    },
  },
  {
    tag: 'zh-Hant',
    autonym: '繁體中文',
    script: 'Hant',
    status: 'translating',
    fallback: 'zh-Hans',
    aliases: ['Chinese (Traditional)', 'Traditional Mandarin Chinese', '中国語 (繁体字)'],
    names: {
      ja: '繁体中国語',
      en: 'Traditional Chinese',
      ko: '중국어(번체)',
      'zh-Hans': '繁体中文',
      es: 'chino tradicional',
      'pt-BR': 'chinês tradicional',
    },
  },
  {
    tag: 'pt-BR',
    autonym: 'português (Brasil)',
    script: 'Latn',
    status: 'machine',
    fallback: null,
    aliases: ['Brazilian Portuguese', 'Português do Brasil', 'ブラジルポルトガル語'],
    names: {
      ja: 'ブラジルポルトガル語',
      en: 'Brazilian Portuguese',
      ko: '포르투갈어(브라질)',
      'zh-Hans': '巴西葡萄牙语',
      es: 'portugués de Brasil',
      'pt-BR': 'português (Brasil)',
    },
  },
  {
    tag: 'pt-PT',
    autonym: 'português (Portugal)',
    script: 'Latn',
    status: 'translating',
    fallback: 'pt-BR',
    aliases: ['European Portuguese', 'Português europeu'],
    names: {
      ja: 'ポルトガル語 (ポルトガル)',
      en: 'European Portuguese',
      ko: '포르투갈어(포르투갈)',
      'zh-Hans': '欧洲葡萄牙语',
      es: 'portugués de Portugal',
      'pt-BR': 'português (Portugal)',
    },
  },
  {
    tag: 'es-419',
    autonym: 'español (Latinoamérica)',
    script: 'Latn',
    status: 'translating',
    fallback: 'es',
    aliases: ['Latin American Spanish', 'Español latinoamericano'],
    names: {
      ja: 'スペイン語 (ラテンアメリカ)',
      en: 'Latin American Spanish',
      ko: '스페인어(라틴 아메리카)',
      'zh-Hans': '拉丁美洲西班牙语',
      es: 'español latinoamericano',
      'pt-BR': 'espanhol latino-americano',
    },
  },
];

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': 'unemployed-fun-club-language-index/1.0' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  return response.text();
}

function parseIana(text) {
  const records = [];
  for (const chunk of text.split(/\n%%\n/)) {
    const fields = {};
    for (const line of chunk.split(/\r?\n/)) {
      const match = /^([A-Za-z][A-Za-z0-9-]*): (.*)$/.exec(line.trim());
      if (!match) continue;
      (fields[match[1]] ??= []).push(match[2]);
    }
    if (fields.Type) records.push(fields);
  }
  return records;
}

function parseIso(text) {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const header = lines[0].split('\t');
  const rows = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const cells = line.split('\t');
    const row = {};
    header.forEach((name, index) => {
      row[name] = (cells[index] ?? '').trim();
    });
    rows.push(row);
  }
  return rows;
}

function fallbackFor(tag) {
  if (PUBLISHED.includes(tag)) return null;
  const base = tag.split('-')[0];
  if (base === 'zh') return 'zh-Hans';
  if (base === 'pt') return 'pt-BR';
  if (base === 'es') return 'es';
  if (base === 'ko') return 'ko';
  if (base === 'ja') return 'ja';
  return 'en';
}

function unique(list) {
  return [...new Set(list.filter((item) => typeof item === 'string' && item.trim() !== ''))];
}

async function main() {
  const [ianaText, isoText, likelyText, cldrPkgText, ...cldrTexts] = await Promise.all([
    fetchText(URLS.iana),
    fetchText(URLS.iso6393),
    fetchText(URLS.likelySubtags),
    fetchText(URLS.cldrPackage),
    ...UI_LOCALES.map((locale) => fetchText(URLS.cldrLanguages(CLDR_LOCALE_FILE[locale]))),
  ]);

  const iana = parseIana(ianaText);
  const ianaFileDate = /^File-Date: (.+)$/m.exec(ianaText)?.[1] ?? null;
  const isoRows = parseIso(isoText);
  const likely = JSON.parse(likelyText)?.supplemental?.likelySubtags ?? {};
  const likelyMeta = JSON.parse(likelyText)?.supplemental?.version ?? {};
  const cldrPkg = JSON.parse(cldrPkgText);
  const cldrNames = {};
  UI_LOCALES.forEach((locale, index) => {
    const parsed = JSON.parse(cldrTexts[index]);
    const mainKey = Object.keys(parsed.main)[0];
    cldrNames[locale] = parsed.main[mainKey].localeDisplayNames.languages;
  });
  const autonymFile = JSON.parse(await readFile(AUTONYM_FILE, 'utf8'));
  const autonyms = autonymFile.autonyms ?? {};

  const languageRecords = iana.filter((record) => record.Type?.[0] === 'language');
  const ianaActive = new Map();
  const deprecatedAliases = new Map();
  for (const record of languageRecords) {
    const tag = record.Subtag?.[0];
    if (!tag) continue;
    if (record.Deprecated) {
      const preferred = record['Preferred-Value']?.[0];
      if (preferred) {
        if (!deprecatedAliases.has(preferred)) deprecatedAliases.set(preferred, []);
        deprecatedAliases.get(preferred).push(tag);
      }
      continue;
    }
    ianaActive.set(tag, record);
  }

  const scriptFor = (tag) => {
    const record = ianaActive.get(tag);
    const suppressed = record?.['Suppress-Script']?.[0];
    if (suppressed) return suppressed;
    const likelyTag = likely[tag] ?? likely[tag.split('-')[0]];
    return likelyTag?.split('-')[1] ?? 'Latn';
  };

  const living = isoRows.filter(
    (row) => ['I', 'M'].includes(row.Scope) && row.Language_Type === 'L',
  );
  const entries = [];
  const seen = new Set();

  for (const row of living) {
    const tag = row.Part1 || row.Id;
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    const record = ianaActive.get(tag);
    const englishName = cldrNames.en[tag] || row.Ref_Name || record?.Description?.[0] || tag;
    const names = {};
    for (const locale of UI_LOCALES) {
      names[locale] = cldrNames[locale][tag] || englishName;
    }
    const aliases = unique([
      ...(record?.Description ?? []),
      row.Part2b,
      row.Part2t,
      row.Ref_Name,
      ...(deprecatedAliases.get(tag) ?? []),
    ]).filter((alias) => alias !== englishName);
    const script = scriptFor(tag);
    const autonym = autonyms[tag] || englishName;
    entries.push({
      tag,
      autonym,
      autonymKnown: Object.hasOwn(autonyms, tag),
      names,
      aliases,
      script,
      dir: RTL_SCRIPTS.has(script) ? 'rtl' : 'ltr',
      status: MACHINE.includes(tag) ? 'machine' : PUBLISHED.includes(tag) ? 'reviewed' : 'translating',
      fallback: fallbackFor(tag),
    });
  }

  for (const variant of VARIANTS) {
    if (seen.has(variant.tag)) continue;
    seen.add(variant.tag);
    entries.push({
      tag: variant.tag,
      autonym: variant.autonym,
      autonymKnown: true,
      names: variant.names,
      aliases: unique([...variant.aliases, variant.tag]),
      script: variant.script,
      dir: RTL_SCRIPTS.has(variant.script) ? 'rtl' : 'ltr',
      status: variant.status,
      fallback: variant.fallback,
    });
  }

  entries.sort((a, b) => a.names.en.localeCompare(b.names.en, 'en') || a.tag.localeCompare(b.tag));

  const missingPublished = PUBLISHED.filter((tag) => !entries.some((entry) => entry.tag === tag));
  if (missingPublished.length > 0) {
    throw new Error(`Published locales missing from index: ${missingPublished.join(', ')}`);
  }

  const counts = {
    searchable: entries.length,
    reviewed: entries.filter((entry) => entry.status === 'reviewed').length,
    machine: entries.filter((entry) => entry.status === 'machine').length,
    translating: entries.filter((entry) => entry.status === 'translating').length,
    autonymKnown: entries.filter((entry) => entry.autonymKnown).length,
  };
  const expectedReviewed = PUBLISHED.length - MACHINE.length;
  if (counts.reviewed !== expectedReviewed) {
    throw new Error(`Expected ${expectedReviewed} reviewed locales, got ${counts.reviewed}`);
  }
  if (counts.reviewed + counts.machine !== PUBLISHED.length) {
    throw new Error(`Published locales are not all present: ${counts.reviewed} reviewed + ${counts.machine} machine`);
  }

  let previous = null;
  try {
    previous = JSON.parse(await readFile(OUT_FILE, 'utf8'));
  } catch {
    previous = null;
  }
  const previousByTag = new Map((previous?.languages ?? []).map((entry) => [entry.tag, entry]));
  const added = entries.filter((entry) => !previousByTag.has(entry.tag)).map((entry) => entry.tag);
  const removed = [...previousByTag.keys()].filter((tag) => !seen.has(tag));
  const statusChanges = entries
    .filter((entry) => {
      const before = previousByTag.get(entry.tag);
      return before && before.status !== entry.status;
    })
    .map((entry) => ({ tag: entry.tag, from: previousByTag.get(entry.tag).status, to: entry.status }));

  const generatedAt = new Date().toISOString();
  const data = {
    meta: {
      generatedAt,
      cldrVersion: cldrPkg.version ?? null,
      unicodeVersion: likelyMeta._unicodeVersion ?? null,
      ianaFileDate,
      iso6393DownloadedAt: generatedAt,
      counts,
      coverage: {
        iso6393LivingIndividual: living.filter((row) => row.Scope === 'I').length,
        iso6393LivingMacrolanguages: living.filter((row) => row.Scope === 'M').length,
        included: entries.length,
        missingFromIndex: [],
      },
      sources: [
        {
          name: 'IANA Language Subtag Registry',
          url: URLS.iana,
          version: ianaFileDate,
          sha256: sha256(ianaText),
          license: 'IANA registry data (see IANA terms of use)',
        },
        {
          name: 'ISO 639-3 Code Set',
          url: URLS.iso6393,
          version: generatedAt.slice(0, 10),
          sha256: sha256(isoText),
          license:
            'SIL ISO 639-3 Terms of Use: attribution to iso639-3.sil.org; do not modify/extend identifiers; do not redistribute the code set',
        },
        {
          name: 'Unicode CLDR (cldr-json)',
          url: 'https://github.com/unicode-org/cldr-json',
          version: cldrPkg.version ?? null,
          sha256: sha256(likelyText + cldrTexts.join('')),
          license: 'Unicode License V3',
        },
        {
          name: 'Autonyms (cached)',
          url: 'scripts/sources/autonyms.json',
          version: `Babel ${autonymFile.babelVersion ?? 'unknown'}`,
          sha256: sha256(JSON.stringify(autonyms)),
          license: 'Unicode CLDR data, Unicode License V3',
        },
      ],
      diff: {
        added: added.length,
        removed: removed.length,
        statusChanges,
      },
    },
    languages: entries,
  };

  const tempFile = `${OUT_FILE}.tmp`;
  await writeFile(tempFile, `${JSON.stringify(data, null, 2)}\n`);
  await rename(tempFile, OUT_FILE);

  let log = [];
  try {
    log = JSON.parse(await readFile(LOG_FILE, 'utf8'));
  } catch {
    log = [];
  }
  log.push({
    date: generatedAt,
    total: entries.length,
    counts,
    addedCount: added.length,
    removedCount: removed.length,
    added: previous ? added.slice(0, 200) : [],
    removed: removed.slice(0, 200),
    statusChanges,
    ianaFileDate,
    cldrVersion: cldrPkg.version ?? null,
  });
  await writeFile(LOG_FILE, `${JSON.stringify(log, null, 2)}\n`);

  const doc = `# Language data

Generated by \`npm run languages\` (\`scripts/update-languages.mjs\`). Do not edit \`src/i18n/languages.json\` by hand.

## Sources

| Source | Version | License | Notes |
| --- | --- | --- | --- |
| [IANA Language Subtag Registry](${URLS.iana}) | ${ianaFileDate ?? 'unknown'} | IANA registry data | Language subtags, descriptions, deprecated aliases |
| [ISO 639-3 Code Set](${URLS.iso6393}) | downloaded ${generatedAt.slice(0, 10)} | [SIL terms of use](https://iso639-3.sil.org/code_tables/download_tables): attribution to iso639-3.sil.org; identifiers must not be modified or extended; the code set itself must not be redistributed | Living individual languages and living macrolanguages |
| [Unicode CLDR \`cldr-json\`](https://github.com/unicode-org/cldr-json) | ${cldrPkg.version ?? 'unknown'} | Unicode License V3 | likelySubtags and display names for UI locales |
| Autonym cache | Babel ${autonymFile.babelVersion ?? 'unknown'} | Unicode License V3 | \`scripts/sources/autonyms.json\`; self names fall back to the confirmed English name where unknown |

## Coverage

- Living ISO 639-3 individual languages: ${data.meta.coverage.iso6393LivingIndividual}
- Living ISO 639-3 macrolanguages: ${data.meta.coverage.iso6393LivingMacrolanguages}
- Entries in the index: ${counts.searchable}
- Reviewed: ${counts.reviewed} · Machine translated: ${counts.machine} · Translation wanted: ${counts.translating}
- Autonyms confirmed from CLDR: ${counts.autonymKnown}

The published locales are ${PUBLISHED.map((tag) => `\`${tag}\``).join(', ')}.
Meaningful variants kept apart: ${VARIANTS.map((variant) => `\`${variant.tag}\``).join(', ')}.

## Updating

\`npm run languages\` fetches the sources above, validates the result, and replaces \`src/i18n/languages.json\` atomically. If fetching fails, the previously committed file is left untouched and the build continues to use that validated snapshot. The image build never calls the network. Every run appends counts and changes to \`scripts/sources/language-update-log.json\`.

Attribution for ISO 639-3: this index incorporates codes and reference names from [iso639-3.sil.org](https://iso639-3.sil.org/). Names in other languages, autonyms, scripts, directions, and translation status are additions and are not part of the ISO standard.
`;
  await writeFile(DOC_FILE, doc);

  console.log(
    `languages.json written: ${counts.searchable} entries (${counts.reviewed} reviewed, ${counts.translating} translation wanted), CLDR ${cldrPkg.version}, IANA ${ianaFileDate}`,
  );
  if (added.length + removed.length + statusChanges.length > 0) {
    console.log(
      `diff: +${added.length} / -${removed.length} / status changes ${statusChanges.length}`,
    );
  }
}

main().catch((error) => {
  console.error('Language data update failed. The previously validated src/i18n/languages.json was kept.');
  console.error(error);
  process.exitCode = 1;
});
