import { DataReader } from "../utils/data_reader";

export class IndexReucExtension {
    public signature!: string;
    public total_length!: number;

    constructor(reader: DataReader) {
        this.parse(reader);
    }

    private parse(reader: DataReader) {
        this.signature = reader.read(4).toString();
        if (this.signature !== 'REUC') {
            throw new Error(`Invalid IndexReucExtension signature: ${this.signature}`);
        }

        this.total_length = reader.readUInt32BE();

        // The original implementation had a TODO for parsing this data.
        // For now, we will just skip it to match the original behavior.
        reader.skip(this.total_length);

        return this;
    }

    toObject() {
        return {
            signature: this.signature,
            total_length: this.total_length,
            // Data is not parsed, as in the original.
        };
    }
}
