import { faker } from '@faker-js/faker';
import { FIELD_TYPES } from './validate.js';

// Fixed anchor so `date` values never drift with the real calendar.
const REF_DATE = new Date('2024-01-01T00:00:00Z');

// Canonical type name -> (faker) => value. `id` is overridden by position.
export const FIELD_GENERATORS = Object.freeze({
  id: () => 0,
  uuid: (f) => f.string.uuid(),
  string: (f) => f.lorem.words(2),
  number: (f) => f.number.int({ min: 0, max: 1000 }),
  boolean: (f) => f.datatype.boolean(),
  name: (f) => f.person.fullName(),
  firstName: (f) => f.person.firstName(),
  lastName: (f) => f.person.lastName(),
  username: (f) => f.internet.username(),
  email: (f) => f.internet.email(),
  phone: (f) => f.phone.number(),
  avatar: (f) => f.image.avatar(),
  image: (f) => f.image.urlPicsumPhotos({ blur: 0, grayscale: false }),
  url: (f) => f.internet.url(),
  address: (f) => f.location.streetAddress({ useFullAddress: true }),
  city: (f) => f.location.city(),
  country: (f) => f.location.country(),
  company: (f) => f.company.name(),
  jobTitle: (f) => f.person.jobTitle(),
  product: (f) => f.commerce.productName(),
  price: (f) => Number(f.commerce.price({ min: 1, max: 1000 })),
  rating: (f) => f.number.float({ min: 1, max: 5, fractionDigits: 1 }),
  date: (f) => f.date.past({ years: 2, refDate: REF_DATE }).toISOString(),
  sentence: (f) => f.lorem.sentence(),
  paragraph: (f) => f.lorem.paragraph(),
  color: (f) => f.color.rgb(),
});

const TYPE_BY_LOWER = new Map(FIELD_TYPES.map((t) => [t.toLowerCase(), t]));

function resolveType(type) {
  return typeof type === 'string' ? TYPE_BY_LOWER.get(type.toLowerCase()) : undefined;
}

// 32-bit FNV-1a hash of a string.
function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function generateRecords(schema, count, { slug = '', fresh = false } = {}) {
  const entries = Object.keys(schema).map((name) => {
    const type = resolveType(schema[name]);
    if (!type) throw new Error(`Unknown field type for "${name}"`);
    return [name, type];
  });

  const base = fresh ? Math.floor(Math.random() * 0x7fffffff) : hashString(String(slug));
  const records = [];
  for (let i = 0; i < count; i++) {
    faker.seed((base + i) >>> 0);
    const record = {};
    for (const [name, type] of entries) {
      // Always draw from faker so later fields are unaffected by an `id` field's position.
      const value = FIELD_GENERATORS[type](faker);
      record[name] = type === 'id' ? i + 1 : value;
    }
    records.push(record);
  }
  return records;
}
