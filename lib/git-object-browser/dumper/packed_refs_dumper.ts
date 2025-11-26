import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { PackedRefs } from '../models/packed_refs';
import { WrappedObject } from '../models/wrapped_object';

export class PackedRefsDumper extends BaseDumper {
    public dump() {
        const packedRefsPath = path.join(this.target, 'packed-refs');
        if (!fs.existsSync(packedRefsPath)) {
            return;
        }

        console.log('Dumping packed-refs...');

        try {
            const buffer = fs.readFileSync(packedRefsPath);
            const packedRefs = new PackedRefs(buffer);
            const wrapped = new WrappedObject(this.target, 'packed-refs', packedRefs);
            this.writeJson('packed-refs', wrapped.toObject());
        } catch (error) {
            console.error(`Failed to dump packed-refs:`, error);
        }
    }
}
