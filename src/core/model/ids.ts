// IDs are random, never derived from content, so editing an element's text
// can never change what scene notes or mentor comments point at.
export type Id = string;

export function newId(): Id {
  return crypto.randomUUID();
}