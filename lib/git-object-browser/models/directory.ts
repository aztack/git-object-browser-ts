
import * as fs from 'fs';
import * as path from 'path';
import { Ref } from './ref';
import { Reflog } from './reflog';
import { InfoRefs } from './info_refs';
import { PackedRefs } from './packed_refs';
import { Index } from './index';
import { GitObject } from './git_object';
import { PackFile } from './pack_file';
import { PackIndex } from './pack_index';

interface DirectoryEntry {
    type: string;
    basename: string;
    mtime: number;
    size: number;
}

export class Directory {
    private root: string;
    private path: string;
    private entries: DirectoryEntry[];

    constructor(root: string, dirPath: string) {
        this.root = root;
        this.path = dirPath;
        this.entries = this.readEntries();
    }

    private readEntries(): DirectoryEntry[] {
        const entries: DirectoryEntry[] = [];
        const fullPath = path.join(this.root, this.path);

        const files = fs.readdirSync(fullPath);

        for (const file of files) {
            const absPath = path.join(fullPath, file);
            const relPath = path.join(this.path, file).replace(/^\//, '');
            const stat = fs.lstatSync(absPath); // Use lstat for symlinks

            let type = 'file';
            if (stat.isDirectory()) {
                type = 'directory';
            } else if (stat.isSymbolicLink()) {
                type = 'symlink';
            } else if (Ref.isPath(relPath)) {
                type = 'ref';
            } else if (Reflog.isPath(relPath)) {
                type = 'reflog';
            } else if (InfoRefs.isPath(relPath)) {
                type = 'info_refs';
            } else if (PackedRefs.isPath(relPath)) {
                type = 'packed_refs';
            } else if (Index.isPath(relPath)) {
                type = 'index';
            } else if (GitObject.isPath(relPath)) {
                type = 'object';
            } else if (PackFile.isPath(relPath)) {
                type = 'pack_file';
            } else if (PackIndex.isPath(relPath)) {
                type = 'pack_index';
            }

            entries.push({
                type: type,
                basename: file,
                mtime: Math.floor(stat.mtime.getTime() / 1000),
                size: stat.size,
            });
        }

        const order = ['directory', 'ref', 'reflog', 'info_refs', 'packed_refs', 'index', 'object', 'pack_file', 'pack_index', 'file', 'symlink'];
        return entries.sort((a, b) => {
            const typeCompare = order.indexOf(a.type) - order.indexOf(b.type);
            if (typeCompare !== 0) {
                return typeCompare;
            }
            return a.basename.localeCompare(b.basename);
        });
    }

    toObject() {
        return {
            type: "directory",
            path: this.path,
            entries: this.entries,
        };
    }
}
