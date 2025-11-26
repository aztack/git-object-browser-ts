import { DataReader } from "../utils/data_reader";

export class IndexEntry {
    // Timestamps
    public ctime_seconds!: number;
    public ctime_nanoseconds!: number;
    public mtime_seconds!: number;
    public mtime_nanoseconds!: number;

    // File metadata
    public dev!: number;
    public ino!: number;
    public object_type!: string;
    public unix_permission!: string;
    public uid!: number;
    public gid!: number;
    public size!: number;
    public sha1!: string;

    // Flags
    public assume_valid_flag!: boolean;
    public extended_flag!: boolean;
    public stage!: number;
    public name_length!: number;

    // Extended flags (v3+)
    public skip_worktree?: boolean;
    public intent_to_add?: boolean;

    // Path
    public path!: string;

    constructor(reader: DataReader, version: number, lastPath: string | null = null) {
        this.parse(reader, version, lastPath);
    }

    private parse(reader: DataReader, version: number, lastPath: string | null) {
        this.ctime_seconds = reader.readUInt32BE();
        this.ctime_nanoseconds = reader.readUInt32BE();
        this.mtime_seconds = reader.readUInt32BE();
        this.mtime_nanoseconds = reader.readUInt32BE();
        this.dev = reader.readUInt32BE();
        this.ino = reader.readUInt32BE();
        
        this.parseMode(reader.readUInt32BE());

        this.uid = reader.readUInt32BE();
        this.gid = reader.readUInt32BE();
        this.size = reader.readUInt32BE();
        this.sha1 = reader.read(20).toString('hex');
        
        this.parseFlags(reader, version);
        this.parsePath(reader, version, lastPath);
    }

    private parseMode(mode: number) {
        const objectType = (mode >> 12) & 0b1111;
        switch (objectType) {
            case 0b1000: this.object_type = 'regular'; break;
            case 0b1010: this.object_type = 'symlink'; break;
            case 0b1110: this.object_type = 'gitlink'; break;
            default: this.object_type = 'unknown';
        }

        // The last 9 bits represent the file permissions.
        this.unix_permission = (mode & 0o777).toString(8).padStart(3, '0');
    }

    private parseFlags(reader: DataReader, version: number) {
        const flags = reader.readUInt16BE();
        this.assume_valid_flag = (flags & 0x8000) !== 0;
        this.extended_flag = (flags & 0x4000) !== 0;
        this.stage = (flags & 0x3000) >> 12;
        this.name_length = flags & 0x0FFF;

        if (version > 2 && this.extended_flag) {
            const extendedFlags = reader.readUInt16BE();
            this.skip_worktree = (extendedFlags & 0x4000) !== 0;
            this.intent_to_add = (extendedFlags & 0x2000) !== 0;
        }
    }

    private parsePath(reader: DataReader, version: number, lastPath: string | null) {
        if (version >= 4) {
            this.parsePathV4(reader, lastPath);
        } else {
            this.parsePathV2(reader);
        }
    }

    private parsePathV2(reader: DataReader) {
        const entryFixedPartLength = 62;
        let pathBuffer = Buffer.alloc(0);
        let terminatorFound = false;

        // The path is read in 8-byte chunks until a null terminator is found.
        while (reader.remaining() > 0) {
            const currentOffset = reader.offset;
            const chunk = reader.read(8);
            const nullIndex = chunk.indexOf(0x00);

            if (nullIndex !== -1) {
                pathBuffer = Buffer.concat([pathBuffer, chunk.slice(0, nullIndex)]);
                terminatorFound = true;
                
                // The entire entry (62 bytes + path + null + padding) must align to 8 bytes.
                const pathWithNullLength = pathBuffer.length + 1;
                const totalLength = entryFixedPartLength + pathWithNullLength;
                const padding = (8 - (totalLength % 8)) % 8;
                
                // Reset reader to the position right after the null terminator and skip padding.
                reader.offset = currentOffset + nullIndex + 1 + padding;
                break;
            } else {
                pathBuffer = Buffer.concat([pathBuffer, chunk]);
            }
        }

        if (!terminatorFound) {
            throw new Error('Index entry path is not null-terminated.');
        }

        this.path = pathBuffer.toString('utf-8');
    }

    private parsePathV4(reader: DataReader, lastPath: string | null) {
        const [chopSize, ] = this.parseChopSize(reader);
        const remainingPath = reader.readUntil(0x00).toString('utf-8');
        reader.readByte(); // consume null

        if (chopSize > 0) {
            if (!lastPath) {
                throw new Error('Cannot decompress path: lastPath is null');
            }
            this.path = lastPath.substring(0, lastPath.length - chopSize) + remainingPath;
        } else {
            this.path = remainingPath;
        }
    }

    private parseChopSize(reader: DataReader): [number, number] {
        let value = -1;
        let valueSize = 0;
        let byte;
        do {
            byte = reader.readByte();
            valueSize++;
            const lowValue = byte & 0x7f;
            value = ((value + 1) << 7) | lowValue;
        } while (byte & 0x80);
        return [value, valueSize];
    }

    toObject() {
        return {
            ctime: this.ctime_seconds,
            mtime: this.mtime_seconds,
            dev: this.dev,
            ino: this.ino,
            object_type: this.object_type,
            unix_permission: this.unix_permission,
            uid: this.uid,
            gid: this.gid,
            size: this.size,
            sha1: this.sha1,
            path: this.path,
            stage: this.stage,
        };
    }
}
