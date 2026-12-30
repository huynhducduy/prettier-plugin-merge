import type { Plugin } from 'prettier';
import { format, formatWithCursor } from 'prettier';
import { parsers as babelParsers } from 'prettier/plugins/babel';
import { parsers as htmlParsers } from 'prettier/plugins/html';
import { parsers as typescriptParsers } from 'prettier/plugins/typescript';
import { describe, expect, onTestFailed, test } from 'vitest';

import * as thisPlugin from '@/index';

import type { Fixture } from './settings';

export { thisPlugin };

export const noopPlugin: Plugin = {
  parsers: {
    babel: babelParsers.babel,
    typescript: typescriptParsers.typescript,
    angular: htmlParsers.angular,
    html: htmlParsers.html,
    vue: htmlParsers.vue,
  },
};

export const sortImportsPluginOptions = {
  importOrder: ['<THIRD_PARTY_MODULES>', '^@[^/]+/(.*)$', '^@/(.*)$', '^[./]'],
  importOrderSeparation: true,
};

export const braceStylePluginOptions = {
  braceStyle: 'allman',
};

export const classnamesPluginOptions = {
  endingPosition: 'absolute',
};

export const tailwindcssPluginOptions = {
  tailwindPreserveWhitespace: true,
};

export function testEach(fixtures: Fixture[], options: PrettierBaseOptions & { parser: string }) {
  test.each(fixtures)('$name', async ({ input, output, options: fixtureOptions }) => {
    const fixedOptions = {
      ...options,
      ...(fixtureOptions ?? {}),
    };
    const formattedText = await format(input, fixedOptions);

    expect(formattedText).toBe(output);
  });
}

export function testSnapshotEach(
  fixtures: Omit<Fixture, 'output'>[],
  options: PrettierBaseOptions & { parser: string },
) {
  describe.each(fixtures)('$name', async ({ input, options: fixtureOptions }) => {
    const fixedOptions = {
      ...options,
      ...(fixtureOptions ?? {}),
    };
    const formattedText = await format(input, fixedOptions);
    let skipSecondTest = false;

    test('expectation', () => {
      onTestFailed(() => {
        skipSecondTest = true;
      });

      expect(formattedText).toMatchSnapshot();
    });

    test('consistency; if there are no plugins or only one, adding a merge plugin should have the same result', async ({
      skip,
    }) => {
      const fixedPlugins = fixedOptions.plugins ?? [];

      if (skipSecondTest || fixedPlugins.length > 1) {
        skip();
      }

      const formattedTextWithThisPlugin = await format(formattedText, {
        ...fixedOptions,
        plugins: [...fixedPlugins, thisPlugin],
      });

      expect(formattedTextWithThisPlugin).toBe(formattedText);
    });
  });
}

export function testErrorEach(
  fixtures: Fixture[],
  options: PrettierBaseOptions & { parser: string },
) {
  test.each(fixtures)('$name', async ({ input, options: fixtureOptions }) => {
    const fixedOptions = {
      ...options,
      ...(fixtureOptions ?? {}),
    };

    await expect(() => format(input, fixedOptions)).rejects.toThrowError();
  });
}

/**
 * Checks that the output (and the cursor offset) is the same as Prettier's output when this plugin is removed from the plugins. Use it when no other plugin changes anything, e.g. to check that range formatting gives the same result as Prettier.
 */
export function testEquivalenceEach(
  fixtures: (Omit<Fixture, 'output' | 'options'> & {
    options?: Fixture['options'] & { cursorOffset?: number };
  })[],
  options: PrettierBaseOptions & { parser: string },
) {
  test.each(fixtures)('$name', async ({ input, options: fixtureOptions }) => {
    const fixedOptions = {
      cursorOffset: -1,
      ...options,
      ...(fixtureOptions ?? {}),
    };
    const result = await formatWithCursor(input, fixedOptions);
    const resultWithoutThisPlugin = await formatWithCursor(input, {
      ...fixedOptions,
      plugins: (fixedOptions.plugins ?? []).filter((plugin) => plugin !== thisPlugin),
    });

    expect(result.formatted).toBe(resultWithoutThisPlugin.formatted);
    expect(result.cursorOffset).toBe(resultWithoutThisPlugin.cursorOffset);
  });
}

/**
 * Returns the range from the first occurrence of `startText` to the end of the first occurrence of `endText` after it.
 */
export function getRange(text: string, startText: string, endText: string) {
  const rangeStart = text.indexOf(startText);
  const rangeEnd = text.indexOf(endText, rangeStart) + endText.length;

  if (rangeStart === -1 || rangeEnd < endText.length) {
    throw new Error('The range is not found.');
  }

  return { rangeStart, rangeEnd };
}
