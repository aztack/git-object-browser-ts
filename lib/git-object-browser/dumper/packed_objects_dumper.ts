
import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { PackIndex } from '../models/pack_index';
import { PackFile } from '../models/pack_file';
import { WrappedObject } from '../models/wrapped_object';

/**
 * Dumps individual objects from a packfile based on an index.
 * For each object in the provided index page, it parses the packed object
 * from the .pack file and writes it to a nested JSON file structure.
 */
export class PackedObjectsDumper extends BaseDumper {
    public dump(packPath: string, index: PackIndex) {
        console.log(`Dumping objects for ${packPath}...`);
        try {
            const packBuffer = fs.readFileSync(path.join(this.target, packPath));
            const packFile = new PackFile(packBuffer, index);

            for (const entry of index.entries) {
                if (entry.offset === undefined) continue;
                this.dumpPackedObject(packFile, entry.offset, packPath);
            }
        } catch (error) {
            console.error(`Failed to read packfile ${packPath}:`, error);
        }
    }

    private dumpPackedObject(packFile: PackFile, offset: number, packPath: string) {
        try {
            const gitObject = packFile.parseObject(offset);

            // The original Ruby code had a `PackedObject` model. We've merged that
            // logic into `PackFile`, but the `WrappedObject` and the frontend expect
            // a `packed_object` type. We create a "pseudo" model here to mimic that structure.
            const pseudoPackedObject = {
                toObject: () => ({
                    offset: offset,
                    type: gitObject.type,
                    size: gitObject.size,
                    object: gitObject.toObject(),
                }),
                constructor: { name: 'PackedObject' }
            };

            const wrapped = new WrappedObject(this.target, packPath, pseudoPackedObject as any);

            // Create a nested path based on the object's offset, e.g.,
            // .../pack-abc.pack/56/78/12345678.json for offset 12345678
            const offsetStr = offset.toString().padStart(8, '0');
            const outPath = path.join(
                packPath,
                offsetStr.slice(-4, -2),
                offsetStr.slice(-2),
                `${offset}`
            );

            this.writeJson(outPath, wrapped.toObject());
        } catch (error) {
            console.error(`Failed to dump packed object at offset ${offset} in ${packPath}:`, error);
        }
    }
}
