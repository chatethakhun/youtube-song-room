import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_PER_PERSON } from '../src/lib/constants';

const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');

describe('firestore.rules stays in sync with the frontend', () => {
  it('maxPerPerson() equals MAX_PER_PERSON', () => {
    const m = /function maxPerPerson\(\)\s*{\s*return\s+(\d+);/.exec(rules);
    expect(m, 'maxPerPerson() not found in firestore.rules').not.toBeNull();
    expect(Number(m![1])).toBe(MAX_PER_PERSON);
  });
});
