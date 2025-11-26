
interface InfoRefEntry {
    sha1: string;
    ref: string;
}

export class InfoRefs {
    public entries: InfoRefEntry[] = [];

    constructor(input: Buffer) {
        const content = input.toString('utf-8');
        const lines = content.split('\n');

        for (const line of lines) {
            const trimmedLine = line.trim();
            if (trimmedLine.startsWith('#') || trimmedLine.length === 0) {
                continue;
            }

            const match = trimmedLine.match(/^([0-9a-f]{40})\s+(.+)$/);
            if (match) {
                this.entries.push({
                    sha1: match[1],
                    ref: match[2],
                });
            }
        }
    }

    toObject() {
        return {
            entries: this.entries,
        };
    }

    public static isPath(relpath: string): boolean {
        return relpath === "info/refs";
    }
}
