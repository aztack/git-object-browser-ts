import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { Directory } from '../models/directory';
import { WrappedObject } from '../models/wrapped_object';

export class DirectoriesDumper extends BaseDumper {
    public dump() {
        console.log('Dumping directories...');

        const dirsToDump: string[] = ['']; // Start with the root directory

        // We need a different walker here since we are interested in the directories themselves, not just files.
        const walkDirs = (startDir: string) => {
            const fullStartDir = path.join(this.target, startDir);
            const files = fs.readdirSync(fullStartDir);
            for (const file of files) {
                const relPath = path.join(startDir, file);
                const fullPath = path.join(this.target, relPath);
                if (fs.statSync(fullPath).isDirectory()) {
                    // Exclude the dumper output directory itself
                    if (relPath === 'dump') continue;
                    dirsToDump.push(relPath);
                    walkDirs(relPath);
                }
            }
        };

        walkDirs('');

        for (const dirPath of dirsToDump) {
            try {
                const directory = new Directory(this.target, dirPath);
                const wrapped = new WrappedObject(this.target, dirPath, directory);
                const outPath = dirPath === '' ? '_git' : dirPath;
                this.writeJson(outPath, wrapped.toObject());
            } catch (error) {
                console.error(`Failed to dump directory ${dirPath}:`, error);
            }
        }
    }
}
