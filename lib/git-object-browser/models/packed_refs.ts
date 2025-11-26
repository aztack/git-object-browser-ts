
interface PackedRefEntry {
    sha1: string;
    ref: string;
    tag_sha1?: string;
}

export class PackedRefs {
    content: string;
    entries: PackedRefEntry[] = [];

    constructor(input: Buffer) {
        this.content = input.toString();
        const lines = this.content.split('\n');

        for (const line of lines) {
            const trimmedLine = line.trim();
            if (trimmedLine.startsWith('#') || trimmedLine.length === 0) {
                continue;
            }

            // Check for peeled tag, which points to the commit for an annotated tag
            if (trimmedLine.startsWith('^')) {
                const sha1Match = trimmedLine.match(/^\^([0-9a-f]{40})$/);
                if (sha1Match) {
                    const lastEntry = this.entries[this.entries.length - 1];
                    if (lastEntry) {
                        lastEntry.tag_sha1 = sha1Match[1];
                    }
                }
                continue;
            }

            // Check for a normal ref line
            const refMatch = trimmedLine.match(/^([0-9a-f]{40})\s+(.+)$/);
            if (refMatch) {
                this.entries.push({
                    sha1: refMatch[1],
                    ref: refMatch[2],
                });
            }
        }
    }

    toObject() {
        return {
            entries: this.entries,
            content: this.content,
        };
    }

    public static isPath(relpath: string): boolean {
        return relpath === "packed-refs";
    }
}
