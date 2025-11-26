
import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { PackIndex } from '../models/pack_index';
import { PackFile } from '../models/pack_file';
import { WrappedObject } from '../models/wrapped_object';
import { PackedObjectsDumper } from './packed_objects_dumper';

/**
 * Dumps the contents of pack index files (.idx).
 * It creates multiple JSON files for each index:
 * 1. A main `pack-....idx.json` with a digest of the index.
 * 2. Paginated files for entries sorted by SHA1 (`.../sha1/1.json`, `.../sha1/2.json`, etc.).
 * 3. Paginated files for entries sorted by offset (`.../offset/1.json`, etc.).
 */
export class PackIndexesDumper extends BaseDumper {
    public dump() {
        console.log('Dumping pack indexes...');
        this.walk('objects/pack', (relPath) => {
            if (relPath.endsWith('.idx')) {
                this.dumpIndex(relPath);
            }
        });
    }

    private dumpIndex(relPath: string) {
        console.log(`Dumping index: ${relPath}`);
        this.dumpDigest(relPath);
        this.dumpOrdered(relPath, 'sha1');
        this.dumpOrdered(relPath, 'offset');
    }

    private dumpDigest(relPath: string) {
        try {
            const buffer = fs.readFileSync(path.join(this.target, relPath));
            const index = new PackIndex(buffer).parse('digest', 1);
            const wrapped = new WrappedObject(this.target, relPath, index);
            this.writeJson(relPath, wrapped.toObject());
        } catch (error) {
            console.error(`Failed to dump digest for ${relPath}:`, error);
        }
    }

    private dumpOrdered(relPath: string, order: 'sha1' | 'offset') {
        let page = 1;
        
        while (true) {
            let index: PackIndex;
            try {
                const buffer = fs.readFileSync(path.join(this.target, relPath));
                index = new PackIndex(buffer).parse(order, page);
            } catch (error) {
                console.error(`Failed to parse page ${page} for ${relPath} (${order}):`, error);
                break;
            }

            if (index.entries.length === 0) {
                break; // No more entries, stop paginating.
            }

            try {
                const packPath = relPath.replace(/\.idx$/, '.pack');
                const packFilePath = path.join(this.target, packPath);

                if (fs.existsSync(packFilePath)) {
                    const packBuffer = fs.readFileSync(packFilePath);
                    const packFile = new PackFile(packBuffer, index);
                    index.loadObjectTypes(packFile);
                }

                const wrapped = new WrappedObject(this.target, relPath, index);
                this.writeJson(path.join(relPath, order, `${page}`), wrapped.toObject());

                // When sorting by offset, also dump the individual packed objects for that page.
                if (order === 'offset') {
                    const dumper = new PackedObjectsDumper(this.target, this.jsonDir);
                    dumper.dump(packPath, index);
                }

            } catch (error) {
                 console.error(`Failed to dump ordered page ${page} for ${relPath} (${order}):`, error);
            }

            page++;
        }
    }
}
