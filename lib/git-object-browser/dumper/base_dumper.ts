import * as fs from 'fs-extra';
import * as path from 'path';

export class BaseDumper {
    constructor(protected target: string, protected jsonDir: string) {}

    public dump(...args: any[]) {
        // This method will be overridden by subclasses
    }

    protected writeJson(filePath: string, data: any) {
        const outPath = path.join(this.jsonDir, `${filePath}.json`);
        fs.ensureDirSync(path.dirname(outPath));
        fs.writeFileSync(outPath, JSON.stringify(data, null, 2));
    }

    protected walk(dir: string, callback: (relPath: string) => void) {
        const fullPath = path.join(this.target, dir);
        if (!fs.existsSync(fullPath)) return;

        const files = fs.readdirSync(fullPath);
        for (const file of files) {
            const relPath = path.join(dir, file);
            const stat = fs.statSync(path.join(this.target, relPath));
            if (stat.isDirectory()) {
                this.walk(relPath, callback);
            } else {
                callback(relPath);
            }
        }
    }
}
