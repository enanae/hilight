/** What the command line of a strain simulation says, and the designs in the files it names. */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** `--name=value` and `--name` become options; every other word is a file. */
export function optionsFrom(words) {
  const options = {};
  const files = [];
  for (const word of words) {
    const [, name, value] = /^--([a-z]+)(?:=(.*))?$/.exec(word) ?? [];
    if (name) options[name] = value ?? true;
    else files.push(word);
  }
  return { options, files };
}

export async function designsIn(files) {
  const modules = await Promise.all(files.map((file) => import(pathToFileURL(resolve(file)).href)));
  return modules.flatMap((m) => m.DESIGNS);
}

/** The one the others are compared with stands first. */
export function withReferenceFirst(designs, id) {
  const reference = designs.find((d) => d.id === id);
  if (!reference) throw new Error(`No design is called "${id}". There are: ${designs.map((d) => d.id).join(', ')}`);
  return [reference, ...designs.filter((d) => d !== reference)];
}

export function stopAtFaults(designs, faultsInDesign) {
  const faults = designs.flatMap((d) => faultsInDesign(d).map((fault) => `${d.id}: ${fault}`));
  if (faults.length) throw new Error(`The designs are not written down right:\n  ${faults.join('\n  ')}`);
}
