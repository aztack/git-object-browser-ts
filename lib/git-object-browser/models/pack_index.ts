import { DataReader } from '../utils/data_reader';
import { PackFile, PackedObjectHeader } from './pack_file';

const PER_PAGE = 200;

export interface IndexEntry extends Partial<PackedObjectHeader> {
    sha1: string;
    crc32: string;
    offset: number;
    index: number;
}

export class PackIndex {
    private reader: DataReader;
    private version!: number;
    private fanout!: number[];
    public numObjects: number = 0;

    private sha1s: string[] = [];
    private crcs: string[] = [];
    private offsets: number[] = [];

    public entries: IndexEntry[] = [];
    private page?: number;
    private order?: 'sha1' | 'offset' | 'digest';

    private packfileSha1!: string;
    private indexSha1!: string;

    constructor(input: Buffer) {
        this.reader = new DataReader(input);
    }

    public parse(order: 'sha1' | 'offset' | 'digest' = 'offset', page: number = 1): this {
        this.parseAllDataSequentially();

        this.page = page;
        this.order = order;

        switch (order) {
            case 'digest':
                this.parseDigest();
                break;
            case 'sha1':
                this.parseSha1Page();
                break;
            default:
                this.order = 'offset';
                this.parseOffsetPage();
                break;
        }

        return this;
    }

    public find(sha1Hex: string): { sha1: string; crc32: string; offset: number } | null {
        if (!this.fanout) {
            this.parseAllDataSequentially();
        }

        const firstByte = parseInt(sha1Hex.substring(0, 2), 16);
        const low = (firstByte === 0) ? 0 : this.fanout[firstByte - 1];
        const high = this.fanout[firstByte];

        let lo = low;
        let hi = high;
        while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            const midSha1 = this.sha1s[mid];

            if (midSha1 === sha1Hex) {
                return {
                    sha1: sha1Hex,
                    crc32: this.crcs[mid],
                    offset: this.offsets[mid],
                };
            } else if (sha1Hex < midSha1) {
                hi = mid;
            } else {
                lo = mid + 1;
            }
        }
        return null;
    }

    public toObject() {
        return {
            entries: this.entries,
            packfile_sha1: this.packfileSha1,
            index_sha1: this.indexSha1,
            page_data: {
                per_page: PER_PAGE,
                entry_count: this.numObjects,
                page: this.page,
                order: this.order,
            }
        };
    }

    public static isPath(relpath: string): boolean {
        return /^objects\/pack\/pack-[0-9a-f]{40}\.idx$/.test(relpath);
    }

    private parseAllDataSequentially(): void {
        if (this.fanout) return; // Already parsed

        this.reader.offset = 0;
        const signature = this.reader.read(4);
        if (signature[0] !== 0xff || signature.toString('ascii', 1) !== 'tOc') {
            throw new Error('Not a valid pack index file (invalid signature).');
        }

        this.version = this.reader.readUInt32BE();
        if (this.version !== 2) {
            throw new Error(`Unsupported pack index version: ${this.version}. Only v2 is supported.`);
        }

        this.fanout = [];
        for (let i = 0; i < 256; i++) {
            this.fanout.push(this.reader.readUInt32BE());
        }
        this.numObjects = this.fanout[255];

        for (let i = 0; i < this.numObjects; i++) {
            this.sha1s.push(this.reader.read(20).toString('hex'));
        }

        for (let i = 0; i < this.numObjects; i++) {
            this.crcs.push(this.reader.read(4).toString('hex'));
        }

        // This implementation does not support 64-bit offsets, mirroring the Ruby implementation's limitation.
        for (let i = 0; i < this.numObjects; i++) {
            this.offsets.push(this.reader.readUInt32BE());
        }

        this.packfileSha1 = this.reader.read(20).toString('hex');
        this.indexSha1 = this.reader.read(20).toString('hex');
    }

    private parseDigest(): void {
        this.entries = [];
        for (let i = 0; i < this.numObjects; i += PER_PAGE) {
            this.entries.push({ sha1: this.sha1s[i] } as IndexEntry);
        }
    }

    private parseSha1Page(): void {
        this.entries = [];
        const [start, end] = this.getPageBounds();
        if (start > end) return;

        for (let i = start; i <= end; i++) {
            this.entries.push({
                index: i,
                sha1: this.sha1s[i],
                crc32: this.crcs[i],
                offset: this.offsets[i],
            });
        }
    }

    private parseOffsetPage(): void {
        const allObjects: { index: number; offset: number }[] = [];
        for (let i = 0; i < this.numObjects; i++) {
            allObjects.push({ index: i, offset: this.offsets[i] });
        }

        allObjects.sort((a, b) => a.offset - b.offset);

        const [start, end] = this.getPageBounds();
        const pageObjects = allObjects.slice(start, end + 1);

        this.entries = pageObjects.map(item => ({
            index: item.index,
            offset: item.offset,
            sha1: this.sha1s[item.index],
            crc32: this.crcs[item.index],
        }));
    }

    private getPageBounds(): [number, number] {
        const page = this.page || 1;
        const indexStart = PER_PAGE * (page - 1);
        let indexEnd = PER_PAGE * page - 1;
        const indexLast = this.numObjects - 1;

        if (indexLast < indexStart) {
            return [-1, -1];
        }
        if (indexLast <= indexEnd) {
            indexEnd = indexLast;
        }
        return [indexStart, indexEnd];
    }

    public loadObjectTypes(packFile: PackFile): void {
        this.entries.forEach(entry => {
            const header = packFile.parseHeader(entry.offset);
            Object.assign(entry, header);
        });
    }
}
