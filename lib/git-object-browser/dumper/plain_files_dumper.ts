import * as fs from 'fs-extra';
import * as path from 'path';
import { BaseDumper } from './base_dumper';
import { PlainFile } from '../models/plain_file';
import { WrappedObject } from '../models/wrapped_object';
import { Ref } from '../models/ref';
import { Reflog } from '../models/reflog';
import { InfoRefs } from '../models/info_refs';
import { PackedRefs } from '../models/packed_refs';
import { Index } from '../models/index';
import { GitObject } from '../models/git_object';
import { PackFile } from '../models/pack_file';
import { PackIndex } from '../models/pack_index';

export class PlainFilesDumper extends BaseDumper {
    public dump() {
        console.log('Dumping plain files...');

        const excludedDirs = new Set(['objects', 'refs', 'logs', 'dump']);
        const excludedFiles = new Set(['HEAD', 'FETCH_HEAD', 'ORIG_HEAD', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'index', 'packed-refs']);

        this.walk('', (relPath) => {
            const pathParts = relPath.split(path.sep);
            if (excludedDirs.has(pathParts[0]) || excludedFiles.has(relPath)) {
                return;
            }

            // Check if it's any of the known model types
            if (
                Ref.isPath(relPath) ||
                Reflog.isPath(relPath) ||
                InfoRefs.isPath(relPath) ||
                PackedRefs.isPath(relPath) ||
                Index.isPath(relPath) ||
                GitObject.isPath(relPath) ||
                PackFile.isPath(relPath) ||
                PackIndex.isPath(relPath)
            ) {
                return;
            }

            // If it's none of the above, treat as a plain file
            try {
                const fullPath = path.join(this.target, relPath);
                const buffer = fs.readFileSync(fullPath);
                const plainFile = new PlainFile(buffer);
                const wrapped = new WrappedObject(this.target, relPath, plainFile);
                this.writeJson(relPath, wrapped.toObject());
            } catch (error) {
                console.error(`Failed to dump plain file ${relPath}:`, error);
            }
        });
    }
}
