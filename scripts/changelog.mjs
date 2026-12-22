// The changelog for the release workflow and by hand (src/changelog.js reads CHANGELOG.md):
//
//   node scripts/changelog.mjs check [version]    the section of the version (default:
//                                                 package.json's) is there and lists something
//   node scripts/changelog.mjs notes <version>    prints that section as release notes
//   node scripts/changelog.mjs release <version>  rewrites CHANGELOG.md for a build of the version:
//                                                 every section never released on its own (no tag)
//                                                 joins the release it went out with, so one release
//                                                 lists everything since the one before it. Only the
//                                                 build's copy: the rewritten file is not committed
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseChangelog, entryOf, changelogProblem, releaseNotes, groupTitles } from '../src/changelog.js';

const text = readFileSync('CHANGELOG.md', 'utf8');
const [mode, given] = process.argv.slice(2);
const version = given || JSON.parse(readFileSync('package.json', 'utf8')).version;
const fail = message => { console.error('::error::' + message); process.exit(1); };

// The versions released so far, from the tags; v0.5.0.24 is a release of 0.5.0.
const releasedVersions = () => new Set(execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' }).split('\n').map(t => t.match(/^v(\d+\.\d+\.\d+)(?:\.\d+)?$/)?.[1]).filter(Boolean));

// The changelog with each section that is neither released nor the target folded into the nearest
// newer one that is. Entries come newest first in New, Changed and Fixed, each once; every other
// section keeps its text.
function combine(source, target, released) {
  const [intro, ...sections] = source.replace(/\r\n/g, '\n').split(/^(?=## \d+\.\d+\.\d+)/m);
  const releases = [];
  for (const section of sections) {
    const [entry] = parseChangelog(section);
    if (!entry) fail(`CHANGELOG.md has a heading that is not "## <version> · <date>": ${section.split('\n')[0]}`);
    if (!releases.length || entry.version === target || released.has(entry.version)) releases.push({ section, entries: [entry] });
    else releases.at(-1).entries.push(entry);
  }
  return intro + releases.map(({ section, entries }) => {
    if (entries.length === 1) return section;
    const groups = groupTitles.map(title => ({ title, items: [...new Set(entries.flatMap(e => e.groups.filter(g => g.title === title).flatMap(g => g.items)))] })).filter(g => g.items.length);
    return [section.split('\n')[0], '', ...groups.flatMap(g => ['### ' + g.title, ...g.items.map(i => '- ' + i), ''])].join('\n') + '\n';
  }).join('');
}

const problem = changelogProblem(text, version);
if (!['check', 'notes', 'release'].includes(mode)) fail('Usage: node scripts/changelog.mjs check [version] | notes <version> | release <version>');
if (problem) fail(problem);
if (mode === 'check') console.log(`CHANGELOG.md describes ${version}.`);
else if (mode === 'notes') process.stdout.write(releaseNotes(entryOf(parseChangelog(text), version)) + '\n');
else {
  const combined = combine(text, version, releasedVersions());
  writeFileSync('CHANGELOG.md', combined);
  console.log(`CHANGELOG.md for the build of ${version}:\n${releaseNotes(entryOf(parseChangelog(combined), version))}`);
}
