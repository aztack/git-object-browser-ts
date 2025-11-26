import * as fs from 'fs-extra';
import * as path from 'path';

import { BaseDumper } from './base_dumper';
import { IndexDumper } from './index_dumper';
import { ObjectsDumper } from './objects_dumper';
import { RefsDumper } from './refs_dumper';
import { ReflogDumper } from './reflog_dumper';
import { DirectoriesDumper } from './directories_dumper';
import { PlainFilesDumper } from './plain_files_dumper';
import { PackIndexesDumper } from './pack_indexes_dumper';
import { PackedRefsDumper } from './packed_refs_dumper';
import { InfoRefsDumper } from './info_refs_dumper';

const HTDOCS_DIR = path.resolve(__dirname, '../../../htdocs');

export class DumperMain {
    private target: string;
    private outdir: string;
    private step?: string;
    private diffDir?: string;
    private jsonDir: string;

    public static execute(target: string, outdir: string, step?: string, diffDir?: string) {
        const outdirAbs = path.resolve(outdir);

        if (outdirAbs.includes('.git') && !outdirAbs.endsWith('.git/dump')) {
            throw new Error('Dump directory must be .git/dump if you dump into the .git directory.');
        }

        if (fs.existsSync(outdirAbs) && fs.readdirSync(outdirAbs).length > 0) {
            if (!fs.existsSync(path.join(outdirAbs, 'json', '_git.json'))) {
                // console.warn('Warning: dump directory exists but may not be the old dump directory.');
            }
        }

        if (diffDir) {
            const diffDirAbs = path.resolve(diffDir);
            if (!fs.existsSync(diffDirAbs) || !fs.statSync(diffDirAbs).isDirectory()) {
                throw new Error(`Diff directory must be a directory: ${diffDir}`);
            }
            if (!fs.existsSync(path.join(diffDirAbs, '_git.json'))) {
                throw new Error(`Diff directory does not seem to be a valid dump: ${diffDir}`);
            }
        }

        new DumperMain(target, outdirAbs, step, diffDir).dump();
    }

    constructor(target: string, outdir: string, step?: string, diffDir?: string) {
        this.target = target;
        this.outdir = outdir;
        this.step = step;
        this.diffDir = diffDir;

        if (this.step) {
            if (this.step === 'next') {
                const [foundDiffDir, nextStep] = this.findNextDir();
                this.diffDir = foundDiffDir || undefined;
                this.step = nextStep;
            }
            this.jsonDir = path.join(this.outdir, 'json', this.step);
        } else {
            this.jsonDir = path.join(this.outdir, 'json');
        }
    }

    private findNextDir(): [string | null, string] {
        const jsonBaseDir = path.join(this.outdir, 'json');
        fs.ensureDirSync(jsonBaseDir);
        const dirs = fs.readdirSync(jsonBaseDir);
        const lastStep = dirs
            .map((dir: string) => dir.match(/^step(\d+)$/))
            .filter((match: RegExpMatchArray | null): match is RegExpMatchArray => !!match)
            .map((match: RegExpMatchArray) => parseInt(match![1], 10))
            .sort((a: number, b: number) => a - b)
            .pop();
        
        if (lastStep !== undefined) {
            return [path.join(jsonBaseDir, `step${lastStep}`), `step${lastStep + 1}`];
        } else {
            return [null, 'step1'];
        }
    }

    public dump() {
        this.dumpObjects();
        this.copyHtdocs();
        this.createConfig();
        this.createDiffData();
        this.createNote();
        console.log(`-- Complete: ${this.step || 'dump completed'}`);
    }

    private dumpObjects() {
        if (fs.existsSync(this.jsonDir)) {
            console.log('-- Remove old JSON files');
            fs.removeSync(this.jsonDir);
        }
        console.log('-- Dump objects');
        fs.ensureDirSync(this.jsonDir);

        const dumpers = [
            IndexDumper,
            ObjectsDumper,
            RefsDumper,
            ReflogDumper,
            DirectoriesDumper,
            PlainFilesDumper,
            PackIndexesDumper,
            PackedRefsDumper,
            InfoRefsDumper,
        ];

        for (const Dumper of dumpers) {
            new Dumper(this.target, this.jsonDir).dump();
        }
    }

    private copyHtdocs() {
        console.log('-- Copy htdocs');
        fs.copySync(HTDOCS_DIR, this.outdir, {
            filter: (src: string) => {
                const basename = path.basename(src);
                return basename !== 'config.js' && basename !== 'default.js';
            }
        });
    }

    private createConfig() {
        console.log('-- Create config files');
        const configJsPath = path.join(this.outdir, 'config.js');
        if (!fs.existsSync(configJsPath)) {
            console.log('Write: config.js');
            fs.copySync(path.join(HTDOCS_DIR, 'config.js'), configJsPath);
        }

        console.log('Write: default.js');
        const defaultJsPath = path.join(this.outdir, 'default.js');
        let config: any = {};
        let create = false;

        if (fs.existsSync(defaultJsPath)) {
            const content = fs.readFileSync(defaultJsPath, 'utf-8');
            const match = content.match(/var config = ({.+});/ms);
            if (match) {
                try {
                    config = JSON.parse(match[1]);
                } catch (e) { /* ignore parse error */ }
            }
        } else {
            create = true;
        }

        if (create) {
            config.loadNote = true;
            config.loadDiff = true;
        }

        if (!Array.isArray(config.steps)) {
            config.steps = [];
        }

        if (this.step) {
            // Avoid duplicate steps
            if (!config.steps.some((s: { name: string; }) => s.name === this.step)) {
                config.steps.push({ name: this.step, label: this.step });
            }
        }

        const output = [
            '// Edit config.js instead of this file.',
            '// This file will be rewritten by git object-browser command.',
            `var config = ${JSON.stringify(config, null, 2)};`
        ].join('\n');

        fs.writeFileSync(defaultJsPath, output);
    }

    private createDiffData() {
        if (!this.step || !this.diffDir) {
            if (this.step) {
                fs.writeFileSync(path.join(this.jsonDir, '_diff.json'), '[]');
            }
            return;
        }

        console.log('-- Create diff data');
        const oldFiles = new Set(fs.readdirSync(this.diffDir!).filter((f: string) => f.endsWith('.json') && !f.startsWith('_')));
        const newFiles = new Set(fs.readdirSync(this.jsonDir).filter((f: string) => f.endsWith('.json') && !f.startsWith('_')));

        const diffFiles: string[] = [];

        // Changed and removed files
        for (const file of oldFiles) {
            if (!newFiles.has(file)) {
                diffFiles.push(file.replace('.json', '')); // Removed
            } else {
                const oldContent = fs.readFileSync(path.join(this.diffDir, file));
                const newContent = fs.readFileSync(path.join(this.jsonDir, file));
                if (!oldContent.equals(newContent)) {
                    diffFiles.push(file.replace('.json', '')); // Changed
                }
            }
        }

        // Added files
        for (const file of newFiles) {
            if (!oldFiles.has(file)) {
                diffFiles.push(file.replace('.json', '')); // Added
            }
        }

        fs.writeFileSync(path.join(this.jsonDir, '_diff.json'), JSON.stringify(diffFiles, null, 2));
    }

    private createNote() {
        let notePath: string;
        if (this.step) {
            const notesDir = path.join(this.outdir, 'notes');
            fs.ensureDirSync(notesDir);
            notePath = path.join(notesDir, `${this.step}.html`);
        } else {
            notePath = path.join(this.outdir, 'note.html');
        }

        if (!fs.existsSync(notePath)) {
            console.log(`-- Create note: ${path.basename(notePath)}`);
            fs.writeFileSync(notePath, '');
        }
    }
}
