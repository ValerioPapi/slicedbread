import { useId } from 'react';

/**
 * Prefix for the SVG ids of a drawing, unique for each mounted copy. Ids are valid
 * across the whole page and `url(#…)` takes the first one found: when several
 * compositions are together (template thumbnails, languages side by side, store
 * images) two elements with the same name would take each other's shapes.
 */
export function useSvgUid(base: string): string {
  return `${base}-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
}
