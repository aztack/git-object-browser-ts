
export class DataReader {
    private buffer: Buffer;
    public offset: number;

    constructor(buffer: Buffer) {
        this.buffer = buffer;
        this.offset = 0;
    }

    public read(length: number): Buffer {
        const result = this.buffer.slice(this.offset, this.offset + length);
        this.offset += result.length; // Use result.length to be safe
        return result;
    }

    public readAt(offset: number, length: number): Buffer {
        return this.buffer.slice(offset, offset + length);
    }

    public readByte(): number {
        const result = this.buffer[this.offset];
        this.offset += 1;
        return result;
    }

    public readUInt16BE(): number {
        const result = this.buffer.readUInt16BE(this.offset);
        this.offset += 2;
        return result;
    }

    public readUInt32BE(offset?: number): number {
        if (offset !== undefined) {
            // This allows reading from a specific offset without advancing the internal cursor
            return this.buffer.readUInt32BE(offset);
        }
        const result = this.buffer.readUInt32BE(this.offset);
        this.offset += 4;
        return result;
    }

    public findAndReadUntil(char: number): Buffer {
        const end = this.indexOf(char, this.offset);
        if (end === -1) {
            throw new Error(`Could not find character code "${char}"`);
        }
        return this.read(end - this.offset);
    }

    public readUntil(char: number): Buffer {
        return this.findAndReadUntil(char);
    }

    public readAll(): Buffer {
        const result = this.buffer.slice(this.offset);
        this.offset = this.buffer.length;
        return result;
    }

    public getRemainingData(): Buffer {
        return this.buffer.slice(this.offset);
    }

    public skip(length: number): void {
        this.offset += length;
    }

    public indexOf(char: number, from: number): number {
        return this.buffer.indexOf(char, from);
    }

    public eof(): boolean {
        return this.offset >= this.buffer.length;
    }

    public isEof(): boolean {
        return this.eof();
    }

    public remaining(): number {
        return this.buffer.length - this.offset;
    }

    public peek(length: number): Buffer {
        return this.buffer.slice(this.offset, this.offset + length);
    }

    public getBuffer(): Buffer {
        return this.buffer;
    }
}
