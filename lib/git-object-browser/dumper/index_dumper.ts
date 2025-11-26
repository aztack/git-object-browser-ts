import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { Index } from '../models/index';
import { WrappedObject } from '../models/wrapped_object';

export class IndexDumper extends BaseDumper {
    public dump() {
        const indexPath = path.join(this.target, 'index');
        if (!fs.existsSync(indexPath)) {
            return;
        }

        console.log('Dumping index...');

        try {
            const buffer = fs.readFileSync(indexPath);
            const index = new Index(buffer);
            const wrapped = new WrappedObject(this.target, 'index', index);
            this.writeJson('index', wrapped.toObject());
        } catch (error) {
            console.error(`Failed to dump index:`, error);
        }
    }
}
