
import { GitDate } from './git_date';

interface ReflogEntry {
    sha1_from?: string;
    sha1_to?: string;
    name?: string;
    email?: string;
    unixtime?: string;
    timezone?: string;
    date?: string;
    message?: string;
}

export class Reflog {
    public content: string;
    public entries: ReflogEntry[] = [];

    constructor(input: Buffer) {
        this.content = input.toString('utf-8');
        this.parse();
    }

    private parse() {
        const lines = this.content.split('\n');
        for (const line of lines) {
            if (line.trim() === '') continue;

            const log: ReflogEntry = {};
            const parts = line.split('\t');
            const data = parts[0];
            log.message = parts[1];

            const dataMatch = data.match(/^([0-9a-f]{40}) ([0-9a-f]{40}) (.*)$/);
            if (dataMatch) {
                log.sha1_from = dataMatch[1];
                log.sha1_to = dataMatch[2];
                const userInfo = dataMatch[3];

                const userMatch = userInfo.match(/(.*) <(.*)> (\d+) (.*)/);
                if (userMatch) {
                    log.name = userMatch[1];
                    log.email = userMatch[2];
                    log.unixtime = userMatch[3];
                    log.timezone = userMatch[4];
                    log.date = new GitDate(log.unixtime, log.timezone).toString();
                }
            }
            this.entries.push(log);
        }
    }

    toObject() {
        return {
            content: this.content,
            entries: this.entries,
        };
    }

    public static isPath(relpath: string): boolean {
        return relpath.startsWith('logs/');
    }
}
