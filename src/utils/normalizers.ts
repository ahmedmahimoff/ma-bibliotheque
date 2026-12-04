function cleanBnfNoise(raw: string): string {
  return raw
    .replace(/\([^)]*\d{4}[^)]*\)/g, '')
    .replace(
      /\.\s*(?:Auteur du texte|Illustrateur|Traducteur|Préfacier|Éditeur scientifique|Directeur de publication)\s*[,;]\s*/gi,
      ' ; ',
    )
    .replace(
      /\.\s*(?:Auteur du texte|Illustrateur|Traducteur|Préfacier|Éditeur scientifique|Directeur de publication)\s*$/gi,
      '',
    );
}

function titleCaseAuthor(author: string): string {
  const cleaned = author.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
  return cleaned.replace(/(^|[\s'’-])(\p{L})/gu, (_match, separator: string, letter: string) =>
    separator + letter.toLocaleUpperCase('fr'),
  );
}

function normalizeIndividualAuthor(raw: string): string {
  const segments = raw.split(',').map((segment) => segment.trim()).filter(Boolean);
  return titleCaseAuthor(segments.length > 1 ? segments.reverse().join(' ') : raw);
}

export function normaliserAuteur(raw: string): string {
  const cleaned = cleanBnfNoise(raw).trim();

  if (!cleaned) return '';

  let individualAuthors: string[];
  if (/[;/]| & | et /i.test(cleaned)) {
    individualAuthors = cleaned.split(/\s*(?:;|\/|&|\bet\b)\s*/i);
  } else if (cleaned.includes(',')) {
    const segments = cleaned.split(',').map((segment) => segment.trim());
    const isInvertedName =
      segments.length === 2 &&
      (segments[0].split(/\s+/).length === 1 || segments[1].split(/\s+/).length === 1);
    individualAuthors = isInvertedName ? [cleaned] : segments;
  } else {
    individualAuthors = [cleaned];
  }

  return [...new Set(individualAuthors.map(normalizeIndividualAuthor).filter(Boolean))].join(', ');
}

export function extraireCoAuteurs(rawAuthor: string): string[] {
  return [...new Set(normaliserAuteur(rawAuthor).split(',').map((author) => author.trim()).filter(Boolean))];
}

export function normaliserTheme(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normaliserListeThemes(rawThemes: string[]): string[] {
  return [...new Set(rawThemes.map(normaliserTheme).filter(Boolean))];
}

export function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/\p{Diacritic}/gu, '');
}
