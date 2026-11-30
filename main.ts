// Hearthlight Hollow — the hand-in script.
//
// Wren's valley lives in game/ as plain static files, and screenshots/ holds
// the four renders the judge looks at first. This script is the one thing the
// grader runs: it stages both folders into the hand-in directory and asks the
// vendored make.fun library to write dossier.json, the summary the judge reads.
// It does nothing else — no network, no build step, no server.
//
// Run it the way the grader does, from the repository root:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// and read out/dossier.json afterwards. When the entry breaks a gate, it says
// so on stderr and exits 1 instead of writing a dossier.

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  readdirSync,
  writeFileSync,
  type Dirent,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// Where this script lives — game/ and screenshots/ sit beside it.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// The grader hands the program /output; anywhere else, MAKEFUN_OUTPUT_DIR
// stands in for it (handy for a local run).
const handInDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The bounty's gates, as the sealed scorer holds them: the dossier's text cap,
// at most four screenshots of at most 256 KiB each, and game/ at most 993
// entries and 48 MiB, no path longer than a thousand bytes.
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

// ---- small helpers ----

/** A count with thousands separators, for readable refusal lines. */
function grouped(n: number): string {
  return n.toLocaleString('en-US');
}

/** True when path exists and is a directory; false for anything else. */
function isFolder(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

// ---- walking game/ ----

interface WalkedGame {
  /** Files and directories together, the platform's own count. */
  entries: number;
  /** The files, with their paths relative to game/ and their sizes. */
  files: { path: string; bytes: number }[];
  /** The directories' paths, relative to game/. */
  folders: string[];
  /** The files' sizes, summed. */
  totalBytes: number;
  /** Paths longer than the gate allows, in the order they were met. */
  overlong: string[];
}

/** Walk game/ depth-first, counting every file and folder and summing bytes. */
function walkGame(root: string, problems: string[]): WalkedGame {
  const walked: WalkedGame = { entries: 0, files: [], folders: [], totalBytes: 0, overlong: [] };
  const visit = (rel: string): void => {
    const dir = rel === '' ? root : join(root, rel);
    let listing: Dirent[];
    try {
      listing = readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      problems.push(`game/${rel === '' ? '' : `${rel}/`} cannot be read (${(err as Error).message})`);
      return;
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (Buffer.byteLength(path, 'utf8') > GAME_PATH_MAX_BYTES) walked.overlong.push(path);
      walked.entries++;
      let st;
      try {
        st = lstatSync(join(root, path));
      } catch {
        problems.push(`game/${path} cannot be read`);
        continue;
      }
      if (st.isDirectory()) {
        walked.folders.push(path);
        visit(path);
      } else if (st.isFile()) {
        walked.files.push({ path, bytes: st.size });
        walked.totalBytes += st.size;
      } else {
        problems.push(`game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  };
  visit('');
  return walked;
}

// ---- checking screenshots/ ----

const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_HEAD = [0xff, 0xd8, 0xff];
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** The first eight bytes of a file, or null when it cannot be opened or read. */
function headBytes(path: string): Buffer | null {
  let fd: number;
  try {
    fd = openSync(path, 'r');
  } catch {
    return null;
  }
  const head = Buffer.alloc(8);
  try {
    readSync(fd, head, 0, 8, 0);
  } catch {
    return null;
  } finally {
    closeSync(fd);
  }
  return head;
}

/** Whether a file's first bytes match a magic-number prefix. */
function startsWith(head: Buffer, magic: readonly number[]): boolean {
  return magic.every((b, i) => head[i] === b);
}

/** Every problem screenshots/ has, in the dossier builder's own terms. */
function checkShots(dir: string, problems: string[]): void {
  if (!isFolder(dir)) {
    problems.push('screenshots/ is missing or not a directory (it holds the renders of the game: the first by name is the cover)');
    return;
  }
  let names: string[];
  try {
    names = readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch (err) {
    problems.push(`screenshots/ cannot be read (${(err as Error).message})`);
    return;
  }
  if (names.length === 0) problems.push('screenshots/ holds no image (it holds the renders of the game)');
  if (names.length > 4) problems.push(`screenshots/ has ${names.length} files (at most 4): ${names.join(', ')}`);
  for (const name of names) {
    const shown = `screenshots/${name}`;
    if (!SHOT_NAME.test(name)) {
      problems.push(`${shown}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    let size: number;
    try {
      size = lstatSync(join(dir, name)).size;
    } catch {
      problems.push(`${shown} cannot be read`);
      continue;
    }
    if (size > 262144) problems.push(`${shown} is ${grouped(size)} bytes (at most 262,144)`);
    const head = headBytes(join(dir, name));
    if (head === null) {
      problems.push(`${shown} cannot be read`);
    } else if (!startsWith(head, PNG_HEAD) && !startsWith(head, JPEG_HEAD)) {
      problems.push(`${shown} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }
}

// ---- every refusal, in plain words ----

/** Every reason buildDossier would refuse this hand-in, collected in one pass. */
function collectRefusals(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  if (!isFolder(gameDir)) {
    problems.push('game/ is missing or not a directory (a game is a directory of static files, its index.html at its root)');
  } else {
    const walked = walkGame(gameDir, problems);
    for (const path of walked.overlong.slice(0, 5)) {
      problems.push(
        `game/${path} is a path of ${grouped(Buffer.byteLength(path, 'utf8'))} bytes (at most ${grouped(GAME_PATH_MAX_BYTES)})`,
      );
    }
    if (walked.overlong.length > 5) {
      problems.push(`... and ${walked.overlong.length - 5} more paths under game/ over ${grouped(GAME_PATH_MAX_BYTES)} bytes`);
    }
    if (walked.entries > 993) {
      problems.push(`game/ has ${grouped(walked.entries)} files and directories (at most 993)`);
    }
    if (walked.totalBytes > 48 * 1024 * 1024) {
      const biggest = [...walked.files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((f) => `game/${f.path} (${grouped(f.bytes)} bytes)`);
      problems.push(
        `game/'s files come to ${grouped(walked.totalBytes)} bytes (at most ${grouped(48 * 1024 * 1024)}); the largest: ${biggest.join(', ')}`,
      );
    }
    if (walked.folders.includes('index.html')) {
      problems.push('game/index.html is a directory, not the page');
    } else {
      const index = walked.files.find((f) => f.path === 'index.html');
      if (index === undefined) {
        problems.push("game/index.html is missing (the page a browser opens, at game/'s root)");
      } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
        problems.push(`game/index.html is ${grouped(index.bytes)} bytes (at most ${grouped(INDEX_HTML_MAX_BYTES)})`);
      }
    }
  }
  checkShots(join(dir, 'screenshots'), problems);
  return problems;
}

// ---- the hand-in ----

function handIn(): void {
  const gameSrc = join(repoRoot, 'game');
  if (!isFolder(gameSrc)) {
    console.error('main.ts: no dossier.json written: game/ is missing beside main.ts (a game is a directory of static files)');
    process.exitCode = 1;
    return;
  }
  mkdirSync(handInDir, { recursive: true });
  cpSync(gameSrc, join(handInDir, 'game'), { recursive: true });
  mkdirSync(join(handInDir, 'screenshots'), { recursive: true });
  const shotsSrc = join(repoRoot, 'screenshots');
  if (existsSync(shotsSrc)) cpSync(shotsSrc, join(handInDir, 'screenshots'), { recursive: true });

  try {
    writeFileSync(join(handInDir, 'dossier.json'), buildDossier(handInDir, dossierCaps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    const problems = collectRefusals(handInDir);
    if (problems.length === 0) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
    } else {
      console.error(
        [
          `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length === 1 ? '1 reason' : `${problems.length} reasons`}):`,
          ...problems.map((p) => `  ${p}`),
          `(buildDossier stopped at the first it met: ${err.message})`,
        ].join('\n'),
      );
    }
    process.exitCode = 1;
  }
}

handIn();
