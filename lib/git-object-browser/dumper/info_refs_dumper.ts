import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { InfoRefs } from '../models/info_refs';
import { WrappedObject } from '../models/wrapped_object';

export class InfoRefsDumper extends BaseDumper {
    public dump() {
        const infoRefsPath = path.join(this.target, 'info/refs');
        if (!fs.existsSync(infoRefsPath)) {
            return;
        }

        console.log('Dumping info/refs...');

        try {
            const buffer = fs.readFileSync(infoRefsPath);
            const infoRefs = new InfoRefs(buffer);
            const wrapped = new WrappedObject(this.target, 'info/refs', infoRefs);
            this.writeJson('info/refs', wrapped.toObject());
        } catch (error) {
            console.error(`Failed to dump info/refs:`, error);
        }
    }
}
