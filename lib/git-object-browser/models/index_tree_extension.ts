import { DataReader } from "../utils/data_reader";

interface TreeExtensionEntry {
    path_component: string;
    entry_count: number;
    subtree_count: number;
    sha1?: string;
}

export class IndexTreeExtension {
    public signature!: string;
    public total_length!: number;
    public entries: TreeExtensionEntry[] = [];

    constructor(reader: DataReader) {
        this.parse(reader);
    }

    private parse(reader: DataReader) {
        this.signature = reader.read(4).toString();
        if (this.signature !== 'TREE') {
            throw new Error(`Invalid IndexTreeExtension signature: ${this.signature}`);
        }

        this.total_length = reader.readUInt32BE();
        const endOffset = reader.offset + this.total_length;

        while (reader.offset < endOffset) {
            const path_component = reader.readUntil(0x00).toString();
            reader.skip(1); // Skip null terminator

            const entry_count_str = reader.readUntil(0x20).toString();
            reader.skip(1); // Skip space

            const subtree_count_str = reader.readUntil(0x0a).toString();
            reader.skip(1); // Skip newline

            const entry: TreeExtensionEntry = {
                path_component,
                entry_count: parseInt(entry_count_str, 10),
                subtree_count: parseInt(subtree_count_str, 10),
            };

            if (entry.entry_count >= 0) {
                entry.sha1 = reader.read(20).toString('hex');
            }
            this.entries.push(entry);
        }
        return this;
    }

    toObject() {
        return {
            signature: this.signature,
            total_length: this.total_length,
            entries: this.entries,
        };
    }
}
