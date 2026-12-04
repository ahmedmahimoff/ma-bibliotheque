import type { LookupResult, LookupSource } from '../types';
import { normaliserAuteur, normaliserListeThemes } from '../utils/normalizers';

type LookupField = 'title' | 'author' | 'description' | 'pageCount' | 'themes' | 'cover';

interface SourceResult {
  source: LookupSource;
  title?: string;
  author?: string;
  description?: string;
  pageCount?: number;
  themes?: string[];
  coverUrls?: string[];
}

/** Retourne l'ISBN nettoyé (10 ou 13 caractères) ou null s'il est invalide. */
export function normalizeIsbn(raw: string): string | null {
  const isbn = raw.replace(/[\s-]/g, '').toUpperCase();
  return /^\d{13}$/.test(isbn) || /^\d{9}[\dX]$/.test(isbn) ? isbn : null;
}

/** Convertit un ISBN-13 commençant par 978 en ISBN-10. */
export function isbn13ToIsbn10(isbn13: string): string | null {
  const isbn = normalizeIsbn(isbn13);
  if (!isbn || isbn.length !== 13 || !isbn.startsWith('978')) return null;

  const firstNine = isbn.slice(3, 12);
  const weightedSum = [...firstNine].reduce(
    (sum, digit, index) => sum + Number(digit) * (10 - index),
    0,
  );
  const checkDigit = (11 - (weightedSum % 11)) % 11;
  return `${firstNine}${checkDigit === 10 ? 'X' : checkDigit}`;
}

/** Convertit un ISBN-10 en ISBN-13 (préfixe 978). */
export function isbn10ToIsbn13(isbn10: string): string | null {
  const isbn = normalizeIsbn(isbn10);
  if (!isbn || isbn.length !== 10) return null;

  const firstTwelve = `978${isbn.slice(0, 9)}`;
  const weightedSum = [...firstTwelve].reduce(
    (sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3),
    0,
  );
  const checkDigit = (10 - (weightedSum % 10)) % 10;
  return `${firstTwelve}${checkDigit}`;
}

function cleanThemes(raw: string[]): string[] {
  const seen = new Set<string>();
  const themes: string[] = [];
  raw
    .flatMap((category) => category.split('/'))
    .map((theme) => theme.trim())
    .filter((theme) => theme && theme.toLowerCase() !== 'general')
    .forEach((theme) => {
      const key = theme.toLocaleLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        themes.push(theme);
      }
    });
  return themes;
}

function stripHtml(html: string): string {
  const withBreaks = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n');
  const text = new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent ?? '';
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

const openLibraryCover = (isbn: string) =>
  `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function normalizeIdentifier(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

/* ---------- Google Books ---------- */

interface GoogleVolumeInfo {
  title?: string;
  authors?: string[];
  description?: string;
  pageCount?: number;
  categories?: string[];
  industryIdentifiers?: { type: string; identifier: string }[];
  imageLinks?: { thumbnail?: string; smallThumbnail?: string };
}

interface GoogleResponse {
  items?: { volumeInfo?: GoogleVolumeInfo }[];
}

async function fetchGoogleResult(
  query: string,
  isbn13: string,
  isbn10: string | null,
  signal: AbortSignal,
  requireMatchingIdentifier: boolean,
): Promise<SourceResult | null> {
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=10`;
  const response = await fetch(url, { signal });
  if (!response.ok) return null;

  const json = (await response.json()) as GoogleResponse;
  const match = requireMatchingIdentifier
    ? json.items?.find(({ volumeInfo }) =>
        volumeInfo?.industryIdentifiers?.some(({ identifier }) => {
          const normalized = normalizeIdentifier(identifier);
          return normalized === isbn13 || (isbn10 !== null && normalized === isbn10);
        }),
      )
    : json.items?.[0];
  const volume = match?.volumeInfo;
  if (!volume?.title?.trim()) return null;

  const thumbnail = (volume.imageLinks?.thumbnail ?? volume.imageLinks?.smallThumbnail ?? '')
    .replace('http://', 'https://')
    .replace('&edge=curl', '');
  const coverUrls = thumbnail
    ? [...new Set([thumbnail.replace(/zoom=\d/, 'zoom=3'), thumbnail])]
    : [];

  return {
    source: 'googlebook',
    title: volume.title.trim(),
    author: volume.authors?.filter(Boolean).join(', '),
    description: volume.description ? stripHtml(volume.description) : '',
    pageCount: asNumber(volume.pageCount),
    themes: cleanThemes(volume.categories ?? []),
    coverUrls,
  };
}

async function fromGoogle(
  isbn13: string,
  isbn10: string | null,
  signal: AbortSignal,
): Promise<SourceResult | null> {
  const exact = await fetchGoogleResult(`isbn:${isbn13}`, isbn13, isbn10, signal, false);
  if (exact) return exact;

  const candidates = [isbn13, ...(isbn10 ? [isbn10] : [])];
  for (const isbn of candidates) {
    const result = await fetchGoogleResult(isbn, isbn13, isbn10, signal, true);
    if (result) return result;
  }
  return null;
}

/* ---------- Open Library ---------- */

interface OpenLibraryEdition {
  title?: string;
  number_of_pages?: number;
  works?: { key?: string }[];
  authors?: { name?: string }[];
  cover?: { large?: string; medium?: string };
}

interface OpenLibraryWork {
  description?: string | { value?: string };
  subjects?: string[];
}

async function fetchOpenLibraryEdition(
  isbn: string,
  signal: AbortSignal,
): Promise<OpenLibraryEdition | null> {
  const response = await fetch(`https://openlibrary.org/isbn/${isbn}.json`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) return null;
  const json: unknown = await response.json();
  return isRecord(json) ? (json as OpenLibraryEdition) : null;
}

async function fromOpenLibrary(
  isbn13: string,
  isbn10: string | null,
  signal: AbortSignal,
): Promise<SourceResult | null> {
  let edition: OpenLibraryEdition | null = null;
  for (const isbn of [isbn13, ...(isbn10 ? [isbn10] : [])]) {
    edition = await fetchOpenLibraryEdition(isbn, signal);
    if (edition?.title) break;
  }
  if (!edition?.title) return null;

  let description = '';
  let subjects: string[] = [];
  const workKey = edition.works?.[0]?.key;
  if (workKey) {
    const response = await fetch(`https://openlibrary.org${workKey}.json`, { signal });
    if (response.ok) {
      const json: unknown = await response.json();
      if (isRecord(json)) {
        const work = json as OpenLibraryWork;
        description =
          typeof work.description === 'string'
            ? work.description
            : stringValue(work.description?.value);
        subjects = work.subjects ?? [];
      }
    }
  }

  const coverUrls = [
    edition.cover?.large,
    edition.cover?.medium,
    openLibraryCover(isbn13),
  ].filter((url): url is string => Boolean(url));

  return {
    source: 'openlibrary',
    title: edition.title.trim(),
    author: edition.authors?.map((author) => author.name?.trim() ?? '').filter(Boolean).join(', '),
    description,
    pageCount: asNumber(edition.number_of_pages),
    themes: cleanThemes(subjects),
    coverUrls: [...new Set(coverUrls)],
  };
}

/* ---------- BnF Catalogue Général ---------- */

function xmlValues(document: Document, localName: string): string[] {
  return [...document.getElementsByTagNameNS('*', localName)]
    .map((element) => element.textContent?.trim() ?? '')
    .filter(Boolean);
}

function parsePageCount(values: string[]): number | undefined {
  for (const value of values) {
    const match = value.match(/\b(\d{1,4})\s*p(?:ages?)?\b/i);
    if (match) return asNumber(Number(match[1]));
  }
  return undefined;
}

async function fromBnf(isbn13: string, signal: AbortSignal): Promise<SourceResult | null> {
  const query = `https://catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&query=bib.isbn%20all%20%22${encodeURIComponent(isbn13)}%22&recordSchema=dublincore`;
  let response: Response;
  try {
    response = await fetch(query, { signal });
    if (!response.ok) throw new Error(`BnF returned ${response.status}`);
  } catch (error) {
    if (signal.aborted) throw error;
    response = await fetch(`https://corsproxy.io/?${encodeURIComponent(query)}`, { signal });
    if (!response.ok) return null;
  }

  const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
  if (xml.querySelector('parsererror')) return null;
  const title = xmlValues(xml, 'title')[0];
  if (!title) return null;

  const descriptions = xmlValues(xml, 'description');
  const formats = xmlValues(xml, 'format');
  return {
    source: 'bnf',
    title,
    author: xmlValues(xml, 'creator').join(', '),
    description: descriptions.sort((a, b) => b.length - a.length)[0] ?? '',
    pageCount: parsePageCount([...formats, ...descriptions]),
    themes: cleanThemes(xmlValues(xml, 'subject')),
  };
}

/* ---------- Wikidata ---------- */

interface WikidataBindingValue {
  value?: string;
}

interface WikidataBinding {
  itemLabel?: WikidataBindingValue;
  authorLabel?: WikidataBindingValue;
  genreLabel?: WikidataBindingValue;
  image?: WikidataBindingValue;
}

interface WikidataResponse {
  results?: { bindings?: WikidataBinding[] };
}

async function fromWikidata(
  isbn13: string,
  isbn10: string | null,
  signal: AbortSignal,
): Promise<SourceResult | null> {
  const isbnValues = [isbn13, ...(isbn10 ? [isbn10] : [])]
    .map((isbn) => `"${isbn}"`)
    .join(' ');
  const sparql = `
    SELECT ?itemLabel ?authorLabel ?genreLabel ?image WHERE {
      VALUES ?isbn { ${isbnValues} }
      { ?item wdt:P212 ?isbn } UNION { ?item wdt:P957 ?isbn }
      OPTIONAL { ?item wdt:P50 ?author. }
      OPTIONAL { ?item wdt:P136 ?genre. }
      OPTIONAL { ?item wdt:P18 ?image. }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". }
    }
    LIMIT 20
  `;
  const url = `https://query.wikidata.org/sparql?query=${encodeURIComponent(sparql)}&format=json`;
  const response = await fetch(url, {
    signal,
    headers: { Accept: 'application/sparql-results+json' },
  });
  if (!response.ok) return null;

  const json = (await response.json()) as WikidataResponse;
  const bindings = json.results?.bindings ?? [];
  const first = bindings[0];
  if (!first) return null;

  const authors = bindings
    .map((binding) => stringValue(binding.authorLabel?.value))
    .filter(Boolean);
  const genres = bindings
    .map((binding) => stringValue(binding.genreLabel?.value))
    .filter(Boolean);

  return {
    source: 'wikidata',
    title: stringValue(first.itemLabel?.value),
    author: [...new Set(authors)].join(', '),
    themes: cleanThemes(genres),
    coverUrls: first.image?.value ? [first.image.value] : [],
  };
}

async function withSourceTimeout(
  fetchSource: (signal: AbortSignal) => Promise<SourceResult | null>,
): Promise<SourceResult | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    return await fetchSource(controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}

function firstValue(
  results: SourceResult[],
  field: 'title' | 'author',
  priority: LookupSource[],
): { value: string; source: LookupSource } | undefined {
  for (const source of priority) {
    const result = results.find((entry) => entry.source === source);
    const value = result?.[field]?.trim();
    if (value) return { value, source };
  }
  return undefined;
}

function mergeResults(isbn: string, results: SourceResult[]): LookupResult | null {
  const priority: LookupSource[] = ['bnf', 'googlebook', 'openlibrary', 'wikidata'];
  const title = firstValue(results, 'title', priority);
  if (!title) return null;

  const author = firstValue(results, 'author', priority);
  const descriptionResult = results
    .filter((result) => Boolean(result.description?.trim()))
    .sort((a, b) => (b.description?.length ?? 0) - (a.description?.length ?? 0))[0];
  const pageResult = ['bnf', 'googlebook', 'openlibrary']
    .map((source) => results.find((result) => result.source === source))
    .find((result) => (result?.pageCount ?? 0) > 0);

  const themesPriority: LookupSource[] = ['bnf', 'googlebook', 'openlibrary', 'wikidata'];
  const themeResults = themesPriority
    .map((source) => results.find((result) => result.source === source))
    .filter((result): result is SourceResult => result !== undefined);
  const themes = normaliserListeThemes(
    cleanThemes(themeResults.flatMap((result) => result.themes ?? [])),
  ).slice(0, 6);
  const coverResult = ['googlebook', 'openlibrary', 'wikidata']
    .map((source) => results.find((result) => result.source === source && result.coverUrls?.length))
    .find((result) => result !== undefined);
  const sources: NonNullable<LookupResult['sources']> = {
    title: title.source,
  };
  if (author) sources.author = author.source;
  if (descriptionResult) sources.description = descriptionResult.source;
  if (pageResult?.pageCount) sources.pageCount = pageResult.source;
  if (themes.length > 0) {
    const themeSource = themeResults.find((result) => (result.themes?.length ?? 0) > 0);
    if (themeSource) sources.themes = themeSource.source;
  }
  if (coverResult) sources.cover = coverResult.source;

  return {
    source: title.source,
    draft: {
      isbn,
      title: title.value,
      author: normaliserAuteur(author?.value ?? ''),
      description: descriptionResult?.description?.trim() ?? '',
      pageCount: pageResult?.pageCount ?? 0,
      themes,
    },
    coverUrls: coverResult?.coverUrls ?? [],
    sources,
  };
}

/** Interroge les catalogues en parallèle et fusionne les informations trouvées. */
export async function lookupIsbn(rawIsbn: string): Promise<LookupResult | null> {
  const isbn = normalizeIsbn(rawIsbn);
  if (!isbn) return null;

  const isbn13 = isbn.length === 13 ? isbn : isbn10ToIsbn13(isbn);
  const isbn10 = isbn.length === 10 ? isbn : isbn13ToIsbn10(isbn);
  if (!isbn13) return null;

  const settled = await Promise.allSettled([
    withSourceTimeout((signal) => fromGoogle(isbn13, isbn10, signal)),
    withSourceTimeout((signal) => fromOpenLibrary(isbn13, isbn10, signal)),
    withSourceTimeout((signal) => fromBnf(isbn13, signal)),
    withSourceTimeout((signal) => fromWikidata(isbn13, isbn10, signal)),
  ]);
  const results = settled.flatMap((result) =>
    result.status === 'fulfilled' && result.value ? [result.value] : [],
  );
  return mergeResults(isbn, results);
}
