export class GitDate {
    unixtime: number;
    timezone: string;
    date: Date;

    constructor(unixtime: string | number, timezone: string) {
        this.unixtime = typeof unixtime === 'string' ? parseInt(unixtime, 10) : unixtime;
        this.timezone = timezone;

        const offset = GitDate.parseTimezone(timezone);
        // Create a date object from the unix timestamp (which is in seconds)
        const d = new Date(this.unixtime * 1000);

        // Adjust for the timezone offset. JS Date works with milliseconds.
        // The offset is in hours, so we convert it to milliseconds.
        const originalTime = d.getTime();
        const timezoneOffsetMs = d.getTimezoneOffset() * 60 * 1000;
        const adjustedTime = originalTime + timezoneOffsetMs + (offset * 60 * 60 * 1000);
        
        this.date = new Date(adjustedTime);
    }

    /**
     * Parses a git timezone string (e.g., +0900, -07:00, Z) into an hour offset.
     * @param timezone The timezone string from the git object.
     * @returns The timezone offset in hours (e.g., 9, -7).
     */
    private static parseTimezone(timezone: string): number {
        if (timezone === 'Z') {
            return 0;
        }

        const match = timezone.match(/([+-])(\d{2}):?(\d{2})/);
        if (!match) {
            return 0; // Default to UTC if format is unexpected
        }

        const sign = match[1] === '-' ? -1 : 1;
        const hours = parseInt(match[2], 10);
        const minutes = parseInt(match[3], 10);

        return sign * (hours + minutes / 60);
    }

    toString(): string {
        // Create an ISO string and format it to match the original output if needed
        const iso = this.date.toISOString();
        // The original format was something like `2023-10-27T10:00:00+09:00`
        // We can achieve this by combining date parts and the original timezone string.
        const year = this.date.getFullYear();
        const month = (this.date.getMonth() + 1).toString().padStart(2, '0');
        const day = this.date.getDate().toString().padStart(2, '0');
        const hours = this.date.getHours().toString().padStart(2, '0');
        const minutes = this.date.getMinutes().toString().padStart(2, '0');
        const seconds = this.date.getSeconds().toString().padStart(2, '0');
        
        return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${this.timezone}`;
    }
}
