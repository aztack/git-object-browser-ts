
import * as zlib from 'zlib';
import { DataReader } from '../utils/data_reader';
import { PackIndex } from './pack_index';
import { GitObject } from './git_object';

const PACK_SIGNATURE = 'PACK';

const OBJECT_TYPES = [
    'unknown',  // 0
    'commit',   // 1
    'tree',     // 2
    'blob',     // 3
    'tag',      // 4
    'unknown',  // 5
    'ofs_delta',// 6
    'ref_delta' // 7
];

export interface PackedObjectHeader {
    type: string;
    size: number;
    headerSize: number;
    baseOffset?: number;
    baseSha1?: string;
}

/**
 * Parses a Git pack file (`.pack`).
 * This class reads the pack file header and provides methods to read and parse
 * individual objects from the pack, including handling deltified objects (both
 * ofs_delta and ref_delta).
 */
export class PackFile {
    private reader: DataReader;
    private index: PackIndex;

    public version!: number;
    public objectCount!: number;

    constructor(packData: Buffer, index: PackIndex) {
        this.reader = new DataReader(packData);
        this.index = index;
        this.parseHeaderOnly();
    }

    /**
     * Parses a complete Git object (including deltified ones) starting at a given offset.
     * It resolves the delta chain and returns the final, fully-formed GitObject.
     */
    public parseObject(offset: number): GitObject {
        const { type, rawData } = this.unpackObject(offset);
        const header = `${type} ${rawData.length}\0`;
        const fullObjectData = Buffer.concat([Buffer.from(header, 'ascii'), rawData]);
        // The GitObject constructor expects zlib-compressed data, but we already have the raw data.
        // To satisfy its interface, we re-compress it. This is inefficient but avoids rewriting GitObject.
        // A better long-term solution would be a new constructor in GitObject for inflated data.
        const compressed = zlib.deflateSync(fullObjectData);
        return new GitObject(compressed);
    }

    /**
     * Parses the header of a packed object at a given offset to determine its
     * type and size, including metadata for deltified objects.
     */
    public parseHeader(offset: number): PackedObjectHeader {
        this.reader.offset = offset;
        const [typeId, size, headerSize] = this.parseObjectTypeAndSize();
        const type = OBJECT_TYPES[typeId];

        const header: PackedObjectHeader = { type, size, headerSize };

        if (type === 'ofs_delta') {
            const [deltaOffset, deltaHeaderSize] = this.parseDeltaOffset();
            header.baseOffset = offset - deltaOffset;
            header.headerSize += deltaHeaderSize;
        } else if (type === 'ref_delta') {
            header.baseSha1 = this.reader.read(20).toString('hex');
            header.headerSize += 20;
        }

        return header;
    }

    private parseHeaderOnly(): void {
        this.reader.offset = 0;
        const signature = this.reader.read(4).toString('ascii');
        if (signature !== PACK_SIGNATURE) {
            throw new Error(`Invalid packfile signature. Expected 'PACK', got '${signature}'.`);
        }
        this.version = this.reader.readUInt32BE();
        this.objectCount = this.reader.readUInt32BE();
    }

    /**
     * Recursively unpacks an object and its potential delta base.
     * Returns the final object's type and its raw, uncompressed data.
     */
    private unpackObject(offset: number): { type: string, rawData: Buffer } {
        const header = this.parseHeader(offset);
        this.reader.offset = offset + header.headerSize;
        const data = this.inflateData();

        switch (header.type) {
            case 'commit':
            case 'tree':
            case 'blob':
            case 'tag':
                return { type: header.type, rawData: data };

            case 'ofs_delta':
            case 'ref_delta':
                let base: { type: string, rawData: Buffer };
                if (header.type === 'ref_delta') {
                    const indexEntry = this.index.find(header.baseSha1!)
                    if (!indexEntry) {
                        throw new Error(`Could not find base object for ref_delta: ${header.baseSha1}`);
                    }
                    base = this.unpackObject(indexEntry.offset);
                } else { // ofs_delta
                    base = this.unpackObject(header.baseOffset!);
                }

                const patchedData = this.patchDelta(base.rawData, data);
                return { type: base.type, rawData: patchedData };

            default:
                throw new Error(`Unknown packed object type: ${header.type}`);
        }
    }

    private inflateData(): Buffer {
        // The rest of the pack file is the zlib stream.
        // We need to be careful to only feed the data for *this* object to zlib.
        // Pack files are tricky; one zlib stream can end and another can begin.
        // The most robust way is to create a new Inflate object for each object.
        return zlib.inflateSync(this.reader.getRemainingData());
    }

    /**
     * Applies a delta patch to a base object's data.
     * The delta format consists of copy and add commands.
     */
    private patchDelta(baseData: Buffer, deltaData: Buffer): Buffer {
        const deltaReader = new DataReader(deltaData);

        const baseSize = this.parseDeltaSize(deltaReader);
        if (baseData.length !== baseSize) {
            throw new Error(`Incorrect base size in delta. Expected ${baseSize}, got ${baseData.length}`);
        }

        const resultSize = this.parseDeltaSize(deltaReader);
        const result = Buffer.alloc(resultSize);
        let resultOffset = 0;

        while (!deltaReader.isEof()) {
            const cmd = deltaReader.readByte();
            if (cmd & 0x80) { // Copy command
                let copyOffset = 0;
                let copySize = 0;

                if (cmd & 0x01) copyOffset |= deltaReader.readByte() << 0;
                if (cmd & 0x02) copyOffset |= deltaReader.readByte() << 8;
                if (cmd & 0x04) copyOffset |= deltaReader.readByte() << 16;
                if (cmd & 0x08) copyOffset |= deltaReader.readByte() << 24;

                if (cmd & 0x10) copySize |= deltaReader.readByte() << 0;
                if (cmd & 0x20) copySize |= deltaReader.readByte() << 8;
                if (cmd & 0x40) copySize |= deltaReader.readByte() << 16;

                if (copySize === 0) copySize = 0x10000;

                baseData.copy(result, resultOffset, copyOffset, copyOffset + copySize);
                resultOffset += copySize;

            } else if (cmd > 0) { // Add command
                deltaReader.read(cmd).copy(result, resultOffset);
                resultOffset += cmd;
            } else {
                throw new Error('Invalid delta command 0');
            }
        }

        if (resultOffset !== resultSize) {
            throw new Error(`Patch delta result size mismatch. Expected ${resultSize}, got ${resultOffset}`);
        }

        return result;
    }

    private parseObjectTypeAndSize(): [number, number, number] {
        let byte = this.reader.readByte();
        let headerSize = 1;
        const type = (byte & 0x70) >> 4;
        let size = byte & 0x0f;
        let shift = 4;

        while (byte & 0x80) {
            byte = this.reader.readByte();
            headerSize++;
            size |= (byte & 0x7f) << shift;
            shift += 7;
        }
        return [type, size, headerSize];
    }

    private parseDeltaSize(deltaReader: DataReader): number {
        let size = 0, shift = 0;
        let byte;
        do {
            byte = deltaReader.readByte();
            size |= (byte & 0x7f) << shift;
            shift += 7;
        } while (byte & 0x80);
        return size;
    }

    private parseDeltaOffset(): [number, number] {
        let offset = 0;
        let headerSize = 0;
        let byte;
        do {
            byte = this.reader.readByte();
            headerSize++;
            offset = (offset << 7) | (byte & 0x7f);
            if (byte & 0x80) {
                offset++;
            }
        } while (byte & 0x80);
        // The offset is encoded as a relative negative offset.
        // The actual calculation is `base_object_offset = pack_offset - offset`
        return [offset, headerSize];
    }

    public static isPath(relpath: string): boolean {
        return /^objects\/pack\/pack-[0-9a-f]{40}\.pack$/.test(relpath);
    }
}
