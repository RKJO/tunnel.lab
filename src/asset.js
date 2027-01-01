/* global __FILE_VERSIONS__ */
const VERSIONS = typeof __FILE_VERSIONS__ === 'undefined' ? {} : __FILE_VERSIONS__;

/** Adres pliku z `public/` ze skrótem jego zawartości (`tools/file-versions.mjs`): po podmianie pliku nikt nie zobaczy starego z pamięci. */
export const asset = (path) => `${import.meta.env?.BASE_URL ?? '/'}${path}${VERSIONS[path] ? `?v=${VERSIONS[path]}` : ''}`;
