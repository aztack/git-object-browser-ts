
import { test, expect } from 'bun:test';
import { Index } from './index';
import fs from 'fs';
import path from 'path';

test('parses v2 index file (001) correctly', () => {
    const filePath = path.join(import.meta.dir, '../../../spec/fixtures/git/indexes/001');
    const buffer = fs.readFileSync(filePath);
    const index = new Index(buffer);

    expect(index.version).toBe(2);
    expect(index.entry_count).toBe(2);
    expect(index.entries.length).toBe(2);

    const firstEntry = index.entries[0];
    expect(firstEntry.path).toBe('sample-a.txt');
    expect(firstEntry.sha1).toBe('1d3dc60b5a117054e43741d51e599ff31bb15f9f');
    expect(firstEntry.unix_permission).toBe('644');

    const secondEntry = index.entries[1];
    expect(secondEntry.path).toBe('sample.txt');
    expect(secondEntry.sha1).toBe('d234c5e057fe32c676ea67e8cb38f4625ddaeb54');

    // Checksum for fixture 001
    expect(index.sha1).toBe('25cb7bc1210feace208e7259590ca013bfcd1728');
});

test('parses v4 index file with compressed paths correctly', () => {
    const filePath = path.join(import.meta.dir, '../../../spec/fixtures/git/indexes/003-version-4');
    const buffer = fs.readFileSync(filePath);
    const index = new Index(buffer);

    expect(index.version).toBe(4);
    expect(index.entry_count).toBe(3);
    
    expect(index.entries[0].path).toBe('test.txt');
    expect(index.entries[1].path).toBe('test2.txt');
    expect(index.entries[2].path).toBe('test3.txt');
});
