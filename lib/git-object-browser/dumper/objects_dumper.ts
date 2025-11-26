import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { GitObject } from '../models/git_object';
import { WrappedObject } from '../models/wrapped_object';

export class ObjectsDumper extends BaseDumper {
    public dump() {
        console.log('Dumping loose objects...');
        this.walk('objects', (relPath) => {
            if (GitObject.isPath(relPath)) {
                try {
                    const fullPath = path.join(this.target, relPath);
                    const buffer = fs.readFileSync(fullPath);
                    const gitObject = new GitObject(buffer);
                    const wrapped = new WrappedObject(this.target, relPath, gitObject);
                    this.writeJson(relPath, wrapped.toObject());
                } catch (error) {
                    console.error(`Failed to dump object ${relPath}:`, error);
                }
            }
        });
    }
}
