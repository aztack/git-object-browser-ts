
export class Ref {
    content: string;
    ref?: string;
    sha1?: string;

    constructor(input: Buffer) {
        this.content = input.toString().trim();

        const refMatch = this.content.match(/^ref:\s*(.+)$/);
        if (refMatch) {
            this.ref = refMatch[1];
        } else {
            const sha1Match = this.content.match(/^([0-9a-f]{40})/);
            if (sha1Match) {
                this.sha1 = sha1Match[1];
            }
        }
    }

    toObject() {
        return {
            ref: this.ref,
            sha1: this.sha1,
            content: this.content,
        };
    }

    public static isPath(relpath: string): boolean {
        const refNames = ['HEAD', 'FETCH_HEAD', 'ORIG_HEAD', 'MERGE_HEAD', 'CHERRY_PICK_HEAD'];
        return refNames.includes(relpath) || relpath.startsWith('refs/');
    }
}
