import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { Reflog } from '../models/reflog';
import { WrappedObject } from '../models/wrapped_object';

export class ReflogDumper extends BaseDumper {
    public dump() {
        console.log('Dumping reflogs...');
        this.walk('logs', (relPath) => {
            try {
                const fullPath = path.join(this.target, relPath);
                const buffer = fs.readFileSync(fullPath);
                const reflog = new Reflog(buffer);
                const wrapped = new WrappedObject(this.target, relPath, reflog);
                this.writeJson(relPath, wrapped.toObject());
            } catch (error) {
                console.error(`Failed to dump reflog ${relPath}:`, error);
            }
        });
    }
}
