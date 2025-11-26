
import * as fs from 'fs';
import * as path from 'path';
import { Server, Serve, FileSystemRouter } from 'bun';

// Import all the models
import { Directory } from '../models/directory';
import { Index } from '../models/index';
import { GitObject } from '../models/git_object';
import { Ref } from '../models/ref';
import { Reflog } from '../models/reflog';
import { PackFile } from '../models/pack_file';
import { PackIndex } from '../models/pack_index';
import { InfoRefs } from '../models/info_refs';
import { PackedRefs } from '../models/packed_refs';
import { PlainFile } from '../models/plain_file';
import { WrappedObject } from '../models/wrapped_object';

const SEARCH_PACKED_OBJECT = true;

interface RequestParams {
    relpath: string;
    abspath: string;
    order?: 'sha1' | 'offset' | 'digest';
    page?: number;
    offset?: number;
}

/**
 * GitServlet is the main request handler for the application.
 * It translates URL paths into requests for specific Git objects or structures,
 * fetches the data using the corresponding model, and returns it as JSON.
 */
export class GitServlet {
    private gitDir: string;

    constructor(gitDir: string) {
        this.gitDir = path.resolve(gitDir);
    }

    public async handleRequest(request: Request): Promise<Response> {
        const params = this.parseParams(request.url);
        if (!params) {
            return this.jsonResponse({}, 404);
        }

        if (!fs.existsSync(params.abspath)) {
            const redirect = this.redirectToPackedObject(params);
            if (redirect) {
                return redirect;
            }
            return this.jsonResponse({}, 404);
        }

        const model = await this.dispatch(params);

        if (model) {
            const wrapped = new WrappedObject(this.gitDir, params.relpath, model);
            return this.jsonResponse(wrapped.toObject(), 200);
        }

        // Fallback for any other file
        const fileModel = new PlainFile(fs.readFileSync(params.abspath));
        const wrappedFile = new WrappedObject(this.gitDir, params.relpath, fileModel);
        return this.jsonResponse(wrappedFile.toObject(), 200);
    }

    private async dispatch(params: RequestParams): Promise<any | null> {
        const { relpath, abspath, order, page, offset } = params;
        if (fs.statSync(abspath).isDirectory()) {
            return new Directory(this.gitDir, relpath);
        }

        const buffer = fs.readFileSync(abspath);
        if (Index.isPath(relpath)) {
            return new Index(buffer);
        }
        if (GitObject.isPath(relpath)) {
            return new GitObject(buffer);
        }
        if (Ref.isPath(relpath)) {
            return new Ref(buffer);
        }
        if (Reflog.isPath(relpath)) {
            return new Reflog(buffer);
        }
        if (PackIndex.isPath(relpath)) {
            const index = new PackIndex(buffer).parse(order, page);
            if (order !== 'digest') {
                const packPath = abspath.replace(/\.idx$/, '.pack');
                if (fs.existsSync(packPath)) {
                    const packBuffer = fs.readFileSync(packPath);
                    const packFile = new PackFile(packBuffer, index);
                    index.loadObjectTypes(packFile);
                }
            }
            return index;
        }
        if (PackFile.isPath(relpath)) {
             const indexPath = abspath.replace(/\.pack$/, '.idx');
             const indexBuffer = fs.readFileSync(indexPath);
             const index = new PackIndex(indexBuffer);
            return new PackFile(buffer, index);
        }
        if (offset !== undefined && relpath.endsWith('.pack')) {
             const indexPath = abspath.replace(/\.pack$/, '.idx');
             const indexBuffer = fs.readFileSync(indexPath);
             const index = new PackIndex(indexBuffer);
             const packFile = new PackFile(buffer, index);
             return packFile.parseObject(offset);
        }
        if (InfoRefs.isPath(relpath)) {
            return new InfoRefs(buffer);
        }
        if (PackedRefs.isPath(relpath)) {
            return new PackedRefs(buffer);
        }

        return null; // Let the fallback handle it
    }

    private parseParams(url: string): RequestParams | null {
        const urlPath = new URL(url).pathname;
        const match = urlPath.match(/\/json\/(.+)\.json$/);
        if (!match) {
            return null;
        }

        let relpath = match[1];
        if (relpath === '_git') {
            relpath = '';
        }

        if (relpath.includes('..')) {
            return null; // Security check
        }

        const params: Partial<RequestParams> = {};

        // Handle complex pack file URLs
        const packedObjectRegex = /objects\/pack\/pack-([0-9a-f]{40})\.pack\/(\d+)$/;
        const packedObjectMatch = relpath.match(packedObjectRegex);
        if (packedObjectMatch) {
            params.relpath = `objects/pack/pack-${packedObjectMatch[1]}.pack`;
            params.offset = parseInt(packedObjectMatch[2], 10);
        } else {
            params.relpath = relpath;
        }
        
        const packIndexRegex = /objects\/pack\/pack-([0-9a-f]{40})\.idx\/(sha1|offset|digest)\/(\d+)$/;
        const packIndexMatch = relpath.match(packIndexRegex);
        if (packIndexMatch) {
            params.relpath = `objects/pack/pack-${packIndexMatch[1]}.idx`;
            params.order = packIndexMatch[2] as any;
            params.page = parseInt(packIndexMatch[3], 10);
        }


        return {
            ...params,
            relpath: params.relpath!,
            abspath: path.join(this.gitDir, params.relpath!)
        } as RequestParams;
    }

    private redirectToPackedObject(params: RequestParams): Response | null {
        if (!SEARCH_PACKED_OBJECT || !GitObject.isPath(params.relpath)) {
            return null;
        }

        const sha1 = params.relpath.replace(/objects\//, '').replace(/\//, '');
        const packDir = path.join(this.gitDir, 'objects', 'pack');
        if (!fs.existsSync(packDir)) return null;

        const files = fs.readdirSync(packDir);
        for (const file of files) {
            if (file.endsWith('.idx')) {
                const indexPath = path.join(packDir, file);
                const packPath = indexPath.replace(/\.idx$/, '.pack');
                const buffer = fs.readFileSync(indexPath);
                const index = new PackIndex(buffer);
                const result = index.find(sha1);

                if (result) {
                    const newUrl = `/json/${path.relative(this.gitDir, packPath)}/${result.offset}.json`;
                    return new Response(null, {
                        status: 302, // Found
                        headers: { 'Location': newUrl },
                    });
                }
            }
        }

        return null;
    }

    private jsonResponse(body: any, status: number): Response {
        return new Response(JSON.stringify(body), {
            status: status,
            headers: { 'Content-Type': 'application/json' },
        });
    }
}
