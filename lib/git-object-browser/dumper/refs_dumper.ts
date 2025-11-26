import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { Ref } from '../models/ref';
import { WrappedObject } from '../models/wrapped_object';

export class RefsDumper extends BaseDumper {
    public dump() {
        console.log('Dumping refs...');

        const topLevelRefs = ['HEAD', 'FETCH_HEAD', 'ORIG_HEAD', 'MERGE_HEAD', 'CHERRY_PICK_HEAD'];
        for (const refName of topLevelRefs) {
            const fullPath = path.join(this.target, refName);
            if (fs.existsSync(fullPath)) {
                this.dumpRef(refName);
            }
        }

        this.walk('refs', (relPath) => {
            this.dumpRef(relPath);
        });
    }

    private dumpRef(relPath: string) {
        try {
            const fullPath = path.join(this.target, relPath);
            const buffer = fs.readFileSync(fullPath);
            const ref = new Ref(buffer);
            const wrapped = new WrappedObject(this.target, relPath, ref);
            this.writeJson(relPath, wrapped.toObject());
        } catch (error) {
            console.error(`Failed to dump ref ${relPath}:`, error);
        }
    }
}
