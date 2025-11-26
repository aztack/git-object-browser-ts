import { createHash } from 'crypto';
import { DataReader } from '../utils/data_reader';
import { IndexEntry } from './index_entry';
import { IndexTreeExtension } from './index_tree_extension';
import { IndexReucExtension } from './index_reuc_extension';

export class Index {
    public version!: number;
    public entry_count!: number;
    public entries: IndexEntry[] = [];
    public extensions: (IndexTreeExtension | IndexReucExtension)[] = [];
    public sha1!: string;

    constructor(input: Buffer) {
        const reader = new DataReader(input);
        this.parse(reader);
    }

    private parse(reader: DataReader) {
        const signature = reader.read(4).toString();
        if (signature !== 'DIRC') {
            throw new Error('Invalid index file signature');
        }

        this.version = reader.readUInt32BE();
        this.entry_count = reader.readUInt32BE();
        
        this.entries = this.parseEntries(reader, this.version, this.entry_count);
        this.extensions = this.parseExtensions(reader);

        // The last 20 bytes are the checksum of the file content before it.
        const fileContent = reader.getBuffer();
        const contentToHash = fileContent.slice(0, -20);
        const expectedSha1 = createHash('sha1').update(contentToHash).digest('hex');
        this.sha1 = fileContent.slice(-20).toString('hex');

        if (this.sha1 !== expectedSha1) {
            // This is a soft error in some git clients, so we'll just log it.
            console.warn(`Index file checksum mismatch. Expected ${expectedSha1}, got ${this.sha1}`);
        }

        return this;
    }

    private parseEntries(reader: DataReader, version: number, count: number): IndexEntry[] {
        const entries: IndexEntry[] = [];
        let lastPath: string | null = null;
        for (let i = 0; i < count; i++) {
            const entry: IndexEntry = new IndexEntry(reader, version, lastPath);
            entries.push(entry);
            lastPath = entry.path;
        }
        return entries;
    }

    private parseExtensions(reader: DataReader): (IndexTreeExtension | IndexReucExtension)[] {
        const extensions: (IndexTreeExtension | IndexReucExtension)[] = [];
        while (reader.remaining() > 20) { // 20 bytes for the final SHA1
            const signature = reader.peek(4).toString();
            if (signature === 'TREE') {
                extensions.push(new IndexTreeExtension(reader));
            } else if (signature === 'REUC') {
                extensions.push(new IndexReucExtension(reader));
            } else {
                // Unknown extension, stop parsing.
                break;
            }
        }
        return extensions;
    }

    toObject() {
        return {
            version: this.version,
            entry_count: this.entry_count,
            entries: this.entries.map(e => e.toObject()),
            extensions: this.extensions.map(e => e.toObject()),
            sha1: this.sha1,
        };
    }

    public static isPath(relpath: string): boolean {
        return relpath === 'index';
    }
}
