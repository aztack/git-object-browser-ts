
import { test, expect } from 'bun:test';
import { PackIndex } from './pack_index';
import fs from 'fs';
import path from 'path';

test('parses v2 pack index file correctly', () => {
    const filePath = path.join(import.meta.dir, '../../../spec/fixtures/worktree/_git/objects/pack/pack-f1c1717e9264c12310c7bd3e7dcdd28924000ff6.idx');
    const buffer = fs.readFileSync(filePath);
    const packIndex = new PackIndex(buffer);
    packIndex.parse();

    // @ts-ignore - private property access for testing
    expect(packIndex.version).toBe(2);
    // This fixture actually contains 9 objects.
    // @ts-ignore - private property access for testing
    expect(packIndex.numObjects).toBe(9);

    // Check the final checksums
    // The filename SHA seems to be incorrect for this fixture.
    // @ts-ignore - private property access for testing
    expect(packIndex.packfileSha1).toBe('5c56b2b5c5b21797208081ab654847fd9c5ab13b');
    // @ts-ignore - private property access for testing
    expect(packIndex.indexSha1).toBe('8fc3d6d0f7bdf3410cbadf8307f1d666afa79df3');
});

test('finds object offset correctly in pack index', () => {
    const filePath = path.join(import.meta.dir, '../../../spec/fixtures/worktree/_git/objects/pack/pack-f1c1717e9264c12310c7bd3e7dcdd28924000ff6.idx');
    const buffer = fs.readFileSync(filePath);
    
    // First, parse the file to get a list of all objects
    const initialPackIndex = new PackIndex(buffer);
    initialPackIndex.parse('sha1'); // parse and sort by sha1 to get all entries

    // Let's pick an object from the middle of the pack to test find
    const entryToFind = initialPackIndex.entries[4]; // Pick the 5th object
    expect(entryToFind).toBeDefined();
    const sha1ToFind = entryToFind.sha1;
    const expectedOffset = entryToFind.offset;

    // Create a new instance to test the `find` method in isolation from a full parse
    const packIndexForFind = new PackIndex(buffer);
    const result = packIndexForFind.find(sha1ToFind);

    expect(result).not.toBeNull();
    expect(result?.sha1).toBe(sha1ToFind);
    expect(result?.offset).toBe(expectedOffset);
});
