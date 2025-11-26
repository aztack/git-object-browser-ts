
import * as path from 'path';
import * as fs from 'fs';

// This is a generic representation of our model classes
interface GitModel {
    toObject(): any;
    constructor: { name: string };
}

export class WrappedObject {
    private result: any = {};

    constructor(root: string, relPath: string, obj: GitModel) {
        const objectData = obj.toObject();

        this.result = {
            object: objectData,
            root: root,
            path: relPath,
            working_dir: path.basename(path.dirname(root)),
        };

        // Infer type from the class name of the object
        const typeName = obj.constructor.name;
        switch (typeName) {
            case 'Directory':    this.result.type = 'directory'; break;
            case 'PlainFile':    this.result.type = 'file'; break;
            case 'Index':        this.result.type = 'index'; break;
            case 'GitObject':    this.result.type = 'object'; break;
            case 'Ref':          this.result.type = 'ref'; break;
            case 'Reflog':       this.result.type = 'reflog'; break;
            case 'PackIndex':    this.result.type = 'pack_index'; break;
            case 'PackFile':     this.result.type = 'pack_file'; break;
            case 'PackedObject': this.result.type = 'packed_object'; break;
            case 'InfoRefs':     this.result.type = 'info_refs'; break;
            case 'PackedRefs':   this.result.type = 'packed_refs'; break;
            default:             this.result.type = 'unknown';
        }

        // Handle special cases
        if (this.result.type === 'packed_object') {
            const sha1 = this.result.object?.object?.sha1;
            if (sha1) {
                const unpackedFile = path.join(root, 'objects', sha1.substring(0, 2), sha1.substring(2));
                this.result.unpacked = fs.existsSync(unpackedFile);
            }
        } else if (this.result.type === 'pack_index') {
            // The page_data is already part of the toObject() result for PackIndex
            Object.assign(this.result, objectData.page_data);
            delete this.result.object.page_data; // Avoid duplication
        }
    }

    toObject() {
        return this.result;
    }
}
