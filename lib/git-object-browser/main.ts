import { program } from 'commander';
import { VERSION } from './version';
import * as fs from 'fs';
import * as path from 'path';

import { execute as executeServer } from './server/main';

import { DumperMain } from './dumper/main';
const executeDumper = DumperMain.execute;

const gitDirExists = (dir: string): boolean => {
  return (
    fs.existsSync(dir) &&
    fs.statSync(dir).isDirectory() &&
    fs.existsSync(path.join(dir, 'objects')) &&
    fs.statSync(path.join(dir, 'objects')).isDirectory() &&
    fs.existsSync(path.join(dir, 'HEAD')) &&
    fs.statSync(path.join(dir, 'HEAD')).isFile()
  );
};

const findParentGitDir = (target: string, gitDirName: string = '.git'): string | null => {
  let currentDir = target;
  let lastDir: string | null = null;

  while (currentDir !== lastDir) {
    const gitdir = path.join(currentDir, gitDirName);
    if (gitDirExists(gitdir)) {
      return gitdir;
    }
    lastDir = currentDir;
    currentDir = path.dirname(currentDir);
  }
  return null;
};

const findTarget = (target?: string, gitDirName: string = '.git'): string => {
  const startPath = target || process.cwd();

  if (gitDirExists(startPath)) {
    return startPath;
  }

  if (fs.existsSync(startPath) && fs.statSync(startPath).isDirectory()) {
    const dir = findParentGitDir(startPath, gitDirName);
    if (dir) {
      return dir;
    }
  }

  throw new Error('Git directory not found');
};

const main = () => {
  program
    .version(VERSION, '-v, --version', 'show version.')
    .option('-p, --port <PORT>', 'port number', '8080')
    .option('-b, --bind <HOST>', 'address to bind', '127.0.0.1')
    .option('-d, --dump <PATH>', 'dump .git as JSON and HTMLs')
    .option('--step <STEP>', 'dump JSONs into sub directory')
    .option('--diff <OLD_JSON_DIR>', 'dump JSONs with diff data')
    .option('--next', 'same with --step step${N} --diff step${N-1}')
    .argument('[target]', 'path to git repository')
    .action((target, options) => {
      try {
        const targetGitDir = findTarget(target);

        if (options.dump === undefined) {
          const port = parseInt(options.port, 10);
          executeServer(targetGitDir, options.bind, port);
        } else {
          let step = options.step;
          let diffDir = options.diff;
          if (options.next) {
            step = 'next';
            diffDir = undefined;
          }
          executeDumper(targetGitDir, options.dump, step, diffDir);
        }
      } catch (error) {
        if (error instanceof Error) {
            console.error(error.message);
        } else {
            console.error(error);
        }
        process.exit(1);
      }
    });
  
  program.parse(process.argv);
};

main();
