
import { Buffer } from 'buffer';

export class PlainFile {
    public content: string;

    constructor(input: Buffer) {
        // Attempt to decode as UTF-8. If it fails, it will contain replacement characters.
        // This is a safe way to handle potentially non-UTF-8 content.
        let rawContent = input.toString('utf-8');

        if (rawContent.length > 3000) {
            rawContent = rawContent.substring(0, 3000) + "\n...";
        }

        this.content = rawContent;
    }

    toObject() {
        return { content: this.content };
    }
}
