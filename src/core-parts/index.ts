import * as Diff from 'diff';

const EOL = '\n';

export type SubstitutePatch =
  | {
      type: 'keep';
      value: string;
      from?: undefined;
      to?: undefined;
    }
  | {
      type: 'change';
      value?: undefined;
      from: string;
      to: string;
    };

export function makePatches(oldStr: string, newStr: string): SubstitutePatch[] {
  if (oldStr === newStr) {
    return [];
  }

  const patches: SubstitutePatch[] = [];
  let temporaryText: string | null = null;

  Diff.diffLines(oldStr, newStr).forEach((change) => {
    if (change.added && change.removed) {
      throw new Error('Unexpected change');
    } else if (change.removed) {
      if (temporaryText !== null) {
        patches.push({ type: 'change', from: temporaryText, to: '' });
      }
      temporaryText = change.value;
    } else if (change.added) {
      if (temporaryText === null) {
        patches.push({ type: 'change', from: '', to: change.value });
      } else {
        patches.push({ type: 'change', from: temporaryText, to: change.value });
        temporaryText = null;
      }
    } else {
      if (temporaryText !== null) {
        patches.push({ type: 'change', from: temporaryText, to: '' });
        temporaryText = null;
      }
      patches.push({ type: 'keep', value: change.value });
    }
  });

  return patches;
}

export function applyPatches(text: string, patchesPerPlugin: SubstitutePatch[][]): string {
  return patchesPerPlugin.reduce((patchedPrevText, patches) => {
    if (patches.length === 0) {
      return patchedPrevText;
    }

    let mutablePrevText = patchedPrevText;
    let scannedLength = 0;
    let conflictingPatches: SubstitutePatch[] = [];

    patches.forEach((patch) => {
      const scannedText = mutablePrevText.slice(0, scannedLength);
      const unScannedText = mutablePrevText.slice(scannedLength);

      if (patch.type === 'keep') {
        if (unScannedText.indexOf(patch.value) === -1) {
          let diffLength = 0;

          Diff.diffWords(patch.value, unScannedText.slice(0, patch.value.length * 2))
            .slice(0, -1)
            .forEach(({ added, removed, value }) => {
              if (added) {
                diffLength += value.length;
              } else if (removed) {
                diffLength -= value.length;
              }
            });

          scannedLength += patch.value.length + diffLength;
        } else {
          scannedLength += patch.value.length;
        }

        if (conflictingPatches.length) {
          conflictingPatches.push({
            type: 'change',
            from: patch.value,
            to: patch.value,
          });
        }
      } else {
        if (unScannedText.indexOf(patch.from) === -1) {
          let diffLength = 0;

          Diff.diffWords(patch.from, unScannedText.slice(0, patch.from.length * 2))
            .slice(0, -1)
            .forEach(({ added, removed, value }) => {
              if (added) {
                diffLength += value.length;
              } else if (removed) {
                diffLength -= value.length;
              }
            });

          scannedLength += patch.from.length + diffLength;
          conflictingPatches.push(patch);

          const conflictingFromText = conflictingPatches.map(({ from }) => from).join('');
          const conflictingToText = conflictingPatches.map(({ to }) => to).join('');

          const wordDiffs = Diff.diffWords(conflictingFromText, conflictingToText);
          const removedTextWithoutSpaces = wordDiffs
            .filter(({ removed }) => removed)
            .map(({ value }) => value.trim())
            .join('');
          const addedTextWithoutSpaces = wordDiffs
            .filter(({ added }) => added)
            .map(({ value }) => value.trim())
            .join('');

          if (removedTextWithoutSpaces === addedTextWithoutSpaces) {
            conflictingPatches = [];
          } else {
            // Note: A case study is needed.
          }
        } else {
          if (conflictingPatches.length === 0) {
            mutablePrevText = `${scannedText}${unScannedText.replace(
              patch.from,
              patch.to.replace(/\$/g, '$$$$'),
            )}`;
            scannedLength += patch.to.length;
          } else {
            conflictingPatches.push(patch);

            const conflictingFromText = conflictingPatches.map(({ from }) => from).join('');
            const conflictingToText = conflictingPatches.map(({ to }) => to).join('');

            const wordDiffs = Diff.diffWords(conflictingFromText, conflictingToText);
            const removedTextWithoutSpaces = wordDiffs
              .filter(({ removed }) => removed)
              .map(({ value }) => value.trim())
              .join('');
            const addedTextWithoutSpaces = wordDiffs
              .filter(({ added }) => added)
              .map(({ value }) => value.trim())
              .join('');

            if (removedTextWithoutSpaces === addedTextWithoutSpaces) {
              scannedLength += patch.from.length;
              conflictingPatches = [];
            } else {
              // Note: A case study is needed.
            }
          }
        }
      }
    });

    return mutablePrevText;
  }, text);
}

/**
 * - `indented`: Prettier indents the line by the alignment of the range.
 * - `literal`: Prettier prints the line as-is, e.g. a line in a template literal.
 */
export type LineKind = 'indented' | 'literal';

/**
 * When formatting a range, Prettier formats the range text at the alignment (indentation) of its first line. It indents every line except the first one and those that are printed as-is (e.g. lines in a template literal or in a block comment).
 *
 * Compares the range text formatted without alignment (`unalignedText`) with the one formatted by Prettier (`alignedText`) to find out the kind of each line of `unalignedText`.
 *
 * Returns `null` if `alignedText` is not `unalignedText` with some lines prefixed by `indentation`.
 */
export function getLineKinds(
  unalignedText: string,
  alignedText: string,
  indentation: string,
): LineKind[] | null {
  const unalignedLines = unalignedText.split(EOL);
  const alignedLines = alignedText.split(EOL);

  if (unalignedLines.length !== alignedLines.length || unalignedLines[0] !== alignedLines[0]) {
    return null;
  }

  const lineKinds: LineKind[] = ['indented'];

  for (let index = 1; index < unalignedLines.length; index += 1) {
    const unalignedLine = unalignedLines[index];
    const alignedLine = alignedLines[index];

    if (unalignedLine !== '' && alignedLine === `${indentation}${unalignedLine}`) {
      lineKinds.push('indented');
    } else if (alignedLine === unalignedLine) {
      lineKinds.push(unalignedLine === '' ? 'indented' : 'literal');
    } else {
      return null;
    }
  }

  return lineKinds;
}

/**
 * Prefixes the lines of `text` by `indentation` the way Prettier does when formatting a range.
 *
 * `text` is `unalignedText` changed by plugins. A line kept from `unalignedText` has the same kind as in `unalignedText`, and a line changed by plugins is indented. The first line and empty lines are not prefixed.
 */
export function alignLines(
  text: string,
  unalignedText: string,
  unalignedLineKinds: LineKind[],
  indentation: string,
): string {
  const lines = text.split(EOL);
  const lineKinds: LineKind[] = [];
  let unalignedLineIndex = 0;

  Diff.diffArrays(unalignedText.split(EOL), lines).forEach((change) => {
    const count = change.value.length;

    if (change.removed) {
      unalignedLineIndex += count;
    } else if (change.added) {
      lineKinds.push(...Array<LineKind>(count).fill('indented'));
    } else {
      lineKinds.push(...unalignedLineKinds.slice(unalignedLineIndex, unalignedLineIndex + count));
      unalignedLineIndex += count;
    }
  });

  return lines
    .map((line, index) =>
      index > 0 && line !== '' && lineKinds[index] === 'indented' ? `${indentation}${line}` : line,
    )
    .join(EOL);
}
