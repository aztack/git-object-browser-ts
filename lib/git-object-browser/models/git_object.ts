
import * as zlib from 'zlib';
import { createHash } from 'crypto';
import { GitDate } from './git_date';
import { DataReader } from '../utils/data_reader';

// Represents a single entry in a Git tree object.
interface TreeEntry {
    mode: string;
    filename: string;
    sha1: string;
}

// Represents a property (key-value pair) in a commit or tag object.
interface Property {
    key: string;
    value: string;
    type: 'sha1' | 'user' | 'text';
    path?: string;
    name?: string;
    email?: string;
    unixtime?: string;
    timezone?: string;
    date?: string;
}

/**
 * Parses a raw Git object (blob, tree, commit, or tag).
 * It inflates the zlib-compressed data and extracts the object's metadata and content.
 */
export class GitObject {
    private reader: DataReader;

    public sha1!: string;
    public type!: 'blob' | 'tree' | 'commit' | 'tag' | 'unknown';
    public size!: number;

    // Properties for tree objects
    public entries?: TreeEntry[];

    // Properties for blob, commit, and tag objects
    public content?: string;
    public properties?: Property[];
    public message?: string;

    constructor(compressedData: Buffer) {
        const inflatedContent = zlib.inflateSync(compressedData);
        this.reader = new DataReader(inflatedContent);
        this.sha1 = createHash('sha1').update(inflatedContent).digest('hex');
        this.parse();
    }

    /**
     * Checks if a given relative path matches the pattern for a Git object.
     * e.g., objects/ab/cdef1234567890abcdef1234567890abcdef
     */
    public static isPath(relpath: string): boolean {
        return /^objects\/[0-9a-f]{2}\/[0-9a-f]{38}$/.test(relpath);
    }

    /**
     * Converts the parsed Git object into a plain JavaScript object for serialization.
     */
    public toObject() {
        return {
            type: this.type,
            sha1: this.sha1,
            size: this.size,
            entries: this.entries,
            content: this.content,
            properties: this.properties,
            message: this.message,
        };
    }

    private parse(): void {
        const header = this.reader.findAndReadUntil(0x20 /* ' ' */); // Type
        this.reader.offset += 1; // Skip space
        const sizeStr = this.reader.findAndReadUntil(0x00 /* '\0' */);
        this.reader.offset += 1; // Skip null terminator

        this.type = header.toString() as any;
        this.size = parseInt(sizeStr.toString(), 10);

        switch (this.type) {
            case 'tree':
                this.entries = this.parseTreeEntries();
                break;
            case 'commit':
            case 'tag':
                const fullContent = this.reader.readAll().toString('utf-8');
                [this.properties, this.message] = this.parsePropertiesAndMessage(fullContent);
                this.content = this.truncateContent(fullContent);
                break;
            case 'blob':
                // For blobs, we just store the raw content, truncated if necessary.
                this.content = this.truncateContent(this.reader.readAll().toString('utf-8'));
                break;
        }
    }

    private parseTreeEntries(): TreeEntry[] {
        const entries: TreeEntry[] = [];
        while (!this.reader.isEof()) {
            const mode = this.reader.findAndReadUntil(0x20).toString();
            this.reader.offset += 1; // Skip space
            const filename = this.reader.findAndReadUntil(0x00).toString('utf-8');
            this.reader.offset += 1; // Skip null terminator
            const sha1 = this.reader.read(20).toString('hex');
            entries.push({ mode, filename, sha1 });
        }
        return entries;
    }

    private parsePropertiesAndMessage(fullContent: string): [Property[], string] {
        const properties: Property[] = [];
        const lines = fullContent.split('\n');
        let messageStartIndex = 0;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (line === '') {
                messageStartIndex = i + 1;
                break;
            }
            messageStartIndex = i + 1; // In case there's no empty line

            const [key, ...valueParts] = line.split(' ');
            const value = valueParts.join(' ');
            const prop: Property = { key, value, type: 'text' };

            // Check for SHA1 value
            if (/^[0-9a-f]{40}$/.test(value)) {
                prop.type = 'sha1';
                prop.path = `objects/${value.substring(0, 2)}/${value.substring(2)}`;
            }
            // Check for user signature (author, committer, tagger)
            else if (['author', 'committer', 'tagger'].includes(key)) {
                const userMatch = value.match(/^(.*) <(.*)> (\d+) (.*)$/);
                if (userMatch) {
                    prop.type = 'user';
                    prop.name = userMatch[1];
                    prop.email = userMatch[2];
                    prop.unixtime = userMatch[3];
                    prop.timezone = userMatch[4];
                    prop.date = new GitDate(prop.unixtime, prop.timezone).toString();
                }
            }
            properties.push(prop);
        }

        const message = lines.slice(messageStartIndex).join('\n');
        return [properties, message];
    }
    
    private truncateContent(str: string): string {
        if (str.length > 3000) {
            return str.substring(0, 3000) + '\n...';
        }
        return str;
    }
}
